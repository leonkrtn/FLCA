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
  /** Offene Anträge auf Urlaub oder frei; nur in der Werkstatt-App und in der Morgen-Mitteilung gezählt */
  antraege?: number;
  /** Künftige Termine ohne Mitarbeiter; ebenso */
  ohneMitarbeiter?: number;
};

/** Wohin eine Aufgabe führt: in die Verwaltung oder auf die passende Seite der Werkstatt-App. */
export type AufgabenOrt = "admin" | "app";

const ZIELE: Record<string, Record<AufgabenOrt, string>> = {
  // Das Fehlerprotokoll gibt es nur in der Verwaltung
  fehler: { admin: "/admin/einstellungen?bereich=fehler", app: "/admin/einstellungen?bereich=fehler" },
  ueberbucht: { admin: "/admin/geraete?ansicht=faellig", app: "/app/geraete" },
  defekte: { admin: "/admin/geraete?ansicht=faellig", app: "/app/geraete" },
  ueberfaellig: { admin: "/admin/rechnungen?status=gestellt", app: "/app/rechnungen" },
  anfragen: { admin: "/admin/termine?ansicht=anfragen", app: "/app/anfragen" },
  antraege: { admin: "/admin/mitarbeiter?ansicht=urlaub", app: "/app/team" },
  ohneMitarbeiter: { admin: "/admin/kalender", app: "/app/team#ohne-mitarbeiter" },
  meldungen: { admin: "/admin/auftraege?ansicht=meldungen", app: "/app/offen" },
  zusatzEntwurf: { admin: "#zusatz", app: "/app/offen#zusatz" },
  zusatzOffen: { admin: "#zusatz", app: "/app/offen#zusatz" },
  ohneAbholzeit: { admin: "#abholbereit", app: "#abholbereit" },
  ohneTermin: { admin: "/admin/auftraege?ansicht=ohne", app: "/app/ohne-termin" },
  kvs: { admin: "#kostenvoranschlaege", app: "/app/kostenvoranschlaege" },
};

/** Offene Anfragen drängen ab diesem Alter: Der Kunde wartet sonst über das Wochenende auf eine Antwort. */
export const ANFRAGE_DRINGEND_TAGE = 2;

const satz = (n: number, eins: string, viele: string) => (n === 1 ? eins : viele);

/** Nur was offen ist; Dringendes zuerst, sonst in der Reihenfolge, in der man es abarbeitet. */
export function aufgaben(s: AufgabenStand, ort: AufgabenOrt = "admin"): Aufgabe[] {
  const alle: Omit<Aufgabe, "href">[] = [
    { schluessel: "fehler", anzahl: s.fehler, text: satz(s.fehler, "Fehler im System", "Fehler im System"), dringend: true },
    { schluessel: "ueberbucht", anzahl: s.ueberbucht, text: satz(s.ueberbucht, "Termin wegen eines Geräteausfalls überbucht", "Termine wegen eines Geräteausfalls überbucht"), dringend: true },
    { schluessel: "defekte", anzahl: s.defekte, text: satz(s.defekte, "Gerät defekt oder beschädigt", "Geräte defekt oder beschädigt"), dringend: true },
    { schluessel: "ueberfaellig", anzahl: s.ueberfaellig, text: satz(s.ueberfaellig, "Rechnung überfällig", "Rechnungen überfällig"), dringend: true },
    { schluessel: "anfragen", anzahl: s.anfragen, text: satz(s.anfragen, "Terminanfrage beantworten", "Terminanfragen beantworten"), dringend: s.anfrageTage >= ANFRAGE_DRINGEND_TAGE },
    { schluessel: "antraege", anzahl: s.antraege ?? 0, text: satz(s.antraege ?? 0, "Antrag auf Urlaub oder frei", "Anträge auf Urlaub oder frei"), dringend: false },
    { schluessel: "ohneMitarbeiter", anzahl: s.ohneMitarbeiter ?? 0, text: satz(s.ohneMitarbeiter ?? 0, "Termin ohne Mitarbeiter", "Termine ohne Mitarbeiter"), dringend: false },
    { schluessel: "meldungen", anzahl: s.meldungen, text: satz(s.meldungen, "Befund oder Teil aus der Werkstatt", "Befunde und Teile aus der Werkstatt"), dringend: s.meldungenDringend > 0 },
    { schluessel: "zusatzEntwurf", anzahl: s.zusatzEntwurf, text: satz(s.zusatzEntwurf, "Zusatzarbeit noch nicht an den Kunden geschickt", "Zusatzarbeiten noch nicht an Kunden geschickt"), dringend: false },
    { schluessel: "zusatzOffen", anzahl: s.zusatzOffen, text: satz(s.zusatzOffen, "Zusatzarbeit wartet auf den Kunden", "Zusatzarbeiten warten auf Kunden"), dringend: false },
    { schluessel: "ohneAbholzeit", anzahl: s.ohneAbholzeit, text: satz(s.ohneAbholzeit, "fertiges Auto ohne Abholzeit für den Kunden", "fertige Autos ohne Abholzeit für den Kunden"), dringend: false },
    { schluessel: "ohneTermin", anzahl: s.ohneTermin, text: satz(s.ohneTermin, "Werkstattauftrag wartet auf einen Termin", "Werkstattaufträge warten auf einen Termin"), dringend: false },
    { schluessel: "kvs", anzahl: s.kvs, text: satz(s.kvs, "Kostenvoranschlag ohne Antwort", "Kostenvoranschläge ohne Antwort"), dringend: false },
  ];
  const offen = alle.filter((a) => a.anzahl > 0).map((a) => ({ ...a, href: ZIELE[a.schluessel][ort] }));
  return [...offen.filter((a) => a.dringend), ...offen.filter((a) => !a.dringend)];
}

/**
 * Die Zusammenfassung am Morgen (Push an den Inhaber): der Tag in einem Satz, darunter was drängt. Beträge stehen
 * nicht darin, die Mitteilung ist auch auf dem gesperrten Handy zu lesen. `null`: Es gibt nichts zu sagen.
 */
export function morgenText(s: AufgabenStand, tag: { termine: number; fehlen: string[] }): { titel: string; text: string } | null {
  const offen = aufgaben(s, "app");
  if (!tag.termine && !offen.length) return null;
  const teile = [
    ...(tag.fehlen.length ? [`${tag.fehlen.join(", ")} ${tag.fehlen.length === 1 ? "fehlt" : "fehlen"}`] : []),
    // Dringendes steht vorn; mehr als drei Punkte schneidet das iPhone ohnehin ab
    ...offen.slice(0, 3).map((a) => `${a.anzahl} ${a.text}`),
    ...(offen.length > 3 ? [`${offen.length - 3} weitere Punkte`] : []),
  ];
  return { titel: `Heute ${tag.termine === 0 ? "keine Termine" : satz(tag.termine, "1 Termin", `${tag.termine} Termine`)}`, text: teile.join(" · ") || "Sonst ist nichts offen." };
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
