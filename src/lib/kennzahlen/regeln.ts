/**
 * Kennzahlen des Betriebs (Verwaltung → Rechnungen → Kennzahlen): Umsatz, offene Posten, Auslastung, wie viele
 * Anfragen zum Termin werden, wie viele Kostenvoranschläge angenommen werden. Ohne Datenbank, getestet; geladen
 * wird in `daten.ts`.
 *
 * Umsatz ist netto nach Rechnungsdatum. Stornorechnungen zählen negativ mit, so hebt ein Storno sein Original auf
 * und eine berichtigte Fassung zählt nur einmal. Frühere Rechnungen aus der Datenübernahme zählen nicht.
 */
import { offenerBetrag } from "../rechnung/korrektur";
import { plusMonate, plusTage, wochentag } from "../zeit";

export type RechnungZeile = {
  status: string;
  storno_zu: string | null;
  rechnungsdatum: string | null;
  faellig_am: string | null;
  summe_netto_cent: number;
  summe_brutto_cent: number;
  bereits_bezahlt_cent: number | null;
};

export type TerminZeile = {
  status: string;
  quelle: string;
  /** Berliner Tag der Anfrage bzw. des Eintrags */
  angelegt: string;
  /** Berliner Tag des Termins, leer ohne Zeit */
  tag: string | null;
  /** Arbeitszeit in Minuten (Ende minus Beginn), 0 ohne Zeit */
  minuten: number;
  bestaetigt: boolean;
};

export type KvZeile = { status: string; abgeschlossen: string | null };

type Fenster = [string, string];

/** Monat „YYYY-MM“ als Tage von/bis (bis ausschließlich). */
export function monatsGrenzen(monat: string): { von: string; bis: string } {
  return { von: `${monat}-01`, bis: plusMonate(`${monat}-01`, 1) };
}

/** Die letzten `anzahl` Monate bis einschließlich `monat`, ältester zuerst. */
export function monateBis(monat: string, anzahl: number): string[] {
  return Array.from({ length: anzahl }, (_, i) => plusMonate(`${monat}-01`, i - anzahl + 1).slice(0, 7));
}

const imMonat = (tag: string | null, monat: string) => Boolean(tag && tag.slice(0, 7) === monat);

export function umsatz(rechnungen: RechnungZeile[], monat: string): { nettoCent: number; anzahl: number; schnittCent: number } {
  const gestellt = rechnungen.filter((r) => r.status !== "entwurf" && imMonat(r.rechnungsdatum, monat));
  const nettoCent = gestellt.reduce((s, r) => s + Number(r.summe_netto_cent), 0);
  // Gezählt werden Rechnungen, die gelten: keine Stornorechnung, kein storniertes Original
  const anzahl = gestellt.filter((r) => !r.storno_zu && r.status !== "storniert").length;
  return { nettoCent, anzahl, schnittCent: anzahl ? Math.round(nettoCent / anzahl) : 0 };
}

/** Umsatz eines einzelnen Tages (Dashboard), gezählt wie im Monat: netto nach Rechnungsdatum, Stornos negativ. */
export function umsatzAm(rechnungen: Pick<RechnungZeile, "status" | "rechnungsdatum" | "summe_netto_cent">[], tag: string): number {
  return rechnungen.filter((r) => r.status !== "entwurf" && r.rechnungsdatum === tag).reduce((s, r) => s + Number(r.summe_netto_cent), 0);
}

export type Altersstufe = "nicht_faellig" | "bis30" | "bis60" | "ueber60";

export const ALTERSSTUFEN: { schluessel: Altersstufe; titel: string }[] = [
  { schluessel: "nicht_faellig", titel: "Noch nicht fällig" },
  { schluessel: "bis30", titel: "Bis 30 Tage überfällig" },
  { schluessel: "bis60", titel: "31 bis 60 Tage überfällig" },
  { schluessel: "ueber60", titel: "Über 60 Tage überfällig" },
];

/**
 * Offene Forderungen nach Alter. Nur Rechnungen, auf die noch Geld kommt (gestellt, offener Betrag über null);
 * Erstattungen an Kunden stehen nicht darin. Ohne Fälligkeit zählt das Rechnungsdatum.
 */
export function offenePosten(rechnungen: RechnungZeile[], heute: string): Record<Altersstufe, { cent: number; anzahl: number }> {
  const stufen = Object.fromEntries(ALTERSSTUFEN.map((s) => [s.schluessel, { cent: 0, anzahl: 0 }])) as Record<Altersstufe, { cent: number; anzahl: number }>;
  for (const r of rechnungen) {
    if (r.status !== "gestellt" || r.storno_zu) continue;
    const offen = offenerBetrag(r);
    if (offen <= 0) continue;
    const faellig = r.faellig_am ?? r.rechnungsdatum ?? heute;
    const stufe: Altersstufe = faellig >= heute ? "nicht_faellig" : faellig >= plusTage(heute, -30) ? "bis30" : faellig >= plusTage(heute, -60) ? "bis60" : "ueber60";
    stufen[stufe].cent += offen;
    stufen[stufe].anzahl++;
  }
  return stufen;
}

/** Quote in Prozent, gerundet; ohne Grundlage null (dann „–“ statt 0 %). */
export function quote(teil: number, ganzes: number): number | null {
  return ganzes > 0 ? Math.round((teil / ganzes) * 100) : null;
}

/**
 * Online-Anfragen eines Monats (nach Tag der Anfrage): angenommen heißt, sie wurde je bestätigt (auch wenn der
 * Termin später abgesagt wurde). Noch offene Anfragen zählen nicht in die Quote.
 */
export function anfragen(termine: TerminZeile[], monat: string) {
  const liste = termine.filter((t) => t.quelle === "website" && imMonat(t.angelegt, monat));
  const offen = liste.filter((t) => t.status === "angefragt").length;
  const angenommen = liste.filter((t) => t.bestaetigt).length;
  const abgelehnt = liste.filter((t) => t.status === "abgelehnt").length;
  return { gesamt: liste.length, angenommen, abgelehnt, offen, quote: quote(angenommen, liste.length - offen) };
}

/** Termine eines Monats nach Ausgang: erledigt, nicht erschienen. */
export function termineErgebnis(termine: TerminZeile[], monat: string) {
  const liste = termine.filter((t) => imMonat(t.tag, monat));
  const erledigt = liste.filter((t) => t.status === "erledigt").length;
  const nichtErschienen = liste.filter((t) => t.status === "nicht_erschienen").length;
  return { erledigt, nichtErschienen, ausfallQuote: quote(nichtErschienen, erledigt + nichtErschienen) };
}

/** Kostenvoranschläge, die im Monat abgeschlossen wurden, und was der Kunde geantwortet hat. */
export function kostenvoranschlaege(kvs: KvZeile[], monat: string) {
  const liste = kvs.filter((k) => k.status !== "entwurf" && imMonat(k.abgeschlossen, monat));
  const angenommen = liste.filter((k) => k.status === "angenommen").length;
  const abgelehnt = liste.filter((k) => k.status === "abgelehnt").length;
  return { gesamt: liste.length, angenommen, abgelehnt, offen: liste.length - angenommen - abgelehnt, quote: quote(angenommen, angenommen + abgelehnt) };
}

/**
 * Auslastung eines Monats: Minuten bestätigter und erledigter Termine geteilt durch Öffnungszeit mal Arbeitsplätze.
 * Feiertage, Urlaub und Ausfälle kennt die Rechnung nicht, sie ist eine Näherung für den Vergleich zwischen Monaten.
 * Für den laufenden Monat zählt die Öffnungszeit nur bis `bisTag` (ausschließlich), sonst wirkte er halb leer.
 */
export function auslastung(
  termine: TerminZeile[],
  monat: string,
  oeffnungszeiten: Record<string, Fenster[]>,
  plaetze: number,
  bisTag?: string,
): { belegtMin: number; moeglichMin: number; quote: number | null } {
  const { von, bis } = monatsGrenzen(monat);
  return auslastungZeitraum(termine, von, bisTag && bisTag < bis ? bisTag : bis, oeffnungszeiten, plaetze);
}

/** Dasselbe für einen beliebigen Zeitraum (`ende` ausschließlich), im Dashboard für den heutigen Tag. */
export function auslastungZeitraum(
  termine: Pick<TerminZeile, "status" | "tag" | "minuten">[],
  von: string,
  ende: string,
  oeffnungszeiten: Record<string, Fenster[]>,
  plaetze: number,
): { belegtMin: number; moeglichMin: number; quote: number | null } {
  let moeglichMin = 0;
  for (let tag = von; tag < ende; tag = plusTage(tag, 1)) {
    for (const [a, b] of oeffnungszeiten[String(wochentag(tag))] ?? []) moeglichMin += Math.max(0, minuten(b) - minuten(a));
  }
  moeglichMin *= Math.max(1, plaetze);
  const belegtMin = termine
    .filter((t) => (t.status === "bestaetigt" || t.status === "erledigt") && t.tag !== null && t.tag >= von && t.tag < ende)
    .reduce((s, t) => s + t.minuten, 0);
  return { belegtMin, moeglichMin, quote: quote(belegtMin, moeglichMin) };
}

const minuten = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Veränderung zum Vergleichswert in Prozent, gerundet; ohne Vergleich null. */
export function veraenderung(jetzt: number, vorher: number): number | null {
  return vorher ? Math.round(((jetzt - vorher) / Math.abs(vorher)) * 100) : null;
}
