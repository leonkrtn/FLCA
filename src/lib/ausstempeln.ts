import { abstandText } from "./standort";
import { berlin, berlinDatum, berlinUhrzeit, istDatum } from "./zeit";

/**
 * Ausstempeln von außerhalb: Es geht, aber erst nach einer Bestätigung, und dabei lässt sich die Uhrzeit anpassen
 * (vergessen und erst zu Hause gemerkt). Ohne Datenbank, getestet; Fenster in `src/components/mobil/stempeln.tsx`,
 * gespeichert wird in `stempeln` (`src/lib/aktionen/team.ts`).
 */

/** Ab so vielen Minuten Unterschied gilt die Uhrzeit als angepasst; weniger vergeht, während das Fenster offen ist. */
export const ANGEPASST_AB_MIN = 5;

export type Feierabend = { ende: Date; angepasst: boolean };

/** Bestätigte Uhrzeit prüfen: nach dem Einstempeln und nicht in der Zukunft. Meldungen in Du-Form (Team-App). */
export function feierabend(e: { beginn: Date; datum: string; uhr: string; jetzt: Date }): Feierabend | { fehler: string } {
  if (!istDatum(e.datum) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.uhr)) return { fehler: "Bitte die Uhrzeit prüfen." };
  // Unverändert gelassen: der genaue Zeitpunkt, sonst läge die volle Minute vor einem gerade erst begonnenen Eintrag
  if (e.datum === berlinDatum(e.jetzt) && e.uhr === berlinUhrzeit(e.jetzt)) return { ende: e.jetzt, angepasst: false };
  const ende = berlin(e.datum, e.uhr);
  if (ende > e.jetzt) return { fehler: "Die Uhrzeit liegt in der Zukunft." };
  if (ende <= e.beginn) return { fehler: `Eingestempelt hast du ${zeitpunkt(e.beginn, e.jetzt)}. Der Feierabend muss danach liegen.` };
  return { ende, angepasst: e.jetzt.getTime() - ende.getTime() >= ANGEPASST_AB_MIN * 60000 };
}

/** „um 17:00 Uhr“, an einem anderen Tag als `jetzt` „am 21.12. um 17:00 Uhr“ */
export function zeitpunkt(d: Date, jetzt: Date): string {
  const tag = berlinDatum(d);
  return `${tag === berlinDatum(jetzt) ? "" : `am ${tag.slice(8, 10)}.${tag.slice(5, 7)}. `}um ${berlinUhrzeit(d)} Uhr`;
}

/** Vermerk am Zeiteintrag, damit in der Zeiterfassung steht, was nicht in der Werkstatt gestempelt wurde. `abstand` null: ohne Standort. */
export function ausstempelNotiz(abstand: number | null, f: Feierabend, jetzt: Date): string {
  const wo = abstand === null ? "ohne Standort ausgestempelt" : `außerhalb ausgestempelt (etwa ${abstandText(abstand)})`;
  return f.angepasst ? `${wo}, Uhrzeit angepasst, getippt ${zeitpunkt(jetzt, f.ende)}` : wo;
}
