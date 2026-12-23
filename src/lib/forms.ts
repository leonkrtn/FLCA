import { zahlAusText } from "./format";

/** Ergebnis einer Server Action für Formulare mit useActionState. */
export type Ergebnis = {
  status: "leer" | "ok" | "fehler";
  meldung?: string;
  /** Hat geklappt, aber die Meldung soll auffallen (gelb statt grün), z. B. „Angefangen, Auftrag nicht erteilt“ */
  warnung?: boolean;
  fehler?: Record<string, string>;
  /** Eingaben, damit das Formular nach einem Fehler nichts verliert */
  werte?: Record<string, string>;
  /** Wechselt bei jedem Absenden, damit Formulare neu aufbauen können */
  versuch?: number;
  /** Der Server hat nicht geantwortet (siehe `abgesichert`); ob gespeichert wurde, ist offen */
  ohneAntwort?: boolean;
  daten?: Record<string, unknown>;
};

export const LEER: Ergebnis = { status: "leer" };

/**
 * Text kürzen, ohne ein Emoji in der Mitte zu teilen: Ein halbes Zeichen lehnt die Datenbank ab, und das ganze
 * Formular scheitert (Fehlerbuch).
 */
export const kuerzen = (wert: string, max: number) => wert.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");

/** Eingegebener oder eingefügter Text: ohne Steuerzeichen (Nullzeichen aus PDFs nimmt die Datenbank nicht an), gekürzt. */
export const sauber = (wert: string, max: number) => kuerzen(wert.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n\t]/gu, "").trim(), max);

export function text(formData: FormData, name: string, max = 500): string {
  const wert = formData.get(name);
  return typeof wert === "string" ? sauber(wert, max) : "";
}

export function zahl(formData: FormData, name: string): number | null {
  return zahlAusText(text(formData, name, 40));
}

/** „40,00“ oder „40“ → 4000 Cent; leer → null. */
export function centAus(formData: FormData, name: string): number | null {
  const n = zahl(formData, name);
  return n === null ? null : Math.round(n * 100);
}

export function ja(formData: FormData, name: string): boolean {
  const wert = formData.get(name);
  return wert === "on" || wert === "true" || wert === "1";
}

/** Feld, das nach einem Absenden ohne Antwort mitgeht: Vielleicht kam der erste Versuch doch an (`abgesichert`). */
export const WIEDERHOLUNG = "wiederholung";

export function istEmail(wert: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(wert);
}

export function istTelefon(wert: string): boolean {
  return /^[0-9 +()/.-]{6,}$/.test(wert) && (wert.match(/\d/g)?.length ?? 0) >= 5;
}

/** Werte eines Formulars zurückgeben (für die Fehleranzeige). */
export function werteAus(formData: FormData): Record<string, string> {
  const werte: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) werte[k] = v;
  return werte;
}

/** Unsichtbares Feld gegen Spam (Name bewusst nichtssagend, damit Passwort-Manager es nicht füllen). */
export const FALLE = "feld_x7";

export function istSpam(formData: FormData): boolean {
  const sekunden = Number(formData.get("t"));
  return Boolean(formData.get(FALLE)) || (Number.isFinite(sekunden) && sekunden > 0 && sekunden < 2);
}
