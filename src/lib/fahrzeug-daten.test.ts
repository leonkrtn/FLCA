import { describe, expect, it } from "vitest";
import { angabenVomKunden, fehlendeAngaben, huMonat, huText, istFin, istTsn, nurFehlendes, vollstaendig } from "./fahrzeug-daten";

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

describe("Angaben des Kunden beim Anlegen", () => {
  const lesen = (w: Record<string, string>) => angabenVomKunden((k) => w[k] ?? "");

  it("alles freiwillig", () => {
    const { daten, fehler } = lesen({});
    expect(fehler).toEqual({});
    expect(daten).toMatchObject({ marke_modell: "", fin: "", km_stand: null, kraftstoff: "" });
  });

  it("nimmt die Schreibweise vom Schein und macht das Auto vollständig", () => {
    const { daten, fehler } = lesen({ marke: "VW", modell: "Golf 7", hsn: "0603", tsn: "bgu 00123", fin: "wvwzzz1kz aw123456", motorcode: "cayc", leistung_kw: "110 kW", hubraum_ccm: "1.968", km_stand: "85.000 km", kraftstoff: "diesel", hu_faellig: "3/27" });
    expect(fehler).toEqual({});
    expect(daten).toMatchObject({ marke_modell: "VW Golf 7", tsn: "BGU00123", fin: "WVWZZZ1KZAW123456", motorcode: "CAYC", leistung_kw: 110, hubraum_ccm: 1968, km_stand: 85000, kraftstoff: "diesel", hu_faellig: "2027-03" });
    expect(vollstaendig(daten)).toBe(true);
  });

  it("meldet am Feld, was nicht stimmen kann", () => {
    const { fehler } = lesen({ hsn: "603", tsn: "BG", fin: "WVWZZZ1KZAW12345", leistung_kw: "110/5000", km_stand: "viel", hu_faellig: "bald" });
    expect(Object.keys(fehler).sort()).toEqual(["fin", "hsn", "hu_faellig", "km_stand", "leistung_kw", "tsn"]);
    expect(fehler.fin).toContain("Eingegeben sind 16");
  });

  it("unbekannter Kraftstoff kommt nicht in die Datenbank", () => {
    expect(lesen({ kraftstoff: "wasser" }).daten.kraftstoff).toBe("");
  });

  it("ergänzt am vorhandenen Auto nur Leeres", () => {
    const { daten } = lesen({ marke: "Audi", modell: "A4", fin: "WVWZZZ1KZAW123456", hsn: "0588", km_stand: "90000" });
    expect(nurFehlendes({ marke: "", modell: "", marke_modell: "VW Golf", fin: "", hsn: "0603", km_stand: null }, daten)).toEqual({ fin: "WVWZZZ1KZAW123456", km_stand: 90000 });
  });
});
