/**
 * Rechnen für das vergrößerbare Bild (`src/components/admin/bild-zoom.tsx`). Ohne Abhängigkeiten, getestet.
 *
 * `z` ist die Vergrößerung gegenüber „ganz im Rahmen“, `x`/`y` die Verschiebung der Bildmitte gegenüber der Mitte des
 * Rahmens in Bildschirmpunkten.
 */
export type Ansicht = { z: number; x: number; y: number };
export type Masse = { rahmenB: number; rahmenH: number; bildB: number; bildH: number; /** Drehung in Grad, Vielfaches von 90 */ drehung: number };

export const GANZ: Ansicht = { z: 1, x: 0, y: 0 };
export const ZOOM_MAX = 10;

// „+ 0“ macht aus -0 eine 0
const klemmen = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n)) + 0;

/** Maßstab, bei dem das (gedrehte) Bild gerade ganz in den Rahmen passt. */
export function einpassen(m: Masse): number {
  if (!m.rahmenB || !m.rahmenH || !m.bildB || !m.bildH) return 0;
  const quer = Math.abs(m.drehung % 180) === 90;
  return Math.min(m.rahmenB / (quer ? m.bildH : m.bildB), m.rahmenH / (quer ? m.bildB : m.bildH));
}

/** Hält das Bild im Rahmen: Man kann es bis an den Rand schieben, aber nicht hinaus. */
export function begrenzen(a: Ansicht, m: Masse): Ansicht {
  const z = klemmen(a.z, 1, ZOOM_MAX);
  const s = einpassen(m) * z;
  const quer = Math.abs(m.drehung % 180) === 90;
  const randX = Math.max(0, ((quer ? m.bildH : m.bildB) * s - m.rahmenB) / 2);
  const randY = Math.max(0, ((quer ? m.bildB : m.bildH) * s - m.rahmenH) / 2);
  return { z, x: klemmen(a.x, -randX, randX), y: klemmen(a.y, -randY, randY) };
}

/** Vergrößert um `faktor` so, dass die Stelle unter dem Zeiger (`px`, `py` ab Rahmenmitte) stehen bleibt. */
export function zoomen(a: Ansicht, faktor: number, px: number, py: number, m: Masse): Ansicht {
  const z = klemmen(a.z * faktor, 1, ZOOM_MAX);
  const f = z / a.z;
  return begrenzen({ z, x: px - (px - a.x) * f, y: py - (py - a.y) * f }, m);
}

export const verschieben = (a: Ansicht, dx: number, dy: number, m: Masse): Ansicht => begrenzen({ ...a, x: a.x + dx, y: a.y + dy }, m);
