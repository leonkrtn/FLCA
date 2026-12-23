/**
 * Feder für Bewegungen, die ein Ziel verfolgen (Marke im Umschalter): Sie beschleunigt weich, läuft weich aus und
 * behält ihren Schwung, wenn sich das Ziel unterwegs ändert. Ohne Abhängigkeiten, damit sie sich testen lässt.
 */
export type Punkt = { ort: number; tempo: number };

/** Dauer, nach der die Feder im Wesentlichen steht, und Dämpfung knapp unter 1: kaum merkliches Nachfedern */
const SCHWINGDAUER_S = 0.34;
const DAEMPFUNG = 0.86;
const OMEGA = (2 * Math.PI) / SCHWINGDAUER_S;
const SCHRITT_S = 1 / 240;

/** Rechnet die Feder um `dt` Sekunden weiter, in kleinen Schritten, damit sie auch nach einem Ruckler stabil bleibt. */
export function federn(p: Punkt, ziel: number, dt: number): Punkt {
  let { ort, tempo } = p;
  // Nach einer langen Pause (Tab im Hintergrund) nicht endlos nachrechnen
  let rest = Math.min(dt, 1);
  while (rest > 0) {
    const h = Math.min(rest, SCHRITT_S);
    tempo += (-OMEGA * OMEGA * (ort - ziel) - 2 * DAEMPFUNG * OMEGA * tempo) * h;
    ort += tempo * h;
    rest -= h;
  }
  return { ort, tempo };
}

/** Steht die Feder? Unter einem Viertelpixel und fast ohne Tempo sieht man nichts mehr. */
export const steht = (p: Punkt, ziel: number) => Math.abs(p.ort - ziel) < 0.25 && Math.abs(p.tempo) < 8;
