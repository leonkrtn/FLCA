/**
 * Weg durch die Handy-Apps: Jede besuchte Seite wird vermerkt, „← zurück“ führt zur Seite davor, egal ob Liste oder
 * Akte. Ohne Datenbank und ohne Browser; gemerkt wird in `src/components/mobil/zurueck.tsx`.
 */

/** Pfad und Filter, wie sie in der Adresse stehen; nichts, was eine andere Adresse ergäbe */
const PFAD = /^\/(?:app|team)(?:\/[A-Za-z0-9_-]+)*$/;
const FILTER = /^[A-Za-z0-9_.~%+*=&-]*$/;
/** Öffnen ein Formular oder eine Meldung auf der Seite; beim Zurückkehren soll beides nicht wieder dastehen */
const EINMALIG = ["neu", "bearbeiten", "schein", "geloescht"];
/** Mehr geht niemand einzeln zurück, und der Speicher bleibt klein */
const HOECHSTENS = 30;

/** Prüft eine gemerkte Adresse: nur Seiten der Apps, sonst null (der Speicher im Browser ist frei änderbar). */
export function rueckwegLesen(wert: unknown): string | null {
  if (typeof wert !== "string" || wert.length > 600) return null;
  const [pfad, suche = ""] = wert.split("?");
  if (!PFAD.test(pfad)) return null;
  if (!suche || !FILTER.test(suche)) return pfad;
  const p = new URLSearchParams(suche);
  for (const x of EINMALIG) p.delete(x);
  return p.size ? `${pfad}?${p}` : pfad;
}

export function verlaufLesen(wert: string | null): string[] {
  try {
    const liste: unknown = JSON.parse(wert ?? "[]");
    return Array.isArray(liste) ? liste.map(rueckwegLesen).filter((x) => x !== null) : [];
  } catch {
    return [];
  }
}

/**
 * Woran man dieselbe Seite erkennt: am Pfad, denn ein anderer Filter oder Monat ist kein eigener Schritt zurück. Nur
 * die Einstellungen öffnen ihre Bereiche unter derselben Adresse, dort zählt der Bereich wie eine Unterseite.
 */
function seite(adresse: string): string {
  const [pfad, suche = ""] = adresse.split("?");
  const bereich = pfad === "/app/einstellungen" ? new URLSearchParams(suche).get("bereich") : null;
  return bereich ? `${pfad}/${bereich}` : pfad;
}

const istFormular = (adresse: string) => seite(adresse).endsWith("/neu");

/**
 * Vermerkt die Seite, auf der man gerade angekommen ist. `art` sagt, wie: über einen Link, über „← zurück“ oder anders
 * (Weiterleitung nach dem Speichern, Zurück-Geste). Nur ein Link führt immer weiter, sonst geht es auf dem Weg zurück,
 * wenn die Seite dort schon steht. So pendelt „zurück“ nie zwischen zwei Seiten.
 */
export function verlaufWeiter(verlauf: string[], adresse: string, art: "link" | "zurueck" | null): string[] {
  const hier = rueckwegLesen(adresse);
  if (!hier) return verlauf;
  const ziel = seite(hier);
  const weg = [...verlauf];
  const letzte = () => weg.at(-1);
  if (art === "zurueck" && weg.length && seite(letzte()!) !== ziel) weg.pop();
  // Ausgefüllte Formulare sind erledigt. Wer zur Übergeordneten geht, verlässt die Unterseite (oder hat sie gelöscht).
  while (weg.length && seite(letzte()!) !== ziel && (istFormular(letzte()!) || seite(letzte()!).startsWith(`${ziel}/`))) weg.pop();
  if (weg.length && seite(letzte()!) === ziel) return [...weg.slice(0, -1), hier];
  const schonDa = art === "link" ? -1 : weg.findLastIndex((x) => seite(x) === ziel);
  return [...(schonDa >= 0 ? weg.slice(0, schonDa) : weg), hier].slice(-HOECHSTENS);
}

/** Wohin „← zurück“ führt: zur Seite davor; `standard`, wenn man die Seite direkt geöffnet hat (Push, Link). */
export function zurueckZiel(verlauf: string[], pfad: string, standard: string): string {
  const davor = verlauf.at(-1)?.split("?")[0] === pfad ? verlauf.at(-2) : undefined;
  if (!davor) return standard;
  // Der Standard kennt die Stelle auf der Seite (#zusatz), der Verlauf nicht
  const [ohneStelle, stelle] = standard.split("#");
  return stelle && ohneStelle.split("?")[0] === davor.split("?")[0] ? `${davor}#${stelle}` : davor;
}

/**
 * Wohin es nach dem Löschen des Datensatzes auf `pfad` geht: zur letzten Seite davor. Kostenvoranschläge und
 * Ablaufpläne zählen nicht, sie können mit ihrem Termin gelöscht sein.
 */
export function nachLoeschen(verlauf: string[], pfad: string): string | null {
  const erste = verlauf.findIndex((x) => `${x.split("?")[0]}/`.startsWith(`${pfad}/`));
  return verlauf.slice(0, erste < 0 ? undefined : erste).findLast((x) => !/^\/app\/(kostenvoranschlaege|ablaufplaene)\/[0-9a-f-]{36}/.test(x)) ?? null;
}
