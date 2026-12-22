import { type AuftragFelder, auftragStand, ueberKostengrenze } from "./auftrag-regeln";

/**
 * Was an einem Termin als Nächstes zu tun ist. Die Terminseite der Werkstatt-App stellt genau das nach oben und
 * klappt den Rest zu. Ohne Datenbank, getestet.
 */
export type SchrittArt = "anfrage" | "einplanen" | "auftrag" | "zusatz" | "abholung" | "rechnung" | "rechnung_stellen" | "abschliessen" | "zahlung";

export type Schritt = {
  /** Bereich, der oben offen steht; null: gerade ist nichts zu tun, der Text sagt, worauf gewartet wird */
  art: SchrittArt | null;
  titel: string;
  text: string;
};

export type SchrittTermin = AuftragFelder & {
  status: "ungeplant" | "angefragt" | "bestaetigt" | "abgelehnt" | "storniert" | "erledigt" | "nicht_erschienen";
  auftrag_status: "offen" | "in_arbeit" | "fertig";
  abholung_am?: string | null;
};

export function naechsterSchritt(
  t: SchrittTermin,
  lage: {
    /** Tag des Termins und heute („JJJJ-MM-TT“, Berlin); null ohne Zeit */
    tag: string | null;
    heute: string;
    /** Rechnung zum Termin, die gilt (nicht storniert) */
    rechnung: "entwurf" | "gestellt" | "bezahlt" | null;
    /** Zusatzarbeiten, die der Kunde noch nicht bekommen hat, und die bei ihm liegen */
    zusatzEntwurf: number;
    zusatzOffen: number;
    /** Darf Rechnungen sehen und schreiben */
    mitRechnungen: boolean;
  },
): Schritt | null {
  const rechnung = (): Schritt | null => {
    if (!lage.mitRechnungen) return null;
    if (!lage.rechnung) return { art: "rechnung", titel: "Rechnung erstellen", text: "Der Entwurf übernimmt Auftrag, Kunde und Fahrzeug." };
    if (lage.rechnung === "entwurf") return { art: "rechnung_stellen", titel: "Rechnung stellen", text: "Der Entwurf liegt bereit. Kurz prüfen, dann stellen und schicken." };
    return null;
  };
  switch (t.status) {
    case "angefragt":
      return { art: "anfrage", titel: "Anfrage beantworten", text: "" };
    case "ungeplant":
      if (auftragStand(t) === "beim_kunden") return { art: null, titel: "Wartet auf den Kunden", text: "Der Auftrag liegt zur Freigabe beim Kunden." };
      return { art: "einplanen", titel: "Einplanen", text: "" };
    case "erledigt":
      return rechnung() ?? (lage.mitRechnungen && lage.rechnung === "gestellt" ? { art: "zahlung", titel: "Zahlung offen", text: "Ist das Geld da, die Rechnung als bezahlt eintragen." } : null);
    case "bestaetigt":
      break;
    default:
      return null;
  }

  if (ueberKostengrenze(t)) return { art: "auftrag", titel: "Mehrkosten klären", text: "Der Auftrag liegt über dem, was der Kunde freigegeben hat." };
  if (lage.zusatzEntwurf) return { art: "zusatz", titel: "Zusatzarbeiten schicken", text: "Der Kunde weiß noch nichts davon." };
  if (t.auftrag_status === "fertig") {
    if (!t.abholung_am) return { art: "abholung", titel: "Abholzeit senden", text: "" };
    return rechnung() ?? { art: "abschliessen", titel: "Abschließen", text: "Alles ist fertig. Ist das Auto abgeholt, den Termin abschließen." };
  }
  if (lage.zusatzOffen) return { art: null, titel: "Wartet auf den Kunden", text: "Zusatzarbeiten liegen zur Freigabe beim Kunden." };
  if (t.auftrag_status === "in_arbeit") return { art: null, titel: "In Arbeit", text: "Die Werkstatt meldet, wenn das Auto fertig ist." };
  const stand = auftragStand(t);
  if (stand === "beim_kunden") return { art: null, titel: "Wartet auf den Kunden", text: "Der Werkstattauftrag liegt zur Freigabe beim Kunden." };
  if (stand === "offen") return { art: "auftrag", titel: "Auftrag erteilen lassen", text: "" };
  const vorbei = lage.tag !== null && lage.tag < lage.heute;
  // Nicht jeder Termin läuft über einen Auftrag: Ist der Tag vorbei, fehlt nur noch der Abschluss.
  if (vorbei) return { art: "abschliessen", titel: "Abschließen", text: "Der Termin ist vorbei und noch nicht abgeschlossen." };
  if (lage.tag === lage.heute && stand === "kein") return { art: "auftrag", titel: "Auto annehmen", text: "" };
  if (lage.tag === lage.heute) return { art: null, titel: "Heute in der Werkstatt", text: "Der Auftrag ist erteilt, die Arbeit hat noch nicht begonnen." };
  return { art: null, titel: "Termin steht", text: "Bis zum Termin ist nichts zu tun." };
}
