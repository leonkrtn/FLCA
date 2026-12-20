import { berlinDatum } from "../zeit";

/** Regeln des Kundenkontos ohne Datenbank (getestet in regeln.test.ts). */

type T = { status: string; beginn: string | null };

const OFFEN = ["angefragt", "bestaetigt", "ungeplant"];

/**
 * Kommend ist, was noch bevorsteht: ohne Termin (folgt noch) oder ab heute. Ein bestätigter Termin von gestern,
 * den die Werkstatt noch nicht auf „erledigt“ gesetzt hat, stand früher weiter unter „Kommend“ und ließ sich
 * sogar verschieben.
 */
export function kommt(t: T, jetzt: Date): boolean {
  if (!OFFEN.includes(t.status)) return false;
  return !t.beginn || berlinDatum(new Date(t.beginn)) >= berlinDatum(jetzt);
}

/** Online verschieben oder absagen geht bis zur Frist vor der Abgabe, danach nur am Telefon. */
export function aenderbar(t: T, jetzt: Date, fristStd: number): boolean {
  return t.beginn !== null && ["angefragt", "bestaetigt"].includes(t.status) && new Date(t.beginn).getTime() - jetzt.getTime() >= fristStd * 3600000;
}

const STAND: Record<string, string> = {
  ungeplant: "Termin folgt",
  angefragt: "Angefragt",
  bestaetigt: "Bestätigt",
  abgelehnt: "Nicht möglich",
  storniert: "Abgesagt",
  erledigt: "Erledigt",
  nicht_erschienen: "Nicht erschienen",
};

/** Stand für den Kunden. Vorbei und noch offen heißt: Das Auto ist da (bestätigt) bzw. es kam nie eine Zusage. */
export function terminStand(t: T, jetzt: Date): string {
  if (OFFEN.includes(t.status) && !kommt(t, jetzt)) return t.status === "angefragt" ? "Nicht bestätigt" : "In Arbeit";
  return STAND[t.status] ?? t.status;
}

/** „1 Besuch“, „5 Besuchen“ (Dativ) */
export function besucheText(n: number, dativ = false): string {
  return n === 1 ? "1 Besuch" : `${n} ${dativ ? "Besuchen" : "Besuche"}`;
}
