import { describe, expect, it } from "vitest";
import { kuerzen, sauber } from "../forms";
import { positionenAus } from "./eingabe";

const zeile = (o: Record<string, unknown> = {}) => ({ text: "Arbeit", menge: 1, einheit: "Std", einzel_netto_cent: 1000, mwst_satz: 19, ...o });

describe("kuerzen und sauber", () => {
  it("teilt an der Grenze kein Emoji", () => {
    expect(kuerzen("ab😀", 3)).toBe("ab");
    expect(kuerzen("ab😀", 4)).toBe("ab😀");
    expect(kuerzen("abc", 3)).toBe("abc");
  });
  it("entfernt Nullzeichen, behält Zeilen", () => expect(sauber(" a\u0000b\r\nc ", 20)).toBe("ab\nc"));
});

describe("positionenAus", () => {
  it("übernimmt eine gewöhnliche Position", () => expect(positionenAus([zeile({ menge: 1.5 })])[0]).toMatchObject({ text: "Arbeit", menge: 1.5, einzel_netto_cent: 1000 }));
  it("weist Mengen ab, die 0 würden oder unmöglich sind", () => {
    for (const menge of [0, 0.0001, -1, 1e21, NaN]) expect(() => positionenAus([zeile({ menge })])).toThrow(/Menge/);
  });
  it("weist unmögliche Preise und leere Einträge ab", () => {
    expect(() => positionenAus([zeile({ einzel_netto_cent: 1e15 })])).toThrow(/Preis/);
    expect(() => positionenAus([null])).toThrow(/fehlen/);
  });
  it("schneidet lange Belege nicht still ab", () => expect(() => positionenAus(Array(101).fill(zeile()))).toThrow(/Mehr als 100/));
});
