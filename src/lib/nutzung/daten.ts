import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { aktuellerBenutzer } from "../auth";
import { einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { fehlerMelden } from "../fehler";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { AUFBEWAHRUNG_TAGE, bereichVon, feldnameBereinigen, NUTZUNG_COOKIE, type NutzungZeile, pfadNormalisieren, textBereinigen } from "./regeln";

const TABELLE_FEHLT = ["42P01", "PGRST205"];
const TAG_MS = 86_400_000;

/**
 * Feste Nummer je Person ohne Namen („P-3f2a9c“). Aus der Konto-ID und dem Secret Key, damit sie sich nicht aus der
 * Konto-ID allein nachrechnen lässt: Abläufe einer Person sind verfolgbar, wer es ist, steht nicht in der Datei.
 */
export function pseudonym(kontoId: string): string {
  return `P-${createHash("sha256").update(`nutzung:${kontoId}:${ENV.supabaseSecretKey}`).digest("hex").slice(0, 6)}`;
}

/** Ist die Erfassung eingeschaltet (Einstellungen → App-Nutzung)? */
export async function nutzungAn(): Promise<boolean> {
  return (await einstellungen()).nutzung.aktiv;
}

/**
 * Schreibt Zeilen. Fehlt die Migration noch, passiert still nichts (die Erfassung darf keine Seite umwerfen und
 * nicht jede Minute das Fehlerprotokoll füllen); jeder andere Fehler landet im Fehlerprotokoll.
 */
export async function nutzungSpeichern(zeilen: NutzungZeile[]): Promise<void> {
  if (!zeilen.length) return;
  const { error } = await dbRoh().from("nutzung").insert(zeilen);
  if (error && !TABELLE_FEHLT.includes(error.code)) await fehlerMelden(new Error(`App-Nutzung speichern: ${error.message} [${error.code}]`), "App-Nutzung erfassen");
}

export type AktionAusgang = { ergebnis: "ok" | "fehler" | "weiter"; meldung?: string; system?: boolean; dauerMs: number };

/**
 * Hält eine Server Action fest (aus `sicher()`): auf welcher Seite, welches Formular (nur die Feldnamen, nie die
 * Werte), wie lange, mit welchem Ergebnis und welcher Meldung. Nur in Verwaltung und Apps (dort setzt die
 * Erfassung im Browser das Cookie), geschrieben wird nach der Antwort.
 */
export async function aktionErfassen(formData: FormData | null, ausgang: AktionAusgang): Promise<void> {
  const kennung = (await cookies()).get(NUTZUNG_COOKIE)?.value;
  if (!kennung) return;
  const [sitzung, aufruf] = kennung.split(".");
  const referer = (await headers()).get("referer");
  if (!sitzung || !referer) return;
  const url = new URL(referer);
  const bereich = bereichVon(url.pathname);
  if (!bereich) return;
  const [benutzer, an] = await Promise.all([aktuellerBenutzer(), nutzungAn()]);
  if (!benutzer || !an) return;
  const felder = formData
    ? [...new Set([...formData.keys()].filter((k) => !k.startsWith("$") && /^[A-Za-z_][\w-]{0,60}$/.test(k)).map(feldnameBereinigen))].sort().slice(0, 10)
    : [];
  const zeile: NutzungZeile = {
    // Beginn der Aktion, damit sie hinter dem Klick steht, der sie ausgelöst hat (Gerätezeit gleicht /api/nutzung ab)
    am: new Date(Date.now() - ausgang.dauerMs).toISOString(),
    sitzung: sitzung.slice(0, 40),
    aufruf: aufruf?.slice(0, 40) ?? null,
    person: pseudonym(benutzer.id),
    rolle: benutzer.rolle,
    bereich,
    art: "aktion",
    pfad: pfadNormalisieren(url.pathname + url.search),
    ziel: felder.join(", ") || "(ohne Felder)",
    dauer_ms: Math.round(ausgang.dauerMs),
    daten: {
      ergebnis: ausgang.ergebnis,
      // Systemfehler stehen mit allen Einzelheiten im Fehlerprotokoll; hier nur, dass es einer war.
      ...(ausgang.meldung ? { meldung: ausgang.system ? "Systemfehler" : textBereinigen(ausgang.meldung, 120) } : {}),
      ...(ausgang.system ? { system: true } : {}),
    },
  };
  after(() => nutzungSpeichern([zeile]));
}

/** Nutzungsdaten älter als die Aufbewahrung löschen (Takt, einmal am Tag). */
export async function nutzungAufraeumen(): Promise<string> {
  const grenze = new Date(Date.now() - AUFBEWAHRUNG_TAGE * TAG_MS).toISOString();
  const { count, error } = await dbRoh().from("nutzung").delete({ count: "exact" }).lt("am", grenze);
  if (error) {
    if (TABELLE_FEHLT.includes(error.code)) return "Migration fehlt";
    throw new Error(`App-Nutzung aufräumen: ${error.message} [${error.code}]`);
  }
  return `${count ?? 0} alte Einträge entfernt`;
}

/** Alles löschen (Knopf in den Einstellungen). */
export async function nutzungAllesLoeschen(): Promise<number> {
  const { count } = await db().from("nutzung").delete({ count: "exact" }).gte("id", 0);
  return count ?? 0;
}

export type NutzungUeberblick = {
  unmigriert: boolean;
  ereignisse7: number;
  aufrufe7: number;
  gesamt: number;
  aeltester: string | null;
};

/** Zahlen für Einstellungen → App-Nutzung. */
export async function nutzungUeberblick(): Promise<NutzungUeberblick> {
  const seit = new Date(Date.now() - 7 * TAG_MS).toISOString();
  const [gesamt, ereignisse7, aufrufe7, aeltester] = await Promise.all([
    dbRoh().from("nutzung").select("id", { count: "exact", head: true }),
    dbRoh().from("nutzung").select("id", { count: "exact", head: true }).gte("am", seit),
    dbRoh().from("nutzung").select("id", { count: "exact", head: true }).gte("am", seit).eq("art", "seite"),
    dbRoh().from("nutzung").select("am").order("am").limit(1).maybeSingle(),
  ]);
  const fehler = gesamt.error ?? ereignisse7.error ?? aufrufe7.error ?? aeltester.error;
  if (fehler) {
    if (TABELLE_FEHLT.includes(fehler.code)) return { unmigriert: true, ereignisse7: 0, aufrufe7: 0, gesamt: 0, aeltester: null };
    // Sonst wie jede Abfrage über db(): mit Ort und Abhilfe
    throw new DbFehler(fehler, { tabelle: "nutzung", vorgang: "lesen" });
  }
  return {
    unmigriert: false,
    gesamt: gesamt.count ?? 0,
    ereignisse7: ereignisse7.count ?? 0,
    aufrufe7: aufrufe7.count ?? 0,
    aeltester: (aeltester.data?.am as string | undefined) ?? null,
  };
}

/** Alle Zeilen der letzten `tage` Tage, in Seiten zu 1000 (mehr gibt Supabase je Abfrage nicht heraus). */
export async function nutzungLaden(tage: number): Promise<NutzungZeile[]> {
  const seit = new Date(Date.now() - tage * TAG_MS).toISOString();
  const zeilen: NutzungZeile[] = [];
  const SEITE = 1000;
  for (let ab = 0; ; ab += SEITE) {
    const { data } = await db()
      .from("nutzung")
      .select("am, sitzung, aufruf, person, rolle, bereich, art, pfad, ziel, dauer_ms, daten")
      .gte("am", seit)
      .order("id")
      .range(ab, ab + SEITE - 1);
    zeilen.push(...((data ?? []) as NutzungZeile[]));
    if (!data || data.length < SEITE) break;
  }
  return zeilen;
}
