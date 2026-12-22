import "server-only";
import { after } from "next/server";
import { bruttoVon } from "../auftrag-regeln";
import { einstellungen } from "../einstellungen";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { ENV } from "../env";
import { melden, verlauf } from "../ereignisse";
import { fehlerMelden } from "../fehler";
import { datumZeit, euro } from "../format";
import type { Position } from "../rechnung/berechnung";
import { widerrufText } from "../rechtstexte-standard";
import { mailer } from "../services/email";
import { pushSenden } from "../services/push";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { type Termin, TerminFehler, terminLaden } from "../termine";
import type { Meldung } from "../werkstatt";
import { ausMeldung, istFernabsatz, mitZusatz, type Zusatzarbeit, zusatzHindernis } from "./regeln";

/**
 * Zusatzarbeiten am Werkstattauftrag. Anlegen, anbieten, zurückziehen und entscheiden läuft nur hierüber; was
 * genehmigt ist, übernimmt die Datenbankfunktion `zusatz_entscheiden` in einem Schritt in den Auftrag.
 */

export type ZusatzFoto = { id: string; url: string; zusatz_id: string | null; meldung_id: string | null };

/** Tabelle oder Funktion fehlt: Migration 20261223100000 noch nicht ausgeführt. */
const fehlt = (code?: string) => ["42P01", "PGRST205", "42883", "PGRST202"].includes(code ?? "");
export const ZUSATZ_MIGRATION = "Dafür fehlt in der Datenbank noch die Migration 20261223100000_zusatzarbeiten_akte_suche.sql.";

const zusatzLink = (t: Pick<Termin, "token">) => `${ENV.siteUrl}/t/${t.token}#zusatz`;
const liste = (z: Pick<Zusatzarbeit, "titel">[]) => z.map((x) => x.titel).join(", ");

/** Alle Zusatzarbeiten eines Termins, älteste zuerst. `null` ohne Migration, dann bleibt der Bereich weg. */
export async function zusatzZumTermin(terminId: string): Promise<Zusatzarbeit[] | null> {
  const { data, error } = await dbRoh().from("zusatzarbeiten").select("*").eq("termin_id", terminId).order("erstellt_am");
  if (error) {
    if (fehlt(error.code)) return null;
    throw new DbFehler(error, { tabelle: "zusatzarbeiten" });
  }
  return (data ?? []) as Zusatzarbeit[];
}

export async function zusatzLaden(id: string): Promise<Zusatzarbeit | null> {
  const { data } = await db().from("zusatzarbeiten").select("*").eq("id", id).maybeSingle();
  return (data as Zusatzarbeit | null) ?? null;
}

/** Fotos des Termins mit ihrer Zuordnung (signierte Links, eine Stunde gültig). `nurZusatz`: nur, was der Kunde sehen darf. */
export async function zusatzFotos(terminId: string, nurZusatz = false): Promise<ZusatzFoto[]> {
  let q = db().from("termin_fotos").select("id, pfad, zusatz_id, meldung_id").eq("termin_id", terminId).neq("art", "vorschaden").order("erstellt_am");
  if (nurZusatz) q = q.not("zusatz_id", "is", null);
  const { data } = await q;
  const zeilen = (data ?? []) as (Omit<ZusatzFoto, "url"> & { pfad: string })[];
  if (!zeilen.length) return [];
  const signiert = (await db().storage.from("auftragsfotos").createSignedUrls(zeilen.map((f) => f.pfad), 3600)).data ?? [];
  return zeilen.map(({ pfad: _pfad, ...f }, i) => ({ ...f, url: signiert[i]?.signedUrl ?? "" })).filter((f) => f.url);
}

/** Gibt es schon eine (nicht stornierte) Rechnung oder einen Entwurf zum Termin? Dann ist der Auftrag abgerechnet. */
export async function rechnungZumTerminDa(terminId: string): Promise<boolean> {
  const { data } = await db().from("rechnungen").select("id").eq("termin_id", terminId).is("storno_zu", null).neq("status", "storniert").limit(1);
  return Boolean(data?.length);
}

async function pruefen(terminId: string): Promise<Termin> {
  const t = await terminLaden(terminId);
  if (!t) throw new TerminFehler("Termin nicht gefunden.");
  const grund = zusatzHindernis(t, await rechnungZumTerminDa(terminId));
  if (grund) throw new TerminFehler(grund);
  return t;
}

/** Neuer Entwurf, leer oder aus einer Meldung der Werkstatt (Text, geschätzte Zeit als Lohnposition, Fotos). */
export async function zusatzAnlegen(terminId: string, meldungId: string | null, vonBenutzer: string): Promise<string> {
  await pruefen(terminId);
  let start: Pick<Zusatzarbeit, "titel" | "beschreibung"> & { positionen: Position[] } = { titel: "Zusatzarbeit", beschreibung: "", positionen: [] };
  if (meldungId) {
    const { data } = await db().from("auftrag_meldungen").select("*").eq("id", meldungId).eq("termin_id", terminId).maybeSingle();
    const m = data as Meldung | null;
    if (!m) throw new TerminFehler("Meldung nicht gefunden.");
    const [satz] = (await einstellungen()).rechnung.stundensaetze;
    start = {
      ...ausMeldung(m.text),
      positionen: [
        ...(m.art === "teil" ? [{ text: m.text.slice(0, 300), menge: Number(m.menge), einheit: "Stk", einzel_netto_cent: 0, mwst_satz: 19 }] : []),
        ...(m.minuten ? [{ text: "Arbeitszeit", menge: Math.round((m.minuten / 60) * 100) / 100, einheit: "Std", einzel_netto_cent: satz?.netto_cent ?? 0, mwst_satz: 19, ...(satz && { lohnart: satz.name }) }] : []),
      ],
    };
  }
  const { data, error } = await dbRoh()
    .from("zusatzarbeiten")
    .insert({ termin_id: terminId, meldung_id: meldungId, ...start, summe_brutto_cent: bruttoVon(start.positionen), erstellt_von: vonBenutzer })
    .select("id")
    .single();
  if (error) throw fehlt(error.code) ? new TerminFehler(ZUSATZ_MIGRATION) : new DbFehler(error, { tabelle: "zusatzarbeiten" });
  if (meldungId) await db().from("termin_fotos").update({ zusatz_id: data.id }).eq("meldung_id", meldungId).is("zusatz_id", null);
  return data.id as string;
}

export async function zusatzSpeichern(id: string, a: { titel: string; beschreibung: string; positionen: Position[]; fotos: string[] }): Promise<Zusatzarbeit> {
  const { data } = await db()
    .from("zusatzarbeiten")
    .update({ titel: a.titel, beschreibung: a.beschreibung, positionen: a.positionen, summe_brutto_cent: bruttoVon(a.positionen) })
    .eq("id", id)
    .eq("status", "entwurf")
    .select("*");
  const z = data?.[0] as Zusatzarbeit | undefined;
  if (!z) throw new TerminFehler("Diese Zusatzarbeit ist schon beim Kunden und lässt sich nicht mehr ändern. Bitte zurückziehen und neu anbieten.");
  // Fotos immer auf den Termin begrenzen: Die Kennungen kommen aus dem Formular.
  await db().from("termin_fotos").update({ zusatz_id: null }).eq("zusatz_id", id);
  if (a.fotos.length) await db().from("termin_fotos").update({ zusatz_id: id }).eq("termin_id", z.termin_id).neq("art", "vorschaden").in("id", a.fotos);
  return z;
}

/** Entwurf verwerfen. Was der Kunde gesehen hat, bleibt stehen und lässt sich nur zurückziehen. */
export async function zusatzLoeschen(id: string): Promise<string> {
  const { data } = await db().from("zusatzarbeiten").delete().eq("id", id).eq("status", "entwurf").select("termin_id");
  if (!data?.length) throw new TerminFehler("Nur Entwürfe lassen sich löschen.");
  return data[0].termin_id as string;
}

/**
 * Entwürfe dem Kunden vorlegen: Ab jetzt stehen sie auf seiner Terminseite. Mit Adresse geht dazu die Mail raus,
 * ohne gibt nur den Link frei (für WhatsApp, abgeschickt von Hand).
 */
export async function zusatzVorlegen(terminId: string, an: string | null, vonBenutzer: string): Promise<{ anzahl: number }> {
  const t = await pruefen(terminId);
  const alle = (await zusatzZumTermin(terminId)) ?? [];
  const entwuerfe = alle.filter((z) => z.status === "entwurf");
  const leer = entwuerfe.find((z) => !z.positionen.length || z.summe_brutto_cent < 0);
  if (leer) throw new TerminFehler(`Bei „${leer.titel}“ fehlen noch Positionen und Preis.`);
  const vorlage = [...alle.filter((z) => z.status === "offen"), ...entwuerfe];
  if (!vorlage.length) throw new TerminFehler("Es gibt nichts, was der Kunde entscheiden könnte.");

  if (entwuerfe.length) {
    await db().from("zusatzarbeiten").update({ status: "offen", gesendet_am: new Date().toISOString(), gesendet_an: an ?? "" }).in("id", entwuerfe.map((z) => z.id)).eq("status", "entwurf");
    const meldungen = entwuerfe.map((z) => z.meldung_id).filter((x): x is string => Boolean(x));
    if (meldungen.length) await db().from("auftrag_meldungen").update({ status: "erledigt", erledigt_von: vonBenutzer, erledigt_am: new Date().toISOString() }).in("id", meldungen).eq("art", "befund");
  }
  if (an) {
    const e = await einstellungen();
    const summe = vorlage.reduce((s, z) => s + Number(z.summe_brutto_cent), 0);
    const m = mailTexte(e, "zusatz_anfrage", { ...werte(t), arbeiten: liste(vorlage), betrag: euro(summe) });
    const { text, html } = await mail(e.firma, {
      bausteine: [
        { art: "absatz", text: m.text },
        { art: "link", text: "Sie können [Fotos und Preise ansehen und jede Arbeit einzeln freigeben oder ablehnen].", url: zusatzLink(t) },
        { art: "absatz", text: m.schluss },
      ],
    });
    const ergebnis = await mailer().senden({ an, betreff: m.betreff, text, html, antwortAn: e.firma.email });
    if (!ergebnis.ok) throw new TerminFehler(`Die Arbeiten sind für den Kunden freigeschaltet, aber die Mail ging nicht raus: ${ergebnis.fehler}`);
    await db().from("zusatzarbeiten").update({ gesendet_an: an }).in("id", vorlage.map((z) => z.id)).eq("status", "offen");
  }
  await verlauf("termin", terminId, `Zusatzarbeiten zur Freigabe ${an ? `an ${an} gesendet` : "freigeschaltet"}: ${liste(vorlage)}`, vonBenutzer);
  after(() => melden("zusatzarbeit.gesendet", { ...ereignisDaten(t), zusatzarbeiten: vorlage.map(kurz) }));
  return { anzahl: vorlage.length };
}

/** Angebot zurücknehmen, solange der Kunde nicht geantwortet hat. `neu`: Kopie als Entwurf, um es zu ändern. */
export async function zusatzZurueckziehen(id: string, neu: boolean, vonBenutzer: string): Promise<{ terminId: string; neuId: string | null }> {
  const { data } = await db().from("zusatzarbeiten").update({ status: "zurueckgezogen" }).eq("id", id).eq("status", "offen").select("*");
  const z = data?.[0] as Zusatzarbeit | undefined;
  if (!z) throw new TerminFehler("Der Kunde hat inzwischen geantwortet. Bitte die Seite neu laden.");
  await verlauf("termin", z.termin_id, `Zusatzarbeit zurückgezogen: ${z.titel}`, vonBenutzer);
  if (!neu) return { terminId: z.termin_id, neuId: null };
  const { data: kopie } = await db()
    .from("zusatzarbeiten")
    .insert({ termin_id: z.termin_id, meldung_id: z.meldung_id, titel: z.titel, beschreibung: z.beschreibung, positionen: z.positionen, summe_brutto_cent: z.summe_brutto_cent, erstellt_von: vonBenutzer })
    .select("id")
    .single();
  await db().from("termin_fotos").update({ zusatz_id: kopie!.id }).eq("zusatz_id", id);
  return { terminId: z.termin_id, neuId: kopie!.id as string };
}

const FEHLER: Record<string, string> = {
  NICHT_GEFUNDEN: "Termin nicht gefunden.",
  NICHTS_GEWAEHLT: "Bitte bei mindestens einer Arbeit antworten.",
  NICHT_MOEGLICH: "Diese Arbeiten lassen sich nicht mehr freigeben, der Auftrag ist schon abgeschlossen.",
  RECHNUNG_DA: "Diese Arbeiten lassen sich nicht mehr freigeben, zum Auftrag gibt es schon eine Rechnung.",
  SCHON_ENTSCHIEDEN: "An den Arbeiten hat sich inzwischen etwas geändert. Bitte laden Sie die Seite neu.",
};

/**
 * Antwort festhalten, vom Kunden selbst (`vonBenutzer` leer, online) oder vom Büro eingetragen (Telefon, vor Ort).
 * Genehmigtes steht danach im Werkstattauftrag und kommt von dort in die Rechnung. Speichert das Büro genau dabei am
 * Auftrag, meldet die Datenbank GEAENDERT; dann wird mit dem neuen Stand noch einmal gerechnet.
 */
export async function zusatzEntscheiden(
  terminId: string,
  a: { ja: string[]; nein: string[]; name: string; wie: string; vorab?: boolean; vonBenutzer?: string | null },
): Promise<void> {
  const alle = (await zusatzZumTermin(terminId)) ?? [];
  const gewaehlt = (ids: string[]) => ids.map((id) => alle.find((z) => z.id === id)).filter((z): z is Zusatzarbeit => Boolean(z));
  const ja = gewaehlt(a.ja);
  const nein = gewaehlt(a.nein);
  if (ja.length + nein.length !== a.ja.length + a.nein.length) throw new TerminFehler(FEHLER.SCHON_ENTSCHIEDEN);
  for (let versuch = 1; ; versuch++) {
    const t = await terminLaden(terminId);
    if (!t) throw new TerminFehler(FEHLER.NICHT_GEFUNDEN);
    const alt = t.auftrag_positionen ?? [];
    const neu = mitZusatz(alt, ja.map((z) => z.positionen));
    const { error } = await dbRoh().rpc("zusatz_entscheiden", {
      p_termin: terminId,
      p_ja: a.ja,
      p_nein: a.nein,
      p_alt: alt,
      p_neu: neu.positionen,
      p_summe: neu.summe,
      p_name: a.name,
      p_wie: a.wie,
      p_vorab: Boolean(a.vorab),
      p_von: a.vonBenutzer ?? null,
    });
    if (!error) break;
    if (error.message === "GEAENDERT" && versuch < 4) continue;
    if (error.message === "GEAENDERT") throw new TerminFehler("Der Auftrag wird gerade bearbeitet. Bitte gleich noch einmal versuchen.");
    if (FEHLER[error.message]) throw new TerminFehler(FEHLER[error.message]);
    throw fehlt(error.code) ? new TerminFehler(ZUSATZ_MIGRATION) : new DbFehler(error, { funktion: "zusatz_entscheiden" });
  }
  const wer = a.vonBenutzer ? ` (${a.wie})` : " (online)";
  if (ja.length) await verlauf("termin", terminId, `Zusatzarbeiten genehmigt${wer}: ${ja.map((z) => `${z.titel} ${euro(Number(z.summe_brutto_cent))}`).join(", ")}`, a.vonBenutzer ?? null);
  if (nein.length) await verlauf("termin", terminId, `Zusatzarbeiten abgelehnt${wer}: ${liste(nein)}`, a.vonBenutzer ?? null);
  after(async () => {
    const t = (await terminLaden(terminId))!;
    const kennzeichen = t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : "";
    const text = [ja.length ? `Machen: ${liste(ja)}` : "", nein.length ? `Nicht machen: ${liste(nein)}` : ""].filter(Boolean).join(". ") + kennzeichen;
    await Promise.all([
      ja.length ? melden("zusatzarbeit.genehmigt", { ...ereignisDaten(t), wie: a.wie, zusatzarbeiten: ja.map(kurz) }) : null,
      nein.length ? melden("zusatzarbeit.abgelehnt", { ...ereignisDaten(t), wie: a.wie, zusatzarbeiten: nein.map(kurz) }) : null,
      a.vonBenutzer ? null : pushSenden({ rollen: ["inhaber", "buero"] }, { titel: `${t.kunde?.name ?? "Kunde"} hat über die Zusatzarbeiten entschieden`, text, url: `/app/termine/${terminId}`, thema: "kunden" }),
      // Wer am Auto steht, muss es wissen; ohne Preise wie überall in der Team-App.
      t.zugewiesen_an && t.zugewiesen_an !== a.vonBenutzer ? pushSenden({ profile: [t.zugewiesen_an] }, { titel: "Antwort des Kunden zu Zusatzarbeiten", text, url: `/team/auftrag/${terminId}` }) : null,
      ja.length ? kundeBestaetigen(t, ja, a) : null,
    ]);
  });
}

/** Zurückgestellte Arbeit abhaken (beim nächsten Besuch gemacht, anderswo erledigt) oder wieder aufnehmen. */
export async function zusatzAbhaken(id: string, abgehakt: boolean): Promise<string> {
  const { data } = await db().from("zusatzarbeiten").update({ abgehakt_am: abgehakt ? new Date().toISOString() : null }).eq("id", id).select("termin_id");
  if (!data?.length) throw new TerminFehler("Zusatzarbeit nicht gefunden.");
  return data[0].termin_id as string;
}

/** Bestätigung der genehmigten Arbeiten. Im Fernabsatz mit Belehrung und dem verlangten Beginn (§ 312f Abs. 2 BGB). */
async function kundeBestaetigen(t: Termin, ja: Zusatzarbeit[], a: { wie: string; vorab?: boolean }): Promise<void> {
  const an = t.kunde?.email;
  if (!an) return;
  const e = await einstellungen();
  const { firma } = e;
  const m = mailTexte(e, "zusatz_bestaetigung", {
    ...werte(t),
    arbeiten: ja.map((z) => `${z.titel} (${euro(Number(z.summe_brutto_cent))})`).join(", "),
    betrag: euro(ja.reduce((s, z) => s + Number(z.summe_brutto_cent), 0)),
    gesamt: euro(t.auftrag_summe_brutto_cent ?? 0),
  });
  const { text, html } = await mail(firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [den ganzen Auftrag jederzeit online ansehen].", url: zusatzLink(t) },
      ...(istFernabsatz(a.wie)
        ? ([
            {
              art: "absatz",
              text: `${a.vorab ? `Sie haben am ${datumZeit(new Date())} ausdrücklich verlangt, dass wir vor Ablauf der Widerrufsfrist mit den Arbeiten beginnen, und bestätigt, dass Ihr Widerrufsrecht erlischt, sobald der Auftrag vollständig ausgeführt ist. ` : ""}Es gelten unsere Allgemeinen Geschäftsbedingungen: ${ENV.siteUrl}/agb`,
            },
            { art: "absatz", text: widerrufText(firma) },
          ] as const)
        : []),
    ],
  });
  const ergebnis = await mailer().senden({ an, betreff: m.betreff, text, html, antwortAn: firma.email });
  if (!ergebnis.ok) await fehlerMelden(new Error(`Bestätigung der Zusatzarbeiten zu ${t.auftrag_nummer} nicht versendet: ${ergebnis.fehler}`), "Zusatzarbeiten, Bestätigung an den Kunden");
}

const werte = (t: Termin): Record<string, string> => ({
  name: t.kunde?.name ?? "",
  nummer: t.auftrag_nummer ?? "",
  fahrzeug: fahrzeugAngabe(t.fahrzeug),
  fuer_fahrzeug: fuerFahrzeug(t.fahrzeug),
});
const ereignisDaten = (t: Termin) => ({ termin_id: t.id, auftrag_nummer: t.auftrag_nummer, kunde_id: t.kunde?.id ?? null });
const kurz = (z: Zusatzarbeit) => ({ id: z.id, titel: z.titel, summe_brutto_cent: Number(z.summe_brutto_cent) });
