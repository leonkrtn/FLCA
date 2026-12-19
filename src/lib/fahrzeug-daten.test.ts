import { describe, expect, it } from "vitest";
import { fehlendeAngaben, huMonat, huText, istFin, istTsn, vollstaendig } from "./fahrzeug-daten";

describe("Pflichtangaben des Fahrzeugs", () => {
  it("vollständig mit HSN, TSN, FIN und Motorkennbuchstaben", () => {
    const f = { hsn: "0603", tsn: "BGU", fin: "WVWZZZ1KZAW123456", motorcode: "CAYC" };
    expect(fehlendeAngaben(f)).toEqual([]);
    expect(vollstaendig(f)).toBe(true);
  });

  it("nennt, was fehlt, in der Reihenfolge des Scheins", () => {
    expect(fehlendeAngaben({ hsn: "", tsn: "", fin: "", motorcode: "" })).toEqual(["HSN (2.1)", "TSN (2.2)", "FIN", "Motorkennbuchstaben"]);
    expect(fehlendeAngaben(null)).toHaveLength(4);
    expect(fehlendeAngaben({ hsn: "0603", tsn: "BGU", fin: "WVWZZZ1KZAW123456", motorcode: " " })).toEqual(["Motorkennbuchstaben"]);
  });

  it("FIN ohne I, O, Q und genau 17 Zeichen", () => {
    expect(istFin("wvwzzz1kzaw123456")).toBe(true);
    expect(istFin("WVWZZZ1KZAW12345")).toBe(false);
    expect(istFin("WVWZZZ1KZAO123456")).toBe(false);
  });

  it("TSN mit Prüfziffer dahinter zählt", () => {
    expect(istTsn("BGU")).toBe(true);
    expect(istTsn("BGU00123")).toBe(true);
    expect(istTsn("BG")).toBe(false);
  });
});

describe("HU-Monat", () => {
  it("liest übliche Schreibweisen", () => {
    expect(huMonat("03/2027")).toBe("2027-03");
    expect(huMonat("3.27")).toBe("2027-03");
    expect(huMonat("2027-3")).toBe("2027-03");
    expect(huMonat("13/2027")).toBe("");
    expect(huMonat("bald")).toBe("");
    expect(huText("2027-03")).toBe("03/2027");
    expect(huText("")).toBe("");
  });
});
