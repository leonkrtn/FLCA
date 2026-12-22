/** Suche im Kopf der Verwaltung: Typen und die Suche im Menü. Läuft im Browser und auf dem Server, ohne Abhängigkeiten. */

export type Suchtreffer = { href: string; titel: string; zusatz?: string };
export type SuchGruppe = { titel: string; treffer: Suchtreffer[]; alle?: string };
/** Wo gesucht wird: Kopf der Verwaltung oder Werkstatt-App. Danach richten sich die Links der Treffer. */
export type SuchOrt = "admin" | "app";
export type SuchSeite = { href: string; text: string; gruppe?: string };

/** Ab so vielen Zeichen wird gesucht: Ein einzelner Buchstabe träfe fast alles. */
export const MINDESTLAENGE = 2;

/** Umlaute auch als „ae“, „oe“ … finden und umgekehrt, Groß- und Kleinschreibung egal. */
const klein = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").trim();

/** Menüpunkte zum Suchtext: Wortanfänge zuerst („kal“ → Kalender vor Pauschalen). */
export function seitenSuchen(q: string, seiten: SuchSeite[], max = 4): Suchtreffer[] {
  const s = klein(q);
  if (s.length < MINDESTLAENGE) return [];
  return seiten
    .map((x) => {
      const t = klein(x.text);
      return { x, punkte: t.startsWith(s) ? 2 : t.split(/[\s-]+/).some((w) => w.startsWith(s)) ? 1.5 : t.includes(s) ? 1 : 0 };
    })
    .filter((x) => x.punkte > 0)
    .sort((a, b) => b.punkte - a.punkte)
    .slice(0, max)
    .map(({ x }) => ({ href: x.href, titel: x.text, zusatz: x.gruppe }));
}
