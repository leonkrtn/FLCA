/**
 * Übersetzt Adressen der Verwaltung und der Team-App in die Werkstatt-App. Ohne Datenbank, läuft im Browser, auf dem
 * Server und im Proxy.
 *
 * Inhaber und Büro sollen am Handy nie zwischen App und Verwaltung wechseln müssen. Die Seiten der Verwaltung gibt es
 * deshalb unter /app noch einmal (dieselbe Seite, dort in der Hülle der App), ihre Links nennen aber weiter /admin/….
 * Welche Adresse gilt, entscheidet nur diese Datei: `OrtLink` und `useOrt` im Browser, `amOrt` nach einer Server
 * Action, `pushSenden` für Mitteilungen und der Proxy, wenn am Handy doch jemand /admin öffnet (Link aus einer Mail).
 *
 * Neue Seite in der Verwaltung: hier eintragen und unter src/app/app anlegen, app-pfad.test.ts erinnert daran.
 */

const ID = "(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|neu)";

/**
 * Seiten, die in der App genauso heißen („*“ = Kennung oder „neu“). Dateien (PDF, Export, Bilder) stehen bewusst nicht
 * hier: Die liefert weiter /admin aus, der Anzeiger der App öffnet sie von dort.
 */
const GLEICH = [
  "ablaufplaene", "ablaufplaene/*", "angebote", "angebote/*", "auftraege", "eingangsrechnungen", "eingangsrechnungen/*",
  "einlagerung", "einlagerung/*", "einstellungen", "fahrzeugdaten", "fahrzeuge/*", "geraete/etiketten", "geraete/*",
  "kalender", "karriere", "karriere/*", "karriere/stelle/*", "kennzahlen", "kostenvoranschlaege/*", "kunden", "kunden/*",
  "kundenbildschirm", "mail", "mail/*", "mitarbeiter", "mitarbeiter/*", "notizen", "notizen/*", "partner", "partner/*",
  "praemien", "preisliste", "preisliste/*", "rechnungen/*", "schulung", "schulung/*", "termine", "termine/*",
  "termine/*/auftrag", "termine/*/zusatz/*", "website",
].map((m) => new RegExp(`^${m.replaceAll("*", ID)}$`, "i"));

/** Eigene Arbeit (Team-App) liegt in der Werkstatt-App unter „Meine Arbeit“. */
const EIGENES = ["woche", "zeiten", "abwesenheit", "auftrag/*", "auftrag/*/akte", "ablauf/*", "schulung", "schulung/*"].map((m) => new RegExp(`^${m.replaceAll("*", ID)}$`, "i"));
/** Was Inhaber und Büro in ihrer App schon haben, mit mehr Rechten als in der Team-App */
const TEAM_GLEICH = /^(mail|notizen|geraete|mehr)(\/|$)/;

const mit = (pfad: string, suche: string, hash: string) => `${pfad}${suche ? `?${suche}` : ""}${hash}`;

/** Adresse in der Werkstatt-App, oder null: keine Seite der Verwaltung oder Team-App, oder eine Datei. */
export function appPfad(href: string): string | null {
  const [, pfad = "", suche = "", hash = ""] = href.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/) ?? [];
  const [, bereich, rest = ""] = pfad.match(/^\/(admin|team)(?:\/(.*?))?\/?$/) ?? [];
  if (!bereich) return null;
  if (bereich === "team") {
    if (!rest) return mit("/app/ich", suche, hash);
    if (EIGENES.some((m) => m.test(rest))) return mit(`/app/ich/${rest}`, suche, hash);
    return TEAM_GLEICH.test(rest) ? mit(`/app/${rest}`, suche, hash) : null;
  }
  switch (rest) {
    case "":
      return mit("/app", suche, hash);
    case "termine/neu":
      return mit("/app/neu", suche, hash);
    case "auftraege/neu":
      return mit("/app/neu", ["auftrag=1&weiter=auftrag", suche].filter(Boolean).join("&"), hash);
    case "gemerkte-preise":
      return mit("/app/einstellungen", ["bereich=preise", suche].filter(Boolean).join("&"), hash);
    // Die App hat hier eine kurze Liste (was offen ist). Mit Filter oder Suche ist die ganze gemeint.
    case "rechnungen":
    case "kostenvoranschlaege":
    case "geraete":
      return suche ? mit(`/app/${rest}/alle`, suche, hash) : mit(`/app/${rest}`, "", hash);
  }
  const antrag = rest.match(new RegExp(`^mitarbeiter/antrag/(${ID})$`, "i"));
  if (antrag) return `/app/team/antrag/${antrag[1]}`;
  // Die Geräteakte der App zeigt alles auf einen Blick; ein bestimmter Bereich heißt bearbeiten
  if (new RegExp(`^geraete/${ID}$`, "i").test(rest) && /(^|&)bereich=/.test(suche)) return mit(`/app/${rest}/bearbeiten`, suche, hash);
  return GLEICH.some((m) => m.test(rest)) ? mit(`/app/${rest}`, suche, hash) : null;
}

/** Steht man in der Werkstatt-App? `/app` selbst oder eine Seite darunter. */
export const inDerApp = (pfad: string | null | undefined): boolean => Boolean(pfad && (pfad === "/app" || pfad.startsWith("/app/")));

/** Die Adresse, wie sie von der Seite `von` aus gilt: in der App die der App, sonst unverändert. */
export const fuerOrt = (href: string, von: string | null | undefined): string => (inDerApp(von) ? (appPfad(href) ?? href) : href);

/**
 * Handy (nicht Tablet): dort gibt es statt der Verwaltung die App. Wer sie am Handy doch sehen will, stellt im Browser
 * „Desktop-Website anfordern“ ein, dann meldet er sich als Rechner.
 */
export const istHandy = (browser: string | null | undefined): boolean => /iPhone|iPod|Android.*Mobile/i.test(browser ?? "");
