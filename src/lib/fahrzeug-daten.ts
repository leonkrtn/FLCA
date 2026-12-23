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

/** Was der Kunde beim Anlegen seines Autos einträgt, gelesen über `lies(feldname)` (leer = nicht angegeben). */
export type KundenAngaben = {
  marke: string;
  modell: string;
  marke_modell: string;
  hsn: string;
  tsn: string;
  fin: string;
  motorcode: string;
  erstzulassung: string;
  leistung_kw: number | null;
  hubraum_ccm: number | null;
  kraftstoff: string;
  hu_faellig: string;
  reifengroesse: string;
  km_stand: number | null;
};

/**
 * Angaben des Kunden aus dem Fahrzeugschein prüfen. Alles ist freiwillig, aber was dasteht, muss stimmen können: Nach
 * FIN, HSN und TSN werden Teile bestellt, und sind sie da, fragt die Terminanfrage nicht mehr nach dem Schein.
 */
export function angabenVomKunden(lies: (feld: string) => string): { daten: KundenAngaben; fehler: Record<string, string> } {
  const fehler: Record<string, string> = {};
  // Auf dem Schein stehen die Nummern in Lücken, abgetippt oft mit Leerzeichen
  const eng = (feld: string) => lies(feld).replace(/[\s.-]/g, "").toUpperCase();
  const zahl = (feld: string, bis: number, beispiel: string) => {
    const s = lies(feld).replace(/\s|km|kw|cm³|ccm/gi, "");
    if (!s) return null;
    // „85.000“ mit Tausenderpunkt, sonst nur Ziffern: „110/5000“ (Leistung bei Drehzahl) wäre sonst 1105000
    const n = /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s) ? Number(s.replace(/\./g, "")) : NaN;
    if (n > 0 && n <= bis) return n;
    fehler[feld] = `Bitte nur die Zahl angeben, z. B. ${beispiel}.`;
    return null;
  };
  const marke = lies("marke");
  const modell = lies("modell");
  const hsn = eng("hsn");
  const tsn = eng("tsn");
  const fin = eng("fin");
  const hu = huMonat(lies("hu_faellig"));
  const kraftstoff = lies("kraftstoff");
  if (hsn && !istHsn(hsn)) fehler.hsn = "Vier Ziffern, z. B. 0603.";
  if (tsn && !istTsn(tsn)) fehler.tsn = "Mindestens drei Zeichen, z. B. BGU.";
  if (fin && !istFin(fin)) fehler.fin = `Die FIN hat 17 Zeichen, ohne I, O und Q.${fin.length === 17 ? "" : ` Eingegeben sind ${fin.length}.`}`;
  if (lies("hu_faellig") && !hu) fehler.hu_faellig = "Bitte als Monat und Jahr angeben, z. B. 03/2027.";
  const daten = {
    marke,
    modell,
    marke_modell: [marke, modell].filter(Boolean).join(" "),
    hsn,
    tsn,
    fin,
    motorcode: lies("motorcode").toUpperCase(),
    erstzulassung: lies("erstzulassung"),
    leistung_kw: zahl("leistung_kw", 2000, "110"),
    hubraum_ccm: zahl("hubraum_ccm", 20_000, "1968"),
    kraftstoff: KRAFTSTOFFE.some(([k]) => k === kraftstoff) ? kraftstoff : "",
    hu_faellig: hu,
    reifengroesse: lies("reifengroesse"),
    km_stand: zahl("km_stand", 3_000_000, "85000"),
  };
  return { daten, fehler };
}

/** Nur was am vorhandenen Auto noch leer ist: Was das Büro eingetragen hat, überschreibt der Kunde beim Anlegen nicht. */
export function nurFehlendes(vorhanden: Record<string, unknown>, neu: KundenAngaben): Partial<KundenAngaben> {
  const leer = (w: unknown) => w === null || w === undefined || w === "";
  // Marke und Modell gehören zusammen, sonst stünde „VW“ neben dem Modell eines anderen Eintrags
  const name = ["marke", "modell", "marke_modell"];
  const nameDa = name.some((k) => !leer(vorhanden[k]));
  return Object.fromEntries(Object.entries(neu).filter(([k, w]) => !leer(w) && (name.includes(k) ? !nameDa : leer(vorhanden[k]))));
}
