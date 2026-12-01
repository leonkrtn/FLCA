import { describe, expect, it } from "vitest";
import { afaArt, afaPlan, type Anlage, aufgelaufen, buchwertAm, buchwertEnde, methodeUngueltig, sammelpostenGemischt, spiegelSumme, spiegelZeile } from "./afa";

const anlage = (x: Partial<Anlage>): Anlage => ({ akCent: 1_200_000, anschaffungAm: "2026-07-15", anschaffungsart: "kauf", methode: "auto", nutzungsdauerMonate: 120, abgangAm: null, ...x });

describe("afaArt", () => {
  it("wählt nach Betrag", () => {
    expect(afaArt(anlage({ akCent: 25_000 }))).toBe("sofort");
    expect(afaArt(anlage({ akCent: 25_001 }))).toBe("gwg");
    expect(afaArt(anlage({ akCent: 80_000 }))).toBe("gwg");
    expect(afaArt(anlage({ akCent: 80_001 }))).toBe("linear");
  });
  it("Leasing, Miete und fehlende Angaben: keine", () => {
    expect(afaArt(anlage({ anschaffungsart: "leasing" }))).toBe("keine");
    expect(afaArt(anlage({ anschaffungsart: "miete" }))).toBe("keine");
    expect(afaArt(anlage({ anschaffungAm: null }))).toBe("keine");
    expect(afaArt(anlage({ akCent: 0 }))).toBe("keine");
  });
  it("Finanzierung wird wie Kauf abgeschrieben", () => {
    expect(afaArt(anlage({ anschaffungsart: "finanzierung" }))).toBe("linear");
  });
  it("gewählte Methode gilt nur, wenn der Betrag passt", () => {
    expect(afaArt(anlage({ akCent: 90_000, methode: "sammelposten" }))).toBe("sammelposten");
    expect(afaArt(anlage({ akCent: 60_000, methode: "linear" }))).toBe("linear");
    expect(afaArt(anlage({ akCent: 200_000, methode: "gwg" }))).toBe("linear");
    expect(methodeUngueltig(anlage({ akCent: 200_000, methode: "gwg" }))).toBe(true);
    expect(methodeUngueltig(anlage({ akCent: 50_000, methode: "gwg" }))).toBe(false);
  });
});

describe("linear, monatsgenau", () => {
  const a = anlage({});
  it("Anschaffungsmonat zählt voll: Juli bis Dezember = 6 Monate", () => {
    expect(aufgelaufen(a, 2026)).toBe(60_000);
    expect(buchwertEnde(a, 2026)).toBe(1_140_000);
  });
  it("endet nach der Nutzungsdauer genau bei 0", () => {
    const plan = afaPlan(a);
    expect(plan[0]).toEqual({ jahr: 2026, buchwertAnfang: 1_200_000, afa: 60_000, buchwertEnde: 1_140_000 });
    expect(plan.at(-1)!.buchwertEnde).toBe(0);
    expect(plan.at(-1)!.jahr).toBe(2036);
    expect(plan.reduce((s, p) => s + p.afa, 0)).toBe(1_200_000);
  });
  it("ohne Rundungsrest bei krummen Beträgen", () => {
    const k = anlage({ akCent: 100_001, nutzungsdauerMonate: 36, anschaffungAm: "2026-01-31" });
    const plan = afaPlan(k);
    expect(plan.reduce((s, p) => s + p.afa, 0)).toBe(100_001);
    expect(plan.at(-1)!.buchwertEnde).toBe(0);
  });
  it("Buchwert an einem Tag", () => {
    expect(buchwertAm(a, "2026-07-01")).toBe(0);
    expect(buchwertAm(a, "2026-07-31")).toBe(1_190_000);
    expect(buchwertAm(a, "2027-06-30")).toBe(1_080_000);
  });
  it("Abgang: AfA bis zum Monat des Abgangs, danach weg", () => {
    const v = anlage({ abgangAm: "2027-03-10" });
    expect(aufgelaufen(v, 2027)).toBe(90_000);
    expect(buchwertEnde(v, 2027)).toBe(0);
    expect(afaPlan(v).map((p) => p.jahr)).toEqual([2026, 2027]);
  });
});

describe("GWG und Sammelposten", () => {
  it("GWG voll im Jahr der Anschaffung", () => {
    const g = anlage({ akCent: 50_000 });
    expect(afaPlan(g)).toEqual([{ jahr: 2026, buchwertAnfang: 50_000, afa: 50_000, buchwertEnde: 0 }]);
  });
  it("Sammelposten: fünf gleiche Jahresraten, ohne Monatsrechnung", () => {
    const s = anlage({ akCent: 90_000, methode: "sammelposten", anschaffungAm: "2026-12-20" });
    expect(afaPlan(s).map((p) => p.afa)).toEqual([18_000, 18_000, 18_000, 18_000, 18_000]);
  });
  it("Sammelposten: Abgang ändert nichts", () => {
    const s = anlage({ akCent: 90_000, methode: "sammelposten", abgangAm: "2027-05-01" });
    expect(afaPlan(s)).toHaveLength(5);
    expect(spiegelZeile(s, 2027)?.abgangAk).toBe(0);
  });
  it("gemischtes Wahlrecht in einem Jahr fällt auf", () => {
    const liste = [anlage({ akCent: 90_000, methode: "sammelposten" }), anlage({ akCent: 50_000 }), anlage({ akCent: 50_000, anschaffungAm: "2025-03-01" })];
    expect(sammelpostenGemischt(liste)).toEqual([2026]);
  });
});

describe("Anlagenspiegel", () => {
  it("Zugangsjahr und Folgejahr", () => {
    const a = anlage({});
    expect(spiegelZeile(a, 2026)).toMatchObject({ akAnfang: 0, zugang: 1_200_000, afaJahr: 60_000, buchwertEnde: 1_140_000 });
    expect(spiegelZeile(a, 2027)).toMatchObject({ akAnfang: 1_200_000, zugang: 0, afaKumAnfang: 60_000, afaJahr: 120_000, buchwertAnfang: 1_140_000, buchwertEnde: 1_020_000 });
    expect(spiegelZeile(a, 2025)).toBeNull();
  });
  it("Abgang mit Erlös: Gewinn oder Verlust aus dem Restbuchwert", () => {
    const a = { ...anlage({ abgangAm: "2027-06-15" }), erloesCent: 1_000_000 };
    const z = spiegelZeile(a, 2027)!;
    expect(z.restbuchwertAbgang).toBe(1_080_000);
    expect(z.ergebnis).toBe(-80_000);
    expect(z.akEnde).toBe(0);
    expect(spiegelZeile(a, 2028)).toBeNull();
  });
  it("sofort abgeschriebene und gemietete Geräte stehen nicht drin", () => {
    expect(spiegelZeile(anlage({ akCent: 20_000 }), 2026)).toBeNull();
    expect(spiegelZeile(anlage({ anschaffungsart: "miete" }), 2026)).toBeNull();
  });
  it("Summe", () => {
    const s = spiegelSumme([spiegelZeile(anlage({}), 2026)!, spiegelZeile(anlage({ akCent: 50_000 }), 2026)!]);
    expect(s.zugang).toBe(1_250_000);
    expect(s.afaJahr).toBe(110_000);
    expect(s.erloes).toBeNull();
  });
});
