import { type AuftragFelder, FREIGABE_WEGE } from "../auftrag-regeln";
import { datumZeit } from "../format";
import { alsNetto, berechne, type Position, rabattText } from "../rechnung/berechnung";

/**
 * Zusatzarbeiten: Mängel, die während der Arbeit auffallen und die der Kunde einzeln freigibt. Regeln ohne
 * Datenbank (getestet); laden und schreiben in `daten.ts`.
 */

/** entwurf = nur intern · offen = beim Kunden · zurueckgezogen = vom Büro zurückgenommen, bevor er geantwortet hat */
export type ZusatzStatus = "entwurf" | "offen" | "genehmigt" | "abgelehnt" | "zurueckgezogen";

export type Zusatzarbeit = {
  id: string;
  termin_id: string;
  meldung_id: string | null;
  titel: string;
  beschreibung: string;
  positionen: Position[];
  summe_brutto_cent: number;
  status: ZusatzStatus;
  gesendet_am: string | null;
  gesendet_an: string;
  entschieden_am: string | null;
  entschieden_name: string;
  entschieden_wie: string;
  entschieden_von: string | null;
  vorab_am: string | null;
  abgehakt_am: string | null;
  erstellt_am: string;
};

export const ZUSATZ_TEXT: Record<ZusatzStatus, string> = {
  entwurf: "Entwurf",
  offen: "beim Kunden",
  genehmigt: "genehmigt",
  abgelehnt: "zurückgestellt",
  zurueckgezogen: "zurückgezogen",
};
export const ZUSATZ_TON: Record<ZusatzStatus, "warnung" | "hell" | "ok"> = {
  entwurf: "hell",
  offen: "warnung",
  genehmigt: "ok",
  abgelehnt: "hell",
  zurueckgezogen: "hell",
};

/** „Genehmigt am 22.12.2026, 10:14 online von Jan Müller“, für Büro und Kunde. */
export function entscheidungText(z: Pick<Zusatzarbeit, "status" | "entschieden_am" | "entschieden_wie" | "entschieden_name">): string {
  if (!z.entschieden_am) return "";
  return `${z.status === "genehmigt" ? "Genehmigt" : "Abgelehnt"} am ${datumZeit(z.entschieden_am)}${z.entschieden_wie ? ` ${z.entschieden_wie}` : ""}${z.entschieden_name ? ` von ${z.entschieden_name}` : ""}`;
}

/** Persönlich in der Werkstatt entschieden ist kein Fernabsatz; alles andere schon (Widerrufsbelehrung). */
export const istFernabsatz = (wie: string) => wie !== FREIGABE_WEGE[3];

/**
 * Warum sich gerade keine Zusatzarbeit freigeben lässt; leer, wenn es geht. Dieselben Bedingungen prüft die
 * Datenbank in `zusatz_entscheiden`, hier stehen sie für Hinweise, bevor jemand umsonst etwas schreibt.
 */
export function zusatzHindernis(t: AuftragFelder & { status: string; auftrag_status: string }, rechnungDa: boolean): string {
  if (!["bestaetigt", "ungeplant"].includes(t.status)) return "Der Termin ist abgeschlossen. Für weitere Arbeiten bitte einen Kostenvoranschlag schreiben.";
  if (!t.auftrag_nummer) return "Dafür braucht es zuerst einen erteilten Werkstattauftrag.";
  if (!t.auftrag_erteilt_am) return "Der Kunde hat den Auftrag noch nicht erteilt. Bis dahin kommen weitere Arbeiten direkt in den Auftrag.";
  if (rechnungDa) return "Zu diesem Termin gibt es schon eine Rechnung. Weitere Arbeiten bitte dort ergänzen und die Zustimmung des Kunden einholen.";
  if (t.auftrag_status === "fertig") return "Die Werkstatt hat den Auftrag schon fertig gemeldet.";
  return "";
}

/**
 * Prozentrabatte in feste Beträge umrechnen. Ein Prozentrabatt gilt sonst für alle Positionen des Belegs, also auch
 * für die danach angehängten: Der Kunde hätte dann einen Preis genehmigt und einen anderen auf der Rechnung.
 */
function rabattFest(positionen: Position[]): Position[] {
  const netto = positionen.map(alsNetto);
  const s = berechne(netto);
  return netto
    .map((p, i) => (p.rabatt?.prozent ? { ...p, text: rabattText(p), rabatt: { betrag_cent: -s.zeilenNetto[i] } } : p))
    .filter((p) => !p.rabatt || p.rabatt.betrag_cent);
}

/** Auftrag plus genehmigte Zusatzarbeiten: Die neuen Positionen kommen hinten dran, vorhandene behalten ihren Preis. */
export function mitZusatz(auftrag: Position[], neu: Position[][]): { positionen: Position[]; summe: number } {
  const positionen = [...rabattFest(auftrag), ...neu.flatMap(rabattFest)];
  return { positionen, summe: berechne(positionen).brutto };
}

/**
 * Steht die Arbeit noch aus? Abgelehntes und Unbeantwortetes an einem abgeschlossenen Termin bleibt in der
 * Fahrzeugakte, bis es jemand abhakt (beim nächsten Besuch gemacht oder erledigt).
 */
export function istZurueckgestellt(z: Pick<Zusatzarbeit, "status" | "abgehakt_am">, terminStatus: string): boolean {
  if (z.abgehakt_am) return false;
  if (z.status === "abgelehnt") return true;
  return (z.status === "offen" || z.status === "entwurf") && !["bestaetigt", "ungeplant"].includes(terminStatus);
}

/** Titel aus einer Meldung der Werkstatt: der erste Satz, höchstens 80 Zeichen; der Rest wird zur Beschreibung. */
export function ausMeldung(text: string): { titel: string; beschreibung: string } {
  const t = text.trim();
  const satz = /^(.{3,80}?)(?:[.!?](?:\s|$)|\n|$)/.exec(t)?.[1];
  if (satz) return { titel: satz.trim(), beschreibung: satz.trim().length >= t.replace(/[.!?]$/, "").length ? "" : t };
  return { titel: `${t.slice(0, 80).replace(/\s+\S*$/, "")} …`, beschreibung: t };
}
