import "server-only";
import { einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { melden, verlauf } from "../ereignisse";
import { fehlerMelden, weich } from "../fehler";
import { datumLangText, euro, zeit } from "../format";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { widerrufText } from "../rechtstexte-standard";
import { mailer } from "../services/email";
import { zahlungsdienst, type ZahlungsEreignis } from "../services/zahlung";
import { db, dbRoh } from "../supabase/admin";
import { type GeplanterTermin, istGeplant, leistungIdsVon, stornieren, terminLaden, terminLeistungen, terminLink } from "../termine";
import { ohneAnzahlung } from "../treue/daten";
import { anzahlungBetrag, ausfallAufteilen, erstattungBeiAbsage, vollBetrag, widerrufsfristLaeuft, type ZahlungsStatus } from "./regeln";

/**
 * Anzahlung und Vorabzahlung mit Datenbank (Tabelle `zahlungen`). Regeln ohne Datenbank in regeln.ts, Stripe
 * hinter `zahlungsdienst()`. Ohne Schlüssel oder mit ausgeschalteter Anzahlung verlangt nichts hiervon Geld:
 * `anzahlungAnfordern` gibt dann null und alles läuft wie vorher.
 *
 * Ablauf: Bestätigung einer Online-Anfrage → Zahlung „offen“ mit Link /z/<token> in der Bestätigungsmail →
 * Bezahlseite → Webhook „bezahlt“ → beim Rechnungsentwurf „verrechnet“ (rechnungen.ts). Nicht bezahlt bis zur
 * Frist: der Takt sagt den Termin ab („verfallen“). Absage: erstattet oder einbehalten; nicht erschienen:
 * einbehalten. In der Widerrufsfrist geht bei Absage oder Widerruf immer alles zurück (`nachWiderruf`), und
 * einbehalten wird nie mehr als die Anzahlung.
 */

export type Zahlung = {
  id: string;
  termin_id: string | null;
  kunde_id: string | null;
  token: string;
  anzahlung_cent: number;
  voll_cent: number | null;
  betrag_cent: number | null;
  art: "anzahlung" | "voll" | null;
  status: ZahlungsStatus;
  sitzung_id: string | null;
  zahlung_ref: string | null;
  faellig_bis: string | null;
  bezahlt_am: string | null;
  erstattet_am: string | null;
};

export class ZahlungFehler extends Error {}

/**
 * Legt nach der Bestätigung die verlangte Anzahlung an, oder null: Anzahlung aus, kein Zahlungsanbieter, kein
 * Online-Termin, keine Mail, Stammkunde (Stufe ohne Anzahlung) oder 0 €. Wiederholt aufgerufen gibt es die
 * schon offene Zahlung zurück.
 */
export async function anzahlungAnfordern(t: GeplanterTermin): Promise<Zahlung | null> {
  const e = await einstellungen();
  if (!e.anzahlung.aktiv || !zahlungsdienst() || t.quelle !== "website" || !t.kunde?.email) return null;
  const { data: schon } = await db().from("zahlungen").select("*").eq("termin_id", t.id).in("status", ["offen", "bezahlt"]).limit(1).maybeSingle();
  if (schon) return schon as Zahlung;
  if (await ohneAnzahlung(t.kunde.id)) return null;
  const leistungen = await terminLeistungen(leistungIdsVon(t));
  const angebot = t.angebot_preise ?? {};
  const anzahlung = anzahlungBetrag(leistungen, e.anzahlung.standardCent, angebot);
  if (anzahlung <= 0) return null;
  // Spätestens zur Abgabe, sonst die Frist aus den Einstellungen
  const faellig = Math.min(Date.now() + e.anzahlung.zahlungsfristStd * 3600000, new Date(t.beginn).getTime());
  const { data } = await db()
    .from("zahlungen")
    .insert({
      termin_id: t.id,
      kunde_id: t.kunde.id,
      anzahlung_cent: anzahlung,
      voll_cent: vollBetrag(leistungen, angebot),
      faellig_bis: new Date(faellig).toISOString(),
    })
    .select("*")
    .single();
  const z = data as Zahlung;
  await verlauf("termin", t.id, `Anzahlung ${euro(anzahlung)} angefordert`, null);
  await melden("zahlung.angefordert", { termin_id: t.id, kunde_id: t.kunde.id, betrag_cent: anzahlung });
  return z;
}

export const zahlungLink = (z: Pick<Zahlung, "token">) => `${ENV.siteUrl}/z/${z.token}`;

export async function zahlungPerToken(token: string): Promise<Zahlung | null> {
  if (!/^[A-Za-z0-9_-]{16,}$/.test(token)) return null;
  return weich(async () => ((await db().from("zahlungen").select("*").eq("token", token).maybeSingle()).data as Zahlung | null) ?? null, null, "Zahlung laden");
}

/** Die bezahlte (noch nicht verrechnete) Zahlung eines Termins, für Termin und Rechnungsentwurf. */
export async function zahlungZumTermin(terminId: string): Promise<Zahlung | null> {
  return weich(
    async () =>
      ((await dbRoh().from("zahlungen").select("*").eq("termin_id", terminId).order("erstellt_am", { ascending: false }).limit(1).maybeSingle()).data as Zahlung | null) ?? null,
    null,
    "Zahlung zum Termin laden",
  );
}

/**
 * Kunde wählt Anzahlung oder vollen Betrag und kommt auf die Bezahlseite des Anbieters. Wer gleich den ganzen
 * Festpreis zahlt, verlangt ausdrücklich den Beginn vor Ablauf der Widerrufsfrist (`vorab`, § 356 Abs. 4 BGB wie
 * beim Auftrag über den Terminlink); das steht mit Zeitpunkt im Verlauf des Termins.
 */
export async function bezahlenStarten(token: string, art: "anzahlung" | "voll", vorab = false): Promise<string> {
  const dienst = zahlungsdienst();
  const z = await zahlungPerToken(token);
  if (!dienst || !z) throw new ZahlungFehler("Diese Zahlung gibt es nicht mehr.");
  if (z.status !== "offen") throw new ZahlungFehler(z.status === "bezahlt" ? "Das ist schon bezahlt. Danke!" : "Diese Zahlung ist nicht mehr offen.");
  if (z.faellig_bis && new Date(z.faellig_bis).getTime() < Date.now()) throw new ZahlungFehler("Die Frist ist abgelaufen. Bitte rufen Sie uns an.");
  const t = z.termin_id ? await terminLaden(z.termin_id) : null;
  if (!t || t.status !== "bestaetigt" || !t.beginn || !t.kunde) throw new ZahlungFehler("Der Termin ist nicht mehr aktiv.");
  const voll = art === "voll" && !!z.voll_cent;
  if (voll && !vorab) throw new ZahlungFehler("Bitte bestätigen Sie, dass wir vor Ablauf der Widerrufsfrist beginnen sollen.");
  const betrag = voll && z.voll_cent ? z.voll_cent : z.anzahlung_cent;
  const e = await einstellungen();
  const seite = await dienst.bezahlseite({
    betragCent: betrag,
    titel: `${art === "voll" && z.voll_cent ? "Vorauszahlung" : "Anzahlung"}: ${t.leistung_name} bei ${e.firma.name}`,
    email: t.kunde.email,
    ref: z.id,
    zurueck: `${zahlungLink(z)}?fertig=1`,
    abbruch: zahlungLink(z),
    ablaufMin: z.faellig_bis ? Math.floor((new Date(z.faellig_bis).getTime() - Date.now()) / 60000) : 24 * 60,
  });
  // Eine spätere Auswahl darf den früheren Checkout nicht umdeuten.
  await db().from("zahlung_sitzungen").upsert({
    zahlung_id: z.id, sitzung_id: seite.id, art: voll ? "voll" : "anzahlung", betrag_cent: betrag,
  }, { onConflict: "sitzung_id", ignoreDuplicates: true });
  if (voll) await verlauf("termin", t.id, "Vorauszahlung: Kunde verlangt ausdrücklich den Beginn vor Ablauf der Widerrufsfrist", null);
  return seite.url;
}

/**
 * Webhook des Anbieters. Kommt eine Zahlung für einen schon verfallenen Termin an (bezahlt nach der Frist),
 * geht das Geld sofort zurück: Der Termin ist weg, behalten dürfen wir es nicht.
 */
export async function zahlungsEreignis(ev: ZahlungsEreignis): Promise<void> {
  if (ev.art !== "bezahlt" || !/^[0-9a-f-]{36}$/.test(ev.ref)) return;
  const { data: aktion } = await db().rpc("zahlung_verbuchen", {
    p_id: ev.ref, p_sitzung: ev.sitzung, p_ref: ev.zahlungRef, p_cent: ev.betragCent,
  });
  if (aktion === "bekannt") return;
  const { data } = await db().from("zahlungen").select("*").eq("id", ev.ref).single();
  const z = data as Zahlung;
  if (aktion === "erstatten") {
    // Zweite Zahlung oder abgelaufene Forderung. Den ersten Zahlungseingang nie überschreiben.
    const dienst = zahlungsdienst();
    if (!dienst) throw new ZahlungFehler("Zahlungsdienst für Erstattung fehlt.");
    const ref = await dienst.erstatten(ev.zahlungRef, ev.betragCent, `rueckgabe-${ev.zahlungRef}`);
    await db().from("zahlung_sitzungen").update({ erstattung_ref: ref }).eq("sitzung_id", ev.sitzung);
    if (z.termin_id) await verlauf("termin", z.termin_id, `${euro(ev.betragCent)} erstattet (Forderung bereits erledigt)`, null);
    await melden("zahlung.erstattet", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: ev.betragCent });
    return;
  }
  if (aktion !== "voll" && aktion !== "anzahlung") throw new ZahlungFehler("Unbekanntes Buchungsergebnis.");
  if (z.termin_id) await verlauf("termin", z.termin_id, `${euro(ev.betragCent)} online bezahlt`, null);
  await melden("zahlung.eingegangen", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: ev.betragCent });
  await weich(() => zahlungBestaetigen({ ...z, art: aktion, betrag_cent: ev.betragCent }), undefined, "Zahlungsbestätigung an den Kunden");
}

/**
 * Mit der Zahlung ist online ein Vertrag geschlossen (Fernabsatz): Die Bestätigung auf einem dauerhaften Datenträger
 * enthält AGB, beim vollen Betrag das Verlangen nach sofortigem Beginn und die Widerrufsbelehrung (§ 312f Abs. 2 BGB),
 * wie die Auftragsbestätigung in auftrag.ts. Text aus Einstellungen → Mailtexte („Zahlung erhalten“).
 */
async function zahlungBestaetigen(z: Zahlung): Promise<void> {
  const t = z.termin_id ? await terminLaden(z.termin_id) : null;
  if (!t || !istGeplant(t) || !t.kunde?.email) return;
  const e = await einstellungen();
  const m = mailTexte(e, "zahlung_eingang", {
    name: t.kunde.name,
    leistung: t.leistung_name,
    datum: datumLangText(t.beginn),
    uhrzeit: zeit(t.beginn),
    fahrzeug: fahrzeugAngabe(t.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(t.fahrzeug),
    betrag: euro(z.betrag_cent ?? z.anzahlung_cent),
  });
  const vorab = z.art === "voll" ? "Sie haben ausdrücklich verlangt, dass wir vor Ablauf der Widerrufsfrist mit den Arbeiten beginnen, und bestätigt, dass Ihr Widerrufsrecht erlischt, sobald der Auftrag vollständig ausgeführt ist. " : "";
  const { text, html } = await mail(e.firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [Ihren Termin online ansehen].", url: terminLink(t) },
      { art: "absatz", text: `${vorab}Es gelten unsere Allgemeinen Geschäftsbedingungen: ${ENV.siteUrl}/agb` },
      { art: "link", text: `Widerrufen können Sie auch online über [Vertrag widerrufen].`, url: `${ENV.siteUrl}/vertrag-widerrufen?termin=${t.token}` },
      { art: "absatz", text: widerrufText(e.firma) },
    ],
  });
  const ergebnis = await mailer().senden({ an: t.kunde.email, betreff: m.betreff, text, html, antwortAn: e.firma.email });
  if (!ergebnis.ok) await fehlerMelden(new Error(`Zahlungsbestätigung nicht versendet (Zahlung ${z.id}): ${ergebnis.fehler}`), "Zahlungsbestätigung an den Kunden");
}

/**
 * Gibt zurück, was wir noch halten (`betrag_cent`). Auch eine einbehaltene Anzahlung, wenn der Kunde danach noch in
 * der Widerrufsfrist widerruft.
 */
async function erstatten(z: Zahlung, grund: string): Promise<boolean> {
  const dienst = zahlungsdienst();
  if (!dienst || !z.zahlung_ref || !z.betrag_cent) {
    // Ohne Anbieter oder Kennung von Hand erstatten: ins Fehlerprotokoll, damit es jemand sieht
    await fehlerMelden(new Error(`Erstattung von ${z.betrag_cent ?? 0} Cent nicht möglich (Zahlung ${z.id}): ${grund}`), "Anzahlung erstatten");
    return false;
  }
  // Schlüssel je Zahlung: Zwei Absagen zur selben Zeit (Kunde und Büro) erstatten bei Stripe trotzdem nur einmal
  const ref = await dienst.erstatten(z.zahlung_ref, z.betrag_cent, `erstattung-${z.id}-${z.betrag_cent}`);
  await db().from("zahlungen").update({ status: "erstattet", erstattet_am: new Date().toISOString(), erstattung_ref: ref }).eq("id", z.id).in("status", ["bezahlt", "einbehalten"]);
  if (z.termin_id) await verlauf("termin", z.termin_id, `${euro(z.betrag_cent)} erstattet (${grund})`, null);
  await melden("zahlung.erstattet", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: z.betrag_cent });
  return true;
}

/**
 * Ausfallgebühr: Einbehalten wird höchstens die Anzahlung. Hat der Kunde den ganzen Festpreis vorab gezahlt, geht
 * der Rest gleich zurück; `betrag_cent` ist danach, was wir noch halten.
 */
async function einbehalten(z: Zahlung, grund: string): Promise<void> {
  const gezahlt = z.betrag_cent ?? z.anzahlung_cent;
  const { einbehalten: bleibt, zurueck } = ausfallAufteilen(gezahlt, z.anzahlung_cent);
  let erstattungRef: string | null = null;
  if (zurueck > 0) {
    const dienst = zahlungsdienst();
    if (dienst && z.zahlung_ref) erstattungRef = await dienst.erstatten(z.zahlung_ref, zurueck, `rest-${z.id}`);
    else await fehlerMelden(new Error(`Erstattung von ${zurueck} Cent nicht möglich (Zahlung ${z.id}): Rest über der Anzahlung`), "Anzahlung erstatten");
  }
  const aenderung = erstattungRef ? { status: "einbehalten", betrag_cent: bleibt, erstattet_am: new Date().toISOString(), erstattung_ref: erstattungRef } : { status: "einbehalten" };
  const { data } = await db().from("zahlungen").update(aenderung).eq("id", z.id).eq("status", "bezahlt").select("id");
  if (!data?.length) return;
  if (z.termin_id) {
    if (erstattungRef) await verlauf("termin", z.termin_id, `${euro(zurueck)} erstattet (Rest über der Anzahlung)`, null);
    await verlauf("termin", z.termin_id, `Anzahlung ${euro(erstattungRef ? bleibt : gezahlt)} einbehalten (${grund})`, null);
  }
  await melden("zahlung.einbehalten", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: erstattungRef ? bleibt : gezahlt });
}

/**
 * Termin abgesagt oder abgelehnt. Offene Zahlungen werden hinfällig. Bezahlte gehen zurück, wenn der Betrieb
 * absagt oder der Kunde rechtzeitig (Erstattungsfrist); sonst bleiben sie als Ausfallgebühr (AGB § 10 Abs. 3).
 */
export async function nachAbsage(terminId: string, durchKunde: boolean, beginn: string | null): Promise<void> {
  await dbRoh().from("zahlungen").update({ status: "verfallen" }).eq("termin_id", terminId).eq("status", "offen");
  const { data } = await dbRoh().from("zahlungen").select("*").eq("termin_id", terminId).eq("status", "bezahlt");
  if (!data?.length) return;
  const e = await einstellungen();
  const jetzt = new Date();
  for (const z of data as Zahlung[]) {
    if (!durchKunde) await erstatten(z, "vom Betrieb abgesagt");
    else if (widerrufsfristLaeuft(z.bezahlt_am, jetzt)) await erstatten(z, "abgesagt in der Widerrufsfrist");
    else if (erstattungBeiAbsage(beginn, jetzt, e.anzahlung.erstattungFristStd, z.bezahlt_am)) await erstatten(z, "rechtzeitig abgesagt");
    else await einbehalten(z, "kurzfristig abgesagt");
  }
}

/**
 * Widerruf über die Widerrufsfunktion (src/lib/widerruf.ts): Was in der Widerrufsfrist gezahlt wurde und noch bei
 * uns liegt, geht zurück, auch eine schon einbehaltene Anzahlung. Gibt die erstatteten Cent zurück.
 */
export async function nachWiderruf(terminId: string): Promise<number> {
  const { data } = await dbRoh().from("zahlungen").select("*").eq("termin_id", terminId).in("status", ["offen", "bezahlt", "einbehalten"]);
  let summe = 0;
  const jetzt = new Date();
  for (const z of (data ?? []) as Zahlung[]) {
    if (z.status === "offen") {
      await db().from("zahlungen").update({ status: "verfallen" }).eq("id", z.id).eq("status", "offen");
      continue;
    }
    if (!widerrufsfristLaeuft(z.bezahlt_am, jetzt)) continue;
    // Nur was wirklich zurückging, zählt: Ohne Anbieter steht es im Fehlerprotokoll und das Büro erstattet von Hand
    if (await erstatten(z, "Widerruf")) summe += z.betrag_cent ?? 0;
  }
  return summe;
}

/** Kunde nicht erschienen: Die Anzahlung bleibt als Ausfallgebühr. */
export async function nachNichtErschienen(terminId: string): Promise<void> {
  const { data } = await dbRoh().from("zahlungen").select("*").eq("termin_id", terminId).eq("status", "bezahlt");
  for (const z of (data ?? []) as Zahlung[]) await einbehalten(z, "nicht erschienen");
}

/** Takt: nicht bezahlte Anzahlungen nach der Frist. Der Termin wird abgesagt und ist wieder frei. */
export async function zahlungenVerfallen(): Promise<number> {
  const { data } = await dbRoh().from("zahlungen").select("id, termin_id").eq("status", "offen").lt("faellig_bis", new Date().toISOString()).limit(50);
  let n = 0;
  for (const z of (data ?? []) as { id: string; termin_id: string | null }[]) {
    const { data: weg } = await db().from("zahlungen").update({ status: "verfallen" }).eq("id", z.id).eq("status", "offen").select("id");
    if (!weg?.length) continue;
    n++;
    if (!z.termin_id) continue;
    await weich(() => stornieren(z.termin_id!, { benutzer: null }, "Anzahlung nicht bezahlt"), undefined, "Termin ohne Anzahlung absagen");
  }
  return n;
}
