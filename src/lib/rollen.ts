export type Rolle = "inhaber" | "buero" | "mitarbeiter";

/** Bereiche des Systems. Die Rolle entscheidet, wer was darf. */
export type Bereich =
  | "termine"
  | "notizen"
  | "kunden"
  | "rechnungen"
  | "einlagerung"
  | "team"
  | "personal"
  | "karriere"
  | "website"
  | "angebote"
  | "schulung"
  | "einstellungen"
  | "benutzer"
  | "werkstatt"
  | "firmenmail"
  | "geraete";

export const ROLLEN: { wert: Rolle; name: string; beschreibung: string }[] = [
  { wert: "inhaber", name: "Inhaber", beschreibung: "Alles, inklusive Einstellungen, Benutzer und Rechnungsnummern" },
  { wert: "buero", name: "Büro", beschreibung: "Termine, Notizen, Kunden, Rechnungen, Angebote, Einlagerung, Bewerbungen, Mitarbeiterplanung, Schulung, Firmenpostfach, Geräte und Partner" },
  { wert: "mitarbeiter", name: "Mitarbeiter", beschreibung: "Eigene Arbeitszeiten, Aufträge, Urlaub, Zeiterfassung und eigenes Postfach" },
];

const RECHTE: Record<Bereich, Rolle[]> = {
  termine: ["inhaber", "buero"],
  // Notizen anlegen und bearbeiten; Mitarbeiter sehen nur Erinnerungen, die ihnen zugewiesen sind (Team-App)
  notizen: ["inhaber", "buero"],
  kunden: ["inhaber", "buero"],
  rechnungen: ["inhaber", "buero"],
  einlagerung: ["inhaber", "buero"],
  // Mitarbeiterplanung: Wochenplan, Fähigkeiten, Urlaub. Das Büro plant mit.
  team: ["inhaber", "buero"],
  // Personalsachen aller Personen: Rolle, Konto, Urlaubsanspruch, Zeiterfassung an/aus und Korrekturen.
  // Bei Mitarbeitern darf das Büro dasselbe außer der Rolle (`darfPersonalVon`).
  personal: ["inhaber"],
  karriere: ["inhaber", "buero"],
  website: ["inhaber"],
  // Angebote wirken auf Website und Belege zugleich; eigenes Recht, damit es getrennt vergeben werden kann
  angebote: ["inhaber", "buero"],
  // Lektionen der Schulung anlegen und ändern; lesen in der Team-App dürfen alle (Recht „werkstatt“)
  schulung: ["inhaber", "buero"],
  einstellungen: ["inhaber"],
  benutzer: ["inhaber"],
  // Team-App: alle mit Konto
  werkstatt: ["inhaber", "buero", "mitarbeiter"],
  // Firmenpostfach (info@, termine@ …). Das eigene Postfach hat jede Person mit Konto (Recht „werkstatt“).
  firmenmail: ["inhaber", "buero"],
  // Geräteverwaltung und Partner: Inhaber und Büro gleich, auch EK und Abschreibung. Mitarbeiter sehen Geräte in der
  // Team-App (Recht „werkstatt“), ohne Preise, Kosten und Verträge.
  geraete: ["inhaber", "buero"],
};

export function darf(rolle: Rolle | null | undefined, bereich: Bereich): boolean {
  return Boolean(rolle && RECHTE[bereich].includes(rolle));
}

/**
 * Personalsachen einer bestimmten Person (Stammdaten, Urlaubsanspruch, Zugang, Zeiterfassung): Der Inhaber bei
 * allen, das Büro bei Mitarbeitern (und noch nicht Freigeschalteten) genauso, nur nie bei sich selbst und nie bei
 * Inhaber oder Büro. Die Rolle selbst ändert weiter nur der Inhaber (`profilSpeichern`).
 */
export function darfPersonalVon(rolle: Rolle | null | undefined, ziel: { rolle: Rolle | null; eigen: boolean }): boolean {
  if (darf(rolle, "personal")) return true;
  return darf(rolle, "team") && !ziel.eigen && (!ziel.rolle || ziel.rolle === "mitarbeiter");
}

export function rollenName(rolle: Rolle | null | undefined): string {
  return ROLLEN.find((r) => r.wert === rolle)?.name ?? "Nicht freigeschaltet";
}

/** Startseite nach dem Login je Rolle. */
export function startseite(rolle: Rolle | null | undefined): string {
  return rolle === "mitarbeiter" ? "/team" : "/admin";
}
