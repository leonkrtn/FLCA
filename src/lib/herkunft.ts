/**
 * Listen der Werkstatt-App, zu denen „← zurück“ auf einer Detailseite führen darf. Ohne Datenbank, läuft im Browser.
 * Die Detailseiten selbst stehen bewusst nicht hier: Vom Termin geht es über Rechnung oder Auftrag und wieder
 * zurück, und danach soll „zurück“ immer noch zur Liste führen, aus der man kam.
 */
const LISTEN = ["/app", "/app/anfragen", "/app/ohne-termin", "/app/offen", "/app/suche", "/app/team", "/app/rechnungen", "/app/kostenvoranschlaege"];

/** Prüft eine gemerkte Adresse: nur bekannte Listen, sonst null (der Speicher im Browser ist frei änderbar). */
export function listeLesen(wert: unknown): string | null {
  if (typeof wert !== "string" || wert.length > 200) return null;
  const [pfad, suche = ""] = wert.split("?");
  if (!LISTEN.includes(pfad)) return null;
  // Nur „Heute“ hat eine Stelle, die zählt: den angesehenen Tag
  return pfad === "/app" && /^tag=\d{4}-\d{2}-\d{2}$/.test(suche) ? `${pfad}?${suche}` : pfad;
}

/** Wohin „zurück“ führt: zur gemerkten Liste, ohne sie zum Standard der Seite. */
export const zurueckZiel = (gemerkt: string | null, standard: string): string => listeLesen(gemerkt) ?? standard;
