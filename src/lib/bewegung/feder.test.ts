import { describe, expect, it } from "vitest";
import { federn, steht, type Punkt } from "./feder";

const lauf = (von: Punkt, ziel: number, sekunden: number, bild = 1 / 60) => {
  const orte: number[] = [];
  let p = von;
  for (let t = 0; t < sekunden; t += bild) orte.push((p = federn(p, ziel, bild)).ort);
  return { p, orte };
};

describe("federn", () => {
  it("kommt am Ziel an und steht dort nach gut einer halben Sekunde", () => {
    expect(steht(lauf({ ort: 0, tempo: 0 }, 200, 0.6).p, 200)).toBe(true);
  });
  it("läuft nicht gleichmäßig: langsamer Anfang, schnelle Mitte, ruhiges Ende", () => {
    const { orte } = lauf({ ort: 0, tempo: 0 }, 200, 0.4);
    const wege = orte.map((o, i) => o - (orte[i - 1] ?? 0));
    const schnellster = wege.indexOf(Math.max(...wege));
    expect(schnellster).toBeGreaterThan(0);
    expect(wege[0]).toBeLessThan(wege[schnellster]);
    expect(Math.abs(wege.at(-1)!)).toBeLessThan(wege[schnellster] / 5);
  });
  it("schwingt höchstens hauchdünn über das Ziel hinaus", () => {
    expect(Math.max(...lauf({ ort: 0, tempo: 0 }, 200, 1).orte)).toBeLessThan(203);
  });
  it("behält beim Umlenken den Schwung und bleibt nach einer langen Pause stabil", () => {
    const unterwegs = lauf({ ort: 0, tempo: 0 }, 200, 0.08).p;
    expect(federn(unterwegs, 0, 1 / 240).ort).toBeGreaterThan(unterwegs.ort);
    expect(steht(federn({ ort: 0, tempo: 0 }, 5000, 60), 5000)).toBe(true);
  });
});
