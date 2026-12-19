/**
 * Pflichtangaben eines Fahrzeugs aus dem Fahrzeugschein (Zulassungsbescheinigung Teil I). Ohne Abhängigkeiten,
 * damit Verwaltung, Website und Tests dieselbe Regel nehmen (getestet in fahrzeug-daten.test.ts).
 *
 * Fehlt eine Angabe, wird nichts gesperrt (Wunsch des Betreibers): Die Verwaltung zeigt einen Hinweis und die
 * Liste „Fahrzeugdaten fehlen“, die Website fragt bei der Online-Buchung nach dem Fahrzeugschein.
 */

export type FahrzeugPflicht = { fin?: string | null; hsn?: string | null; tsn?: string | null; motorcode?: string | null };

/** FIN: 17 Zeichen, Buchstaben und Ziffern ohne I, O und Q (ISO 3779). */
export const istFin = (fin: string) => /^[A-HJ-NPR-Z0-9]{17}$/.test(fin.trim().toUpperCase());
/** Feld 2.1 (Herstellerschlüsselnummer): vier Ziffern. */
export const istHsn = (hsn: string) => /^\d{4}$/.test(hsn.trim());
/** Feld 2.2 (Typschlüsselnummer): die ersten drei Stellen zählen, dahinter darf die Prüfziffer stehen. */
export const istTsn = (tsn: string) => /^[A-Z0-9]{3}[A-Z0-9]{0,7}$/.test(tsn.trim().toUpperCase());

/** Was fehlt oder offensichtlich falsch ist, in der Reihenfolge des Fahrzeugscheins. Leer = vollständig. */
export function fehlendeAngaben(f: FahrzeugPflicht | null | undefined): string[] {
  const fehlt: string[] = [];
  if (!istHsn(f?.hsn ?? "")) fehlt.push("HSN (2.1)");
  if (!istTsn(f?.tsn ?? "")) fehlt.push("TSN (2.2)");
  if (!istFin(f?.fin ?? "")) fehlt.push("FIN");
  if (!(f?.motorcode ?? "").trim()) fehlt.push("Motorkennbuchstaben");
  return fehlt;
}

export const vollstaendig = (f: FahrzeugPflicht | null | undefined) => fehlendeAngaben(f).length === 0;

export const KRAFTSTOFFE: [string, string][] = [
  ["", "nicht angegeben"],
  ["benzin", "Benzin"],
  ["diesel", "Diesel"],
  ["hybrid", "Hybrid"],
  ["elektro", "Elektro"],
  ["gas", "Gas (LPG/CNG)"],
];
export const GETRIEBE: [string, string][] = [
  ["", "nicht angegeben"],
  ["schalter", "Schaltgetriebe"],
  ["automatik", "Automatik"],
];
export const ANTRIEBE: [string, string][] = [
  ["", "nicht angegeben"],
  ["front", "Frontantrieb"],
  ["heck", "Heckantrieb"],
  ["allrad", "Allrad"],
];

/** HU-Monat „JJJJ-MM“ aus Eingaben wie „03/2027“, „3.27“, „2027-03“. Leer oder Unlesbares ergibt "". */
export function huMonat(eingabe: string): string {
  const s = eingabe.trim();
  let m = /^(\d{4})-(\d{1,2})$/.exec(s);
  if (m) return gueltig(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})\s*[./-]\s*(\d{2}|\d{4})$/.exec(s);
  if (m) return gueltig(m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]), Number(m[1]));
  return "";
}

function gueltig(jahr: number, monat: number): string {
  if (monat < 1 || monat > 12 || jahr < 2000 || jahr > 2100) return "";
  return `${jahr}-${String(monat).padStart(2, "0")}`;
}

/** „03/2027“ für die Anzeige. */
export const huText = (hu: string) => (/^\d{4}-\d{2}$/.test(hu) ? `${hu.slice(5)}/${hu.slice(0, 4)}` : "");
