import "server-only";
import { einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { melden, verlauf } from "../ereignisse";
import { fehlerMelden, weich } from "../fehler";
import { euro } from "../format";
import { zahlungsdienst, type ZahlungsEreignis } from "../services/zahlung";
import { db, dbRoh } from "../supabase/admin";
import { type GeplanterTermin, leistungIdsVon, stornieren, terminLaden, terminLeistungen } from "../termine";
import { ohneAnzahlung } from "../treue/daten";
import { anzahlungBetrag, erstattungBeiAbsage, vollBetrag, type ZahlungsStatus } from "./regeln";

/**
 * Anzahlung und Vorabzahlung mit Datenbank (Tabelle `zahlungen`). Regeln ohne Datenbank in regeln.ts, Stripe
 * hinter `zahlungsdienst()`. Ohne Schlüssel oder mit ausgeschalteter Anzahlung verlangt nichts hiervon Geld:
 * `anzahlungAnfordern` gibt dann null und alles läuft wie vorher.
 *
 * Ablauf: Bestätigung einer Online-Anfrage → Zahlung „offen“ mit Link /z/<token> in der Bestätigungsmail →
 * Bezahlseite → Webhook „bezahlt“ → beim Rechnungsentwurf „verrechnet“ (rechnungen.ts). Nicht bezahlt bis zur
 * Frist: der Takt sagt den Termin ab („verfallen“). Absage: erstattet oder einbehalten; nicht erschienen:
 * einbehalten.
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

/** Kunde wählt Anzahlung oder vollen Betrag und kommt auf die Bezahlseite des Anbieters. */
export async function bezahlenStarten(token: string, art: "anzahlung" | "voll"): Promise<string> {
  const dienst = zahlungsdienst();
  const z = await zahlungPerToken(token);
  if (!dienst || !z) throw new ZahlungFehler("Diese Zahlung gibt es nicht mehr.");
  if (z.status !== "offen") throw new ZahlungFehler(z.status === "bezahlt" ? "Das ist schon bezahlt. Danke!" : "Diese Zahlung ist nicht mehr offen.");
  if (z.faellig_bis && new Date(z.faellig_bis).getTime() < Date.now()) throw new ZahlungFehler("Die Frist ist abgelaufen. Bitte rufen Sie uns an.");
  const t = z.termin_id ? await terminLaden(z.termin_id) : null;
  if (!t || t.status !== "bestaetigt" || !t.beginn || !t.kunde) throw new ZahlungFehler("Der Termin ist nicht mehr aktiv.");
  const betrag = art === "voll" && z.voll_cent ? z.voll_cent : z.anzahlung_cent;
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
  await db().from("zahlungen").update({ sitzung_id: seite.id, art: art === "voll" && z.voll_cent ? "voll" : "anzahlung", betrag_cent: betrag }).eq("id", z.id).eq("status", "offen");
  return seite.url;
}

/**
 * Webhook des Anbieters. Kommt eine Zahlung für einen schon verfallenen Termin an (bezahlt nach der Frist),
 * geht das Geld sofort zurück: Der Termin ist weg, behalten dürfen wir es nicht.
 */
export async function zahlungsEreignis(ev: ZahlungsEreignis): Promise<void> {
  if (ev.art !== "bezahlt" || !/^[0-9a-f-]{36}$/.test(ev.ref)) return;
  const { data: z } = await db().from("zahlungen").select("*").eq("id", ev.ref).maybeSingle();
  if (!z) return;
  const zahlung = z as Zahlung;
  if (zahlung.status === "offen") {
    const { data } = await db()
      .from("zahlungen")
      .update({ status: "bezahlt", bezahlt_am: new Date().toISOString(), zahlung_ref: ev.zahlungRef, betrag_cent: ev.betragCent || zahlung.betrag_cent, sitzung_id: ev.sitzung })
      .eq("id", zahlung.id)
      .eq("status", "offen")
      .select("id");
    if (!data?.length) return;
    if (zahlung.termin_id) await verlauf("termin", zahlung.termin_id, `${euro(ev.betragCent)} online bezahlt`, null);
    await melden("zahlung.eingegangen", { termin_id: zahlung.termin_id, kunde_id: zahlung.kunde_id, betrag_cent: ev.betragCent });
    return;
  }
  if (zahlung.status === "verfallen" && !zahlung.zahlung_ref) {
    await db().from("zahlungen").update({ status: "bezahlt", zahlung_ref: ev.zahlungRef, betrag_cent: ev.betragCent, bezahlt_am: new Date().toISOString() }).eq("id", zahlung.id);
    await erstatten({ ...zahlung, status: "bezahlt", zahlung_ref: ev.zahlungRef, betrag_cent: ev.betragCent }, "Bezahlt nach Ablauf der Frist");
  }
}

async function erstatten(z: Zahlung, grund: string): Promise<void> {
  const dienst = zahlungsdienst();
  if (!dienst || !z.zahlung_ref || !z.betrag_cent) {
    // Ohne Anbieter oder Kennung von Hand erstatten: ins Fehlerprotokoll, damit es jemand sieht
    await fehlerMelden(new Error(`Erstattung von ${z.betrag_cent ?? 0} Cent nicht möglich (Zahlung ${z.id}): ${grund}`), "Anzahlung erstatten");
    return;
  }
  const ref = await dienst.erstatten(z.zahlung_ref, z.betrag_cent);
  await db().from("zahlungen").update({ status: "erstattet", erstattet_am: new Date().toISOString(), erstattung_ref: ref }).eq("id", z.id).eq("status", "bezahlt");
  if (z.termin_id) await verlauf("termin", z.termin_id, `${euro(z.betrag_cent)} erstattet (${grund})`, null);
  await melden("zahlung.erstattet", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: z.betrag_cent });
}

async function einbehalten(z: Zahlung, grund: string): Promise<void> {
  const { data } = await db().from("zahlungen").update({ status: "einbehalten" }).eq("id", z.id).eq("status", "bezahlt").select("id");
  if (!data?.length) return;
  if (z.termin_id) await verlauf("termin", z.termin_id, `Anzahlung ${euro(z.betrag_cent ?? z.anzahlung_cent)} einbehalten (${grund})`, null);
  await melden("zahlung.einbehalten", { termin_id: z.termin_id, kunde_id: z.kunde_id, betrag_cent: z.betrag_cent });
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
  for (const z of data as Zahlung[]) {
    if (!durchKunde || erstattungBeiAbsage(beginn, new Date(), e.anzahlung.erstattungFristStd)) await erstatten(z, durchKunde ? "rechtzeitig abgesagt" : "vom Betrieb abgesagt");
    else await einbehalten(z, "kurzfristig abgesagt");
  }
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
