/**
 * App-Nutzung: Regeln ohne Datenbank und ohne Abhängigkeiten, weil sie im Browser (Erfassung) und auf dem Server
 * (Annahme, Bericht) gleich gelten müssen.
 *
 * Erfasst wird, *wie* die Verwaltung und die beiden Handy-Apps bedient werden, nie *was* darin steht: keine
 * Eingaben, keine Namen von Kunden, keine Kennzeichen. Deshalb gehen Pfade, Texte und Meldungen hier durch,
 * bevor sie den Browser verlassen, und auf dem Server noch einmal (der Browser ist nicht vertrauenswürdig).
 */

export const NUTZUNG_BEREICHE = ["admin", "app", "team"] as const;
export type NutzungBereich = (typeof NUTZUNG_BEREICHE)[number];

/**
 * seite: Seite geöffnet · verlassen: Seite verlassen (mit sichtbarer Zeit) · klick: Knopf, Link, Reiter …
 * tot: wiederholtes Tippen auf etwas, das nicht reagiert · eingabe: erstes Feld eines Formulars angetippt
 * aktion: Server Action ausgeführt (vom Server) · fehler: Programmfehler im Browser
 */
export const NUTZUNG_ARTEN = ["seite", "verlassen", "klick", "tot", "eingabe", "aktion", "fehler"] as const;
export type NutzungArt = (typeof NUTZUNG_ARTEN)[number];

/** So lange bleiben Nutzungsdaten, danach löscht der Takt sie. */
export const AUFBEWAHRUNG_TAGE = 90;

/** Zeiträume für die Datei in den Einstellungen. */
export const EXPORT_TAGE = [7, 30, 90] as const;

/** Cookie, über das eine Server Action ihrem Seitenaufruf zugeordnet wird (`sitzung.aufruf`). */
export const NUTZUNG_COOKIE = "nutzung";

/**
 * Länger wartet niemand auf eine Seite: Danach gilt sie als nicht fertig geworden. Längere Ladezeiten in den
 * Daten stammen aus dem Hintergrund (iPhone hält die Web-App an, Timer laufen erst beim Zurückkehren weiter)
 * und zählen im Bericht nicht.
 */
export const LADEN_HOECHSTENS_MS = 30_000;

/** Doppelt in ein Textfeld tippen markiert ein Wort; das ist kein „toter“ Klick. */
export const TEXTFELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]),textarea,label,[contenteditable]';

/** Ein Ereignis, wie es der Browser schickt. */
export type NutzungRoh = {
  art: NutzungArt;
  /** Millisekunden seit 1970 (Uhr des Geräts) */
  am: number;
  sitzung: string;
  aufruf: string;
  pfad: string;
  ziel?: string;
  dauer_ms?: number;
  daten?: Record<string, string | number | boolean | null>;
};

/** Eine Zeile der Tabelle `nutzung`. */
export type NutzungZeile = {
  am: string;
  sitzung: string;
  aufruf: string | null;
  person: string | null;
  rolle: string | null;
  bereich: NutzungBereich;
  art: NutzungArt;
  pfad: string;
  ziel: string | null;
  dauer_ms: number | null;
  daten: Record<string, string | number | boolean | null>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATUM = /^\d{4}-\d{2}(-\d{2})?$/;
// Werte, die nach Steuerung aussehen (bereich=fehler, ansicht=erledigt), nicht nach Inhalt (q=Müller)
const STEUERWERT = /^[a-z][a-z0-9_-]{0,23}$/;
// Felder mit freiem Text: immer verdeckt, auch wenn der Wert wie ein Steuerwert aussieht (q=meier)
const FREITEXT = new Set(["q", "suche", "such", "name", "an", "betreff", "text", "kennzeichen", "telefon", "email", "mail"]);

/** Ein Pfadteil: Kennungen und Zahlen werden zu Platzhaltern, damit alle Kundenseiten eine Seite sind. */
function teilNormalisieren(teil: string): string {
  if (!teil) return teil;
  let t = teil;
  try {
    t = decodeURIComponent(teil);
  } catch {
    // Kaputt kodiert: dann gilt er als Schlüssel, nicht als lesbarer Teil.
    return "[schluessel]";
  }
  if (UUID.test(t)) return "[id]";
  if (/^\d+$/.test(t)) return "[n]";
  if (DATUM.test(t)) return "[datum]";
  // Gerätelinks, Tokens, Inventar- und Belegnummern (RE-2026-0001, G-0012)
  if (/\d/.test(t) && /[a-z]/i.test(t) && /^[A-Za-z0-9._-]+$/.test(t) && (t.length >= 16 || /^[A-Za-z]{1,4}[-_]?\d/.test(t))) return "[schluessel]";
  if (t.length >= 24) return "[schluessel]";
  return teil;
}

/**
 * Macht aus einer Adresse den Seitennamen für die Auswertung: `/admin/kunden/<uuid>?q=Müller&bereich=fehler`
 * wird zu `/admin/kunden/[id]?bereich=fehler&q=…`. Steuerwerte bleiben, alles andere (Suchtexte) nicht.
 */
export function pfadNormalisieren(adresse: string): string {
  const [pfadTeil, suche = ""] = adresse.split("#")[0].split("?");
  const pfad = pfadTeil.split("/").map(teilNormalisieren).join("/").replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(suche);
  const teile: string[] = [];
  for (const [k, v] of [...params.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^[a-z][a-z0-9_]{0,23}$/i.test(k)) continue;
    const wert = !v ? "" : FREITEXT.has(k.toLowerCase()) ? "…" : STEUERWERT.test(v) ? v : /^\d+$/.test(v) ? "[n]" : DATUM.test(v) ? "[datum]" : UUID.test(v) ? "[id]" : "…";
    teile.push(wert ? `${k}=${wert}` : k);
  }
  return (teile.length ? `${pfad}?${teile.join("&")}` : pfad).slice(0, 200);
}

/** Enthält der Pfad eine Kennung? Dann ist ein Link dorthin ein Datensatz, und sein Text bleibt weg. */
export function zeigtAufDatensatz(pfad: string): boolean {
  return /\[(id|n|schluessel)\]/.test(pfad);
}

/**
 * Sichtbarer Text eines Knopfes oder einer Meldung, ohne Inhalte: Zahlen (Telefon, Beträge, Kennzeichen-Ziffern)
 * werden zu „#“, Mailadressen zu „[mail]“, auf eine Zeile und `max` Zeichen gekürzt.
 */
export function textBereinigen(text: string | null | undefined, max = 40): string {
  if (!text) return "";
  const t = text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[mail]")
    .replace(/\d[\d.,:/ -]*\d|\d/g, "#")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Name eines Formularfelds: Kennungen darin werden zu „[id]“ (`zugriff_<uuid>` je Person heißt `zugriff_[id]`), damit
 * gleiche Felder zusammen zählen und keine Kennung in der Datei steht.
 */
export function feldnameBereinigen(name: string): string {
  return textBereinigen(name.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]"), 60);
}

/** Breite des Fensters in groben Stufen (Handy, Tablet, Rechner), keine genauen Gerätedaten. */
export function breiteStufe(px: number): "handy" | "tablet" | "rechner" {
  return px < 640 ? "handy" : px < 1024 ? "tablet" : "rechner";
}

const KENNUNG = /^[A-Za-z0-9-]{4,40}$/;

function zahlOderNull(x: unknown, max: number): number | null {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), max) : null;
}

/** Zusatzangaben: nur flache, kurze Werte; Texte werden bereinigt. */
function datenBereinigen(roh: unknown): NutzungZeile["daten"] {
  const aus: NutzungZeile["daten"] = {};
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return aus;
  for (const [k, v] of Object.entries(roh).slice(0, 12)) {
    if (!/^[a-z][a-z0-9_]{0,23}$/i.test(k)) continue;
    if (typeof v === "boolean" || v === null) aus[k] = v;
    else if (typeof v === "number" && Number.isFinite(v)) aus[k] = Math.round(v * 100) / 100;
    else if (typeof v === "string") aus[k] = k === "von" ? pfadNormalisieren(v) : textBereinigen(v, 120);
  }
  return aus;
}

/**
 * Prüft, was der Browser geschickt hat, und macht daraus Zeilen. Unbrauchbares fällt still heraus (die Erfassung
 * darf nie etwas umwerfen). Die Zeitstempel kommen von der Uhr des Geräts, Server Actions von der des Servers:
 * `gesendet` (Gerätezeit beim Absenden) verschiebt sie auf Serverzeit, sonst steht ein Klick nach der Aktion, die
 * er ausgelöst hat. Was dann noch weit neben der Serverzeit liegt, nimmt die Serverzeit.
 */
export function ereignisseAnnehmen(
  roh: unknown,
  wer: { person: string; rolle: string | null },
  jetzt = Date.now(),
  gesendet?: unknown,
): NutzungZeile[] {
  const liste = Array.isArray(roh) ? roh.slice(0, 200) : [];
  const versatz = typeof gesendet === "number" && Number.isFinite(gesendet) && Math.abs(jetzt - gesendet) < 86_400_000 ? jetzt - gesendet : 0;
  const zeilen: NutzungZeile[] = [];
  for (const e of liste) {
    if (!e || typeof e !== "object") continue;
    const x = e as Partial<NutzungRoh>;
    if (!x.art || !(NUTZUNG_ARTEN as readonly string[]).includes(x.art) || x.art === "aktion") continue;
    if (typeof x.sitzung !== "string" || !KENNUNG.test(x.sitzung) || typeof x.pfad !== "string") continue;
    const am = typeof x.am === "number" && Math.abs(x.am + versatz - jetzt) < 86_400_000 ? Math.min(x.am + versatz, jetzt) : jetzt;
    const pfad = pfadNormalisieren(x.pfad);
    // Nur Seiten der Verwaltung und der Apps; der Bereich folgt aus dem Pfad, nicht aus einer Angabe des Browsers.
    const bereich = bereichVon(pfad);
    if (!bereich) continue;
    const ziel = typeof x.ziel === "string" ? zielBereinigen(x.art, x.ziel) : null;
    zeilen.push({
      am: new Date(am).toISOString(),
      sitzung: x.sitzung,
      aufruf: typeof x.aufruf === "string" && KENNUNG.test(x.aufruf) ? x.aufruf : null,
      person: wer.person,
      rolle: wer.rolle,
      bereich,
      art: x.art,
      pfad,
      ziel: ziel || null,
      dauer_ms: zahlOderNull(x.dauer_ms, 86_400_000),
      daten: datenBereinigen(x.daten),
    });
  }
  return zeilen;
}

/**
 * Ziel eines Klicks: „knopf: Speichern“, „link: /admin/kunden/[id]“, bei Eingaben der Feldname. Ein Link auf
 * einen Datensatz behält nur seine Adresse, denn sein Text ist fast immer der Datensatz selbst (Kundenname).
 */
function zielBereinigen(art: NutzungArt, ziel: string): string {
  if (art === "eingabe") return feldnameBereinigen(ziel);
  if (art === "fehler") return textBereinigen(ziel, 160);
  const [vorne, ...rest] = ziel.split(" → ");
  const href = rest.join(" → ");
  if (href) {
    const p = pfadNormalisieren(href);
    const text = zeigtAufDatensatz(p) ? (vorne.split(":")[0] ?? "link") : textBereinigen(vorne, 60);
    return `${text} → ${p}`;
  }
  return textBereinigen(vorne, 80);
}

/** Zu welchem Teil gehört ein Pfad? `/application` gehört nicht zu `/app`. */
export function bereichVon(pfad: string): NutzungBereich | null {
  for (const b of NUTZUNG_BEREICHE) if (pfad === `/${b}` || pfad.startsWith(`/${b}/`) || pfad.startsWith(`/${b}?`)) return b;
  return null;
}
