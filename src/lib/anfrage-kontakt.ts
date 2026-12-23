/**
 * Was in einer Anfrage von der Website anders steht als in der Kartei. Übernommen wird davon nichts (jeder kann
 * dort irgendeine Adresse eintragen), das Büro bekommt es als Hinweis.
 */

export type AnfrageKontakt = { name: string; telefon: string };

/** Nur Ziffern, Vorwahl +49/0049 wie 0: „+49 171 123“ und „0171/123“ sind dieselbe Nummer. */
export const nummerKern = (telefon: string) =>
  telefon
    .replace(/[^\d+()]/g, "")
    .replace(/^(\+|00)49(\(0\)|0)?/, "0")
    .replace(/\D/g, "");

const wortKern = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** „Eva Muster, 0151 234“ oder leer. Was in der Kartei fehlt, weicht nicht ab (es wird ergänzt). */
export function abweichend(kartei: AnfrageKontakt, anfrage: AnfrageKontakt): string {
  return [
    kartei.name.trim() && anfrage.name.trim() && wortKern(kartei.name) !== wortKern(anfrage.name) ? anfrage.name.trim() : "",
    kartei.telefon.trim() && anfrage.telefon.trim() && nummerKern(kartei.telefon) !== nummerKern(anfrage.telefon) ? anfrage.telefon.trim() : "",
  ]
    .filter(Boolean)
    .join(", ");
}
