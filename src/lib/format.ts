import { ZONE } from "./zeit";

/** Cent als Euro-Betrag, z. B. 4000 → „40,00 €“. */
export function euro(cent: number): string {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cent / 100);
}

/**
 * Wie `euro`, aber mit Bruchteilen eines Cents, wenn es welche gibt: 1260,5 → „12,605 €“, 4000 → „40,00 €“.
 * Für Einzelpreise auf Belegen (siehe `einzelpreisAnzeige`).
 */
export function euroGenau(cent: number): string {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(cent / 100);
}

/**
 * Zahl aus einer Eingabe, deutsch oder nicht: „1.250,50“ → 1250.5, „12,5“ → 12.5, aber auch „12.50“ → 12.5
 * (am Rechner tippt man oft den Punkt). Ein Punkt ohne Komma gilt nur dann als Tausendertrenner, wenn genau
 * drei Ziffern folgen („120.000 km“). Leer oder unlesbar: null.
 */
export function zahlAusText(text: string): number | null {
  let t = text.replace(/[\s€%]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Cent als Preisangabe der Website: „40 €“, „ab 95 €“, „Preis auf Anfrage“. */
export function preis(cent: number | null, ab = false): string {
  if (cent === null) return "auf Anfrage";
  const betrag = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cent % 100 === 0 ? 0 : 2,
  }).format(cent / 100);
  return ab ? `ab ${betrag}` : betrag;
}

/** Telefonnummer als tel:-Link im internationalen Format. */
export function telHref(telefon: string): string {
  const ziffern = telefon.replace(/[^\d+]/g, "");
  if (ziffern.startsWith("+")) return `tel:${ziffern}`;
  if (ziffern.startsWith("00")) return `tel:+${ziffern.slice(2)}`;
  if (ziffern.startsWith("0")) return `tel:+49${ziffern.slice(1)}`;
  return `tel:${ziffern}`;
}

/**
 * WhatsApp-Link. wa.me will die Nummer international ohne + und ohne 00; Kunden tragen sie aber in jeder Form ein
 * („0171 …“, „(0171) …“, „0049 …“, „+49 …“). Deshalb dieselbe Umrechnung wie bei telHref, nicht am Aufrufer.
 */
export function whatsappHref(nummer: string, text?: string): string {
  const international = telHref(nummer).slice("tel:".length).replace(/\D/g, "");
  return `https://wa.me/${international}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function mapsHref(strasse: string, plz: string, ort: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${strasse}, ${plz} ${ort}`)}`;
}

const datumFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: ZONE });
const datumLang = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: ZONE });
const tagMonatFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", timeZone: ZONE });
const datumKurz = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: ZONE });
const monatFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: ZONE });
const zeitFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: ZONE });

const alsDatum = (wert: string | Date) =>
  wert instanceof Date ? wert : /^\d{4}-\d{2}-\d{2}$/.test(wert) ? new Date(`${wert}T12:00:00Z`) : new Date(wert);

/** 01.12.2026 */
export function datum(wert: string | Date | null | undefined): string {
  return wert ? datumFormat.format(alsDatum(wert)) : "";
}
const teilFormat = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: ZONE });
/** Einzelteile für eine Datumskachel: { tag: "24", monat: "Dez.", wochentag: "Do.", jahr: "2026" } */
export function datumTeile(wert: string | Date): { tag: string; monat: string; wochentag: string; jahr: string } {
  const t = Object.fromEntries(teilFormat.formatToParts(alsDatum(wert)).map((x) => [x.type, x.value]));
  return { tag: t.day ?? "", monat: t.month ?? "", wochentag: t.weekday ?? "", jahr: t.year ?? "" };
}
/** Dienstag, 1. Dezember */
export function datumLangText(wert: string | Date): string {
  return datumLang.format(alsDatum(wert));
}
/** 30.11. (Ende eines Angebots, das Jahr ist klar) */
export function tagMonat(wert: string | Date): string {
  return tagMonatFormat.format(alsDatum(wert));
}
/**
 * Dauer einer Leistung für Kunden: „ca. 30 Min.“, „ca. 1,5 Std.“, ab sieben Stunden „ganzer Tag“. Lang
 * („ca. 30 Minuten“) auf der Seite einer einzelnen Leistung.
 */
export function dauerText(min: number, lang = false): string {
  if (min >= 420) return "ganzer Tag";
  if (min >= 60) return `ca. ${String(Math.round((min / 60) * 2) / 2).replace(".", ",")} ${lang ? "Stunden" : "Std."}`;
  return `ca. ${min} ${lang ? "Minuten" : "Min."}`;
}
/** Di., 01.12. */
export function datumKurzText(wert: string | Date): string {
  return datumKurz.format(alsDatum(wert));
}
/** November 2026 */
export function monatText(wert: string | Date): string {
  return monatFormat.format(alsDatum(wert));
}
/** 09:30 */
export function zeit(wert: string | Date): string {
  return zeitFormat.format(alsDatum(wert));
}
/** 01.12.2026, 09:30 */
export function datumZeit(wert: string | Date | null | undefined): string {
  return wert ? `${datum(wert)}, ${zeit(wert)}` : "";
}

/**
 * Telefonnummer zum Vergleichen: nur Ziffern, international (wie telHref). „0171 123“, „+49 171 123“ und
 * „0049 (171) 123“ ergeben dasselbe.
 */
export function telefonVergleich(telefon: string): string {
  return telHref(telefon).slice("tel:".length).replace(/\D/g, "");
}

/** Kennzeichen zum Vergleichen, wie die Spalte fahrzeuge.kennzeichen_norm: „of-ab 123“ = „OFAB123“. */
export function kennzeichenNorm(wert: string): string {
  return wert.toUpperCase().replace(/[^A-ZÄÖÜ0-9]/g, "");
}

/** Kennzeichen einheitlich groß, mit einfachen Leerzeichen. */
export function kennzeichen(wert: string): string {
  return wert.toUpperCase().replace(/\s+/g, " ").trim();
}

/** Text mit Leerzeilen in Absätze teilen. */
export function absaetze(text: string): string[] {
  return text.split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
}

/** Zeilen eines Textfelds als Liste. */
export function zeilen(text: string): string[] {
  return text.split("\n").map((z) => z.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
}

/**
 * Name einer fremden Person für die Website gekürzt: „Ruan Sonnen“ → „Ruan S.“. Bewertungen stehen sonst mit vollem
 * Namen auf einer Seite, die der Verfasser nie freigegeben hat (Datensparsamkeit). Schon gekürzte bleiben.
 */
export function kurzName(name: string): string {
  const teile = name.trim().split(/\s+/).filter(Boolean);
  if (teile.length < 2) return teile[0] ?? "";
  const nachname = teile[teile.length - 1];
  return `${teile.slice(0, -1).join(" ")} ${nachname.endsWith(".") ? nachname : `${nachname[0]}.`}`;
}
