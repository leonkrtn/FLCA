/**
 * Anzahlung und Vorabzahlung ohne Datenbank (getestet in regeln.test.ts). Läuft auf dem Server und im Browser.
 *
 * Ablauf (src/lib/zahlung/daten.ts): Das Büro bestätigt eine Online-Anfrage, der Kunde bekommt mit der
 * Bestätigung einen Zahlungslink. Ohne Zahlung bis zur Frist verfällt der Termin. Absage bis zur
 * Erstattungsfrist: volles Geld zurück; später oder nicht erschienen: die Anzahlung bleibt als Ausfallgebühr.
 * Beim Rechnungsentwurf wird das Gezahlte verrechnet (`bereits_bezahlt_cent`).
 *
 * Mit der Zahlung kommt online ein Vertrag zustande (Fernabsatz), also hat der Kunde 14 Tage Widerrufsrecht. Eine
 * Absage in dieser Frist ist ein Widerruf und muss voll erstattet werden (§ 357 BGB), auch kurz vor dem Termin.
 * Einbehalten wird höchstens die Anzahlung, nie ein vorab gezahlter Festpreis (AGB § 10 Abs. 3).
 */

import { berlinDatum, plusTage } from "../zeit";

/** Widerrufsfrist für Verbraucher im Fernabsatz (§ 355 Abs. 2 BGB). */
export const WIDERRUFSFRIST_TAGE = 14;

export type LeistungFuerZahlung = { id: string; anzahlung_cent?: number | null; preis_cent: number | null; preis_ab: boolean };

/**
 * Verlangte Anzahlung: je Leistung ihr eigener Betrag oder der Standard, höchstens ihr Festpreis. Eine Leistung
 * mit 0 verlangt nichts. Angebotspreise (am Termin festgehalten) gehen vor den Listenpreis.
 */
export function anzahlungBetrag(leistungen: LeistungFuerZahlung[], standardCent: number, angebot: Record<string, { cent: number | null }> = {}): number {
  return leistungen.reduce((summe, l) => {
    const verlangt = l.anzahlung_cent ?? standardCent;
    const preis = angebot[l.id]?.cent ?? l.preis_cent;
    const deckel = preis !== null && !l.preis_ab ? preis : Infinity;
    return summe + Math.max(0, Math.min(verlangt, deckel));
  }, 0);
}

/** Voller Betrag vorab, nur wenn jede Leistung einen Festpreis hat (kein „ab“, kein „auf Anfrage“). */
export function vollBetrag(leistungen: LeistungFuerZahlung[], angebot: Record<string, { cent: number | null }> = {}): number | null {
  if (!leistungen.length) return null;
  let summe = 0;
  for (const l of leistungen) {
    const preis = angebot[l.id]?.cent ?? l.preis_cent;
    if (preis === null || l.preis_ab) return null;
    summe += preis;
  }
  return summe;
}

/**
 * Läuft die Widerrufsfrist noch? Sie beginnt mit dem Vertragsschluss (hier der Zahlung) und endet mit Ablauf des
 * 14. Tages danach (§§ 187, 188 BGB), gerechnet in Berliner Kalendertagen. Ohne Zahlungszeitpunkt: ja (zugunsten
 * des Kunden).
 */
export function widerrufsfristLaeuft(bezahltAm: string | null, jetzt: Date): boolean {
  if (!bezahltAm) return true;
  return berlinDatum(jetzt) <= plusTage(berlinDatum(new Date(bezahltAm)), WIDERRUFSFRIST_TAGE);
}

/**
 * Erstattung bei Absage durch den Kunden: wenn bis zur Abgabe noch mindestens die Frist bleibt, und immer, solange
 * die Widerrufsfrist läuft (die Absage ist dann ein Widerruf).
 */
export function erstattungBeiAbsage(beginn: string | null, jetzt: Date, fristStd: number, bezahltAm: string | null = null): boolean {
  if (!beginn) return true;
  if (widerrufsfristLaeuft(bezahltAm, jetzt)) return true;
  return new Date(beginn).getTime() - jetzt.getTime() >= fristStd * 3600000;
}

/**
 * Was bei einer Ausfallgebühr bleibt und was zurückgeht: einbehalten wird höchstens die verlangte Anzahlung. Wer
 * gleich den ganzen Festpreis gezahlt hat, bekommt den Rest zurück (sonst wäre die Pauschale höher als der Schaden,
 * § 309 Nr. 5 BGB, und höher, als AGB § 10 Abs. 3 sagt).
 */
export function ausfallAufteilen(gezahltCent: number, anzahlungCent: number): { einbehalten: number; zurueck: number } {
  const einbehalten = Math.max(0, Math.min(gezahltCent, anzahlungCent));
  return { einbehalten, zurueck: gezahltCent - einbehalten };
}

export type ZahlungsStatus = "offen" | "bezahlt" | "erstattet" | "einbehalten" | "verrechnet" | "verfallen";

/** Was mit einer bezahlten Anzahlung passiert, wenn der Termin endet. */
export function nachTerminende(status: ZahlungsStatus, terminStatus: string, erstatten: boolean): ZahlungsStatus | "erstatten" {
  if (status !== "bezahlt") return status;
  if (terminStatus === "nicht_erschienen") return "einbehalten";
  if (terminStatus === "abgelehnt") return "erstatten";
  if (terminStatus === "storniert") return erstatten ? "erstatten" : "einbehalten";
  return status;
}

export const ZAHLUNG_TEXT: Record<ZahlungsStatus, string> = {
  offen: "Zahlung offen",
  bezahlt: "Bezahlt",
  erstattet: "Erstattet",
  einbehalten: "Als Ausfallgebühr einbehalten",
  verrechnet: "Mit der Rechnung verrechnet",
  verfallen: "Nicht bezahlt, Termin verfallen",
};
