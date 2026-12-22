import { describe, expect, it } from "vitest";
import { begrenzen, einpassen, GANZ, type Masse, verschieben, ZOOM_MAX, zoomen } from "./bild-zoom";

const m: Masse = { rahmenB: 400, rahmenH: 400, bildB: 800, bildH: 400, drehung: 0 };

describe("bild-zoom", () => {
  it("passt das Bild ein, auch gedreht und vor dem Laden", () => {
    expect(einpassen(m)).toBe(0.5);
    expect(einpassen({ ...m, rahmenH: 200 })).toBe(0.5);
    expect(einpassen({ ...m, rahmenH: 200, drehung: 90 })).toBe(0.25);
    expect(einpassen({ ...m, bildB: 0 })).toBe(0);
  });
  it("lässt die Stelle unter dem Zeiger stehen", () => {
    const a = zoomen(GANZ, 4, 100, 20, m);
    // Bildpunkt unter dem Zeiger vorher und nachher gleich
    expect((100 - a.x) / a.z).toBeCloseTo(100);
    expect((20 - a.y) / a.z).toBeCloseTo(20);
  });
  it("bleibt zwischen ganz und größter Stufe und kehrt mittig zurück", () => {
    expect(zoomen(GANZ, 100, 0, 0, m).z).toBe(ZOOM_MAX);
    expect(zoomen({ z: 2, x: 200, y: 0 }, 0.1, 50, 50, m)).toEqual({ z: 1, x: 0, y: 0 });
  });
  it("schiebt nur bis an den Rand", () => {
    expect(verschieben(GANZ, 50, 50, m)).toEqual({ z: 1, x: 0, y: 0 });
    expect(verschieben({ z: 2, x: 0, y: 0 }, 999, -999, m)).toEqual({ z: 2, x: 200, y: 0 });
    expect(begrenzen({ z: 2, x: 999, y: 999 }, { ...m, drehung: 90 })).toEqual({ z: 2, x: 0, y: 200 });
  });
});
