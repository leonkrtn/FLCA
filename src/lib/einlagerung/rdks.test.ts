import { describe, expect, it } from "vitest";
import { rdksAus, rdksWarnungen } from "./rdks";

describe("rdks", () => {
  it("liest alte und fehlerhafte Werte tolerant", () => {
    expect(rdksAus(null).vl).toEqual({ id: "", zustand: "" });
    expect(rdksAus({ vl: { id: "ABC", zustand: "kaputt" } }).vl).toEqual({ id: "ABC", zustand: "" });
  });

  it("warnt bei schwacher Batterie und Defekt", () => {
    const r = rdksAus({ vl: { zustand: "ok" }, vr: { zustand: "batterie" }, hr: { zustand: "defekt" } });
    expect(rdksWarnungen(r)).toEqual(["Sensor vorn rechts: Batterie schwach", "Sensor hinten rechts: defekt"]);
  });
});
