import type { Fenster } from "./einstellungen";
import { abwesenheitText, type PlanAbwesenheit } from "./planung";
import { berlinDatum, berlinUhrzeit } from "./zeit";

/**
 * Wer ist gerade da? Für die Seite „Team“ der Werkstatt-App, aus Wochenplan, Abwesenheit und Stempeluhr. Ohne
 * Datenbank, getestet; geladen wird in `teamHeute` (`src/lib/mitarbeiter.ts`).
 */
export type Anwesenheit = { gruppe: "da" | "fehlt" | "frei"; text: string; ton: "ok" | "warnung" | "hell" | "neutral" };

/** So viele Minuten nach Arbeitsbeginn gilt „nicht eingestempelt“ als Hinweis, vorher steht nur die Arbeitszeit da. */
export const KARENZ_MIN = 15;

const minuten = (uhr: string) => Number(uhr.slice(0, 2)) * 60 + Number(uhr.slice(3, 5));

export function anwesenheit(
  p: {
    /** Abwesenheit heute (genehmigt oder krank) */
    abw: PlanAbwesenheit | null;
    /** Arbeitszeit heute, um Abwesenheiten gekürzt */
    fenster: Fenster[];
    /** Einträge der Stempeluhr von heute und der laufende; null: Die Person stempelt nicht, oder man darf es nicht sehen */
    stempel: { beginn: string; ende: string | null; pause_seit?: string | null }[] | null;
  },
  jetzt: Date,
): Anwesenheit {
  const offen = p.stempel?.find((s) => !s.ende);
  // Wer eingestempelt ist, ist da, auch wenn der Plan etwas anderes sagt
  if (offen) {
    const tag = berlinDatum(new Date(offen.beginn));
    if (tag !== berlinDatum(jetzt)) return { gruppe: "da", text: `seit ${tag.slice(8, 10)}.${tag.slice(5, 7)}. nicht ausgestempelt`, ton: "warnung" };
    if (offen.pause_seit) return { gruppe: "da", text: `Pause seit ${berlinUhrzeit(new Date(offen.pause_seit))}`, ton: "neutral" };
    return { gruppe: "da", text: `da seit ${berlinUhrzeit(new Date(offen.beginn))}`, ton: "ok" };
  }
  if (p.abw && !p.abw.von_zeit) return { gruppe: "fehlt", text: p.abw.bis > berlinDatum(jetzt) ? `${abwesenheitText(p.abw)} bis ${p.abw.bis.slice(8, 10)}.${p.abw.bis.slice(5, 7)}.` : abwesenheitText(p.abw), ton: "hell" };
  if (!p.fenster.length) return { gruppe: "frei", text: "heute frei", ton: "hell" };
  const zeiten = p.fenster.map(([a, z]) => `${a}–${z}`).join(", ");
  if (p.stempel) {
    if (p.stempel.length) return { gruppe: "da", text: `gegangen um ${berlinUhrzeit(new Date(p.stempel[p.stempel.length - 1].ende!))}`, ton: "neutral" };
    const jetztMin = minuten(berlinUhrzeit(jetzt));
    if (p.fenster.some(([a, z]) => jetztMin >= minuten(a) + KARENZ_MIN && jetztMin < minuten(z))) return { gruppe: "da", text: `nicht eingestempelt, ${zeiten}`, ton: "warnung" };
  }
  return { gruppe: "da", text: zeiten, ton: "neutral" };
}
