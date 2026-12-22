import { TERMIN_TON } from "../status";

/**
 * Dashboard der Verwaltung: Was heute zu tun ist, als Liste mit Zahl und Ziel. Ohne Datenbank, getestet; geladen wird
 * in `daten.ts`.
 */

export type Aufgabe = { schluessel: string; anzahl: number; text: string; href: string; dringend: boolean };

export type AufgabenStand = {
  fehler: number;
  ueberbucht: number;
  defekte: number;
  anfragen: number;
  /** Tage seit der ältesten offenen Anfrage */
  anfrageTage: number;
  meldungen: number;
  meldungenDringend: number;
  zusatzEntwurf: number;
  zusatzOffen: number;
  ueberfaellig: number;
  kvs: number;
  ohneTermin: number;
  /** Abholbereit, ohne dass der Kunde eine Abholzeit hat */
  ohneAbholzeit: number;
};

/** Offene Anfragen drängen ab diesem Alter: Der Kunde wartet sonst über das Wochenende auf eine Antwort. */
export const ANFRAGE_DRINGEND_TAGE = 2;

const satz = (n: number, eins: string, viele: string) => (n === 1 ? eins : viele);

/** Nur was offen ist; Dringendes zuerst, sonst in der Reihenfolge, in der man es abarbeitet. */
export function aufgaben(s: AufgabenStand): Aufgabe[] {
  const alle: Aufgabe[] = [
    { schluessel: "fehler", anzahl: s.fehler, text: satz(s.fehler, "Fehler im System", "Fehler im System"), href: "/admin/einstellungen?bereich=fehler", dringend: true },
    { schluessel: "ueberbucht", anzahl: s.ueberbucht, text: satz(s.ueberbucht, "Termin wegen eines Geräteausfalls überbucht", "Termine wegen eines Geräteausfalls überbucht"), href: "/admin/geraete?ansicht=faellig", dringend: true },
    { schluessel: "defekte", anzahl: s.defekte, text: satz(s.defekte, "Gerät defekt oder beschädigt", "Geräte defekt oder beschädigt"), href: "/admin/geraete?ansicht=faellig", dringend: true },
    { schluessel: "ueberfaellig", anzahl: s.ueberfaellig, text: satz(s.ueberfaellig, "Rechnung überfällig", "Rechnungen überfällig"), href: "/admin/rechnungen?status=gestellt", dringend: true },
    { schluessel: "anfragen", anzahl: s.anfragen, text: satz(s.anfragen, "Terminanfrage beantworten", "Terminanfragen beantworten"), href: "/admin/termine?ansicht=anfragen", dringend: s.anfrageTage >= ANFRAGE_DRINGEND_TAGE },
    { schluessel: "meldungen", anzahl: s.meldungen, text: satz(s.meldungen, "Befund oder Teil aus der Werkstatt", "Befunde und Teile aus der Werkstatt"), href: "/admin/auftraege?ansicht=meldungen", dringend: s.meldungenDringend > 0 },
    { schluessel: "zusatzEntwurf", anzahl: s.zusatzEntwurf, text: satz(s.zusatzEntwurf, "Zusatzarbeit noch nicht an den Kunden geschickt", "Zusatzarbeiten noch nicht an Kunden geschickt"), href: "#zusatz", dringend: false },
    { schluessel: "zusatzOffen", anzahl: s.zusatzOffen, text: satz(s.zusatzOffen, "Zusatzarbeit wartet auf den Kunden", "Zusatzarbeiten warten auf Kunden"), href: "#zusatz", dringend: false },
    { schluessel: "ohneAbholzeit", anzahl: s.ohneAbholzeit, text: satz(s.ohneAbholzeit, "fertiges Auto ohne Abholzeit für den Kunden", "fertige Autos ohne Abholzeit für den Kunden"), href: "#abholbereit", dringend: false },
    { schluessel: "ohneTermin", anzahl: s.ohneTermin, text: satz(s.ohneTermin, "Werkstattauftrag wartet auf einen Termin", "Werkstattaufträge warten auf einen Termin"), href: "/admin/auftraege?ansicht=ohne", dringend: false },
    { schluessel: "kvs", anzahl: s.kvs, text: satz(s.kvs, "Kostenvoranschlag ohne Antwort", "Kostenvoranschläge ohne Antwort"), href: "#kostenvoranschlaege", dringend: false },
  ];
  const offen = alle.filter((a) => a.anzahl > 0);
  return [...offen.filter((a) => a.dringend), ...offen.filter((a) => !a.dringend)];
}

/** Stand eines heutigen Termins, wie ihn das Büro sehen will: beim bestätigten zählt, wie weit die Werkstatt ist. */
export function standHeute(t: { status: keyof typeof TERMIN_TON; auftrag_status: "offen" | "in_arbeit" | "fertig" }): { text: string; ton: "warnung" | "dunkel" | "hell" | "ok" | "neutral" } {
  if (t.status === "bestaetigt") {
    if (t.auftrag_status === "in_arbeit") return { text: "In Arbeit", ton: "warnung" };
    if (t.auftrag_status === "fertig") return { text: "Abholbereit", ton: "ok" };
    return { text: "Geplant", ton: "neutral" };
  }
  return { text: t.status === "erledigt" ? "Erledigt" : "Anfrage", ton: t.status === "erledigt" ? "hell" : "warnung" };
}
