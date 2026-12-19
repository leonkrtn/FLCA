/**
 * Reifendruck-Kontrollsystem (RDKS) bei der Einlagerung, ohne Abhängigkeiten (Verwaltung, Konto, Tests).
 * Gespeichert in `einlagerungen.rdks` als { vl: { id, zustand }, vr: …, hl: …, hr: … }.
 */

export const RAEDER = [
  ["vl", "vorn links"],
  ["vr", "vorn rechts"],
  ["hl", "hinten links"],
  ["hr", "hinten rechts"],
] as const;

export type Rad = (typeof RAEDER)[number][0];
export type RdksZustand = "" | "ok" | "batterie" | "defekt";
export type RdksRad = { id: string; zustand: RdksZustand };
export type Rdks = Record<Rad, RdksRad>;

export const ZUSTAND_TEXT: Record<Exclude<RdksZustand, "">, string> = { ok: "in Ordnung", batterie: "Batterie schwach", defekt: "defekt" };

const istZustand = (z: unknown): z is RdksZustand => z === "" || z === "ok" || z === "batterie" || z === "defekt";

/** Liest den gespeicherten Wert tolerant (alte Zeilen: leeres Objekt). */
export function rdksAus(wert: unknown): Rdks {
  const roh = (wert && typeof wert === "object" ? wert : {}) as Record<string, { id?: unknown; zustand?: unknown } | undefined>;
  return Object.fromEntries(
    RAEDER.map(([r]) => {
      const x = roh[r] ?? {};
      return [r, { id: typeof x.id === "string" ? x.id.slice(0, 40) : "", zustand: istZustand(x.zustand) ? x.zustand : "" }];
    }),
  ) as Rdks;
}

/** Hinweis, wenn ein Sensor Batterie oder Defekt meldet (für Kunde und Werkstatt beim nächsten Wechsel). */
export function rdksWarnungen(r: Rdks): string[] {
  return RAEDER.filter(([k]) => r[k].zustand === "batterie" || r[k].zustand === "defekt").map(([k, name]) => `Sensor ${name}: ${ZUSTAND_TEXT[r[k].zustand as "batterie" | "defekt"]}`);
}
