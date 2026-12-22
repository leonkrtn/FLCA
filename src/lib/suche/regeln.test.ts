import { describe, expect, it } from "vitest";
import { seitenSuchen } from "./regeln";

const seiten = [
  { href: "/a", text: "Pauschalen" },
  { href: "/b", text: "Kalender", gruppe: "Werkstatt" },
  { href: "/c", text: "Geräte" },
  { href: "/d", text: "Fahrzeugdaten fehlen" },
];

describe("seitenSuchen", () => {
  it("findet Wortanfänge zuerst", () => {
    expect(seitenSuchen("al", [...seiten, { href: "/e", text: "Alles" }])[0].href).toBe("/e");
    expect(seitenSuchen("fehl", seiten).map((x) => x.href)).toEqual(["/d"]);
  });
  it("kennt Umlaute in beiden Schreibweisen", () => {
    expect(seitenSuchen("geraete", seiten)[0].titel).toBe("Geräte");
    expect(seitenSuchen("GERÄ", seiten)[0].titel).toBe("Geräte");
  });
  it("sucht erst ab zwei Zeichen", () => {
    expect(seitenSuchen("k", seiten)).toEqual([]);
    expect(seitenSuchen("  ", seiten)).toEqual([]);
  });
});
