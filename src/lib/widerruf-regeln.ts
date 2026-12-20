/**
 * Regeln zur Widerrufsfunktion (§ 356a BGB) ohne Datenbank, getestet in widerruf-regeln.test.ts. Was mit einem
 * Widerruf geschieht, steht in src/lib/widerruf.ts.
 */

/** Vorausgefüllte Felder der Seite `/vertrag-widerrufen` (hier, damit das Formular im Browser den Typ kennt). */
export type WiderrufVorlage = { name: string; vertrag: string; email: string; termin: string; kv: string };

type TerminFuerWiderruf = {
  status: "ungeplant" | "angefragt" | "bestaetigt" | "abgelehnt" | "storniert" | "erledigt" | "nicht_erschienen";
  beginn: string | null;
  auftrag_status?: "offen" | "in_arbeit" | "fertig" | null;
};

/**
 * Darf der Widerruf den Termin von selbst absagen? Nur solange nichts angefangen hat: Termin noch offen, Abgabe in
 * der Zukunft, am Auftrag wird nicht gearbeitet. Sonst kann Wertersatz für schon Erledigtes fällig sein
 * (§ 357a Abs. 2 BGB), und das klärt das Büro von Hand.
 */
export function widerrufSagtAb(t: TerminFuerWiderruf, jetzt: Date): boolean {
  if (!["ungeplant", "angefragt", "bestaetigt"].includes(t.status)) return false;
  if (t.auftrag_status === "in_arbeit" || t.auftrag_status === "fertig") return false;
  return !t.beginn || new Date(t.beginn).getTime() > jetzt.getTime();
}

/**
 * Darf der Widerruf das Gezahlte von selbst erstatten? Wenn der Termin abgesagt wird oder schon vorbei ist, ohne
 * dass gearbeitet wurde (abgesagt, abgelehnt, nicht erschienen). Ob die Widerrufsfrist noch läuft, prüft die Zahlung.
 */
export function widerrufErstattet(t: TerminFuerWiderruf, jetzt: Date): boolean {
  return widerrufSagtAb(t, jetzt) || ["storniert", "abgelehnt", "nicht_erschienen"].includes(t.status);
}

/** Bezeichnung des Vertrags, wie der Kunde sie im Formular vorfindet und in der Bestätigung liest. */
export function vertragBezeichnung(t: {
  leistung_name: string;
  auftrag_nummer?: string | null;
  abgabe?: string | null;
  kennzeichen?: string | null;
}): string {
  const art = t.auftrag_nummer ? `Werkstattauftrag ${t.auftrag_nummer}` : "Termin";
  return [`${art}: ${t.leistung_name}`, t.abgabe ? `Abgabe ${t.abgabe}` : "", t.kennzeichen ?? ""].filter(Boolean).join(", ");
}
