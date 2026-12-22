/**
 * Listen der Werkstatt-App, zu denen „← zurück“ auf einer Detailseite führen darf. Ohne Datenbank, läuft im Browser.
 * Die Detailseiten selbst stehen bewusst nicht hier: Vom Termin geht es über Rechnung oder Auftrag und wieder
 * zurück, und danach soll „zurück“ immer noch zur Liste führen, aus der man kam.
 *
 * Jede Liste hier merkt sich selbst (`HerkunftMerken`; die aus der Verwaltung übernommenen Seiten tun das über `Kopf`).
 * Fehlte eine, zeigte „zurück“ dahinter noch auf die Liste davor.
 */
const LISTEN = new Set(
  [
    "", "/ablaufplaene", "/anfragen", "/angebote", "/auftraege", "/eingangsrechnungen", "/einlagerung", "/fahrzeugdaten", "/geraete", "/geraete/alle",
    "/ich", "/ich/woche", "/kalender", "/karriere", "/kostenvoranschlaege", "/kostenvoranschlaege/alle", "/kunden", "/kundenbildschirm", "/mitarbeiter",
    "/offen", "/ohne-termin", "/partner", "/praemien", "/preisliste", "/rechnungen", "/rechnungen/alle", "/schulung", "/suche", "/team", "/termine",
  ].map((p) => `/app${p}`),
);

/** Filter und Zeitraum einer Liste, wie sie in der Adresse stehen; nichts, was eine andere Adresse ergäbe */
const FILTER = /^[A-Za-z0-9_.~%+*=&-]*$/;

/** Prüft eine gemerkte Adresse: nur bekannte Listen, sonst null (der Speicher im Browser ist frei änderbar). */
export function listeLesen(wert: unknown): string | null {
  if (typeof wert !== "string" || wert.length > 200) return null;
  const [pfad, suche = ""] = wert.split("?");
  if (!LISTEN.has(pfad)) return null;
  // Bei „Heute“ zählt nur der angesehene Tag, bei den übrigen Listen Ansicht, Suche und Zeitraum
  const behalten = pfad === "/app" ? /^tag=\d{4}-\d{2}-\d{2}$/.test(suche) : FILTER.test(suche);
  return suche && behalten ? `${pfad}?${suche}` : pfad;
}

/** Wohin „zurück“ führt: zur gemerkten Liste, ohne sie zum Standard der Seite. */
export const zurueckZiel = (gemerkt: string | null, standard: string): string => listeLesen(gemerkt) ?? standard;
