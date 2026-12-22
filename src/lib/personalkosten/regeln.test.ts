import { describe, expect, it } from "vitest";
import { kostenRechnen, wochenzeit } from "./regeln";

const vollzeit = [1, 2, 3, 4, 5].flatMap((wochentag) => [
  { wochentag, beginn: "08:00", ende: "12:00", woche: "jede" as const },
  { wochentag, beginn: "13:00", ende: "17:00", woche: "jede" as const },
]);
const k = { lohnart: "monat" as const, stundenlohn_cent: null, gehalt_monat_cent: 300_000, nebenkosten_prozent: 20, sonderzahlung_jahr_cent: 0, fehltage: 15 };

describe("wochenzeit", () => {
  it("zählt beide Zeitfenster eines Tages, den Tag aber nur einmal", () => {
    expect(wochenzeit(vollzeit)).toEqual({ stunden: 40, tage: 5 });
  });
  it("mittelt wechselnde Wochen", () => {
    expect(wochenzeit([...vollzeit, { wochentag: 6, beginn: "08:00", ende: "12:00", woche: "gerade" }])).toEqual({ stunden: 42, tage: 5.5 });
  });
});

describe("kostenRechnen", () => {
  it("rechnet Gehalt, Nebenkosten und Sonderzahlung aufs Jahr", () => {
    expect(kostenRechnen(k, vollzeit, 25).jahr_cent).toBe(4_320_000);
    expect(kostenRechnen({ ...k, sonderzahlung_jahr_cent: 100_000 }, vollzeit, 25).jahr_cent).toBe(4_440_000);
    expect(kostenRechnen(k, vollzeit, 25).monat_cent).toBe(360_000);
  });
  it("teilt durch bezahlte und durch wirklich gearbeitete Stunden", () => {
    const r = kostenRechnen(k, vollzeit, 25);
    // 40 Std × 52,18 Wochen = 2087 bezahlt, abzüglich 40 Tage zu 8 Std = 1767
    expect(r.je_bezahlte_stunde_cent).toBe(2070);
    expect(r.arbeitsstunden_jahr).toBe(1767);
    expect(r.je_arbeitsstunde_cent).toBe(2445);
  });
  it("nimmt bei Teilzeit die eigenen Tageslängen", () => {
    const halbtags = vollzeit.filter((z) => z.beginn === "08:00");
    expect(kostenRechnen({ ...k, gehalt_monat_cent: 150_000 }, halbtags, 25).je_arbeitsstunde_cent).toBe(2445);
  });
  it("nennt ohne Wochenplan keinen Stundensatz, statt durch null zu teilen", () => {
    const r = kostenRechnen(k, [], 25);
    expect(r.je_bezahlte_stunde_cent).toBeNull();
    expect(r.je_arbeitsstunde_cent).toBeNull();
    expect(r.monat_cent).toBe(360_000);
  });
  it("rechnet einen Stundenlohn über den Wochenplan aufs Jahr", () => {
    const stunde = { ...k, lohnart: "stunde" as const, gehalt_monat_cent: 0, stundenlohn_cent: 1800 };
    const r = kostenRechnen(stunde, vollzeit, 25);
    // 18 € × 2087,14 bezahlte Stunden × 1,2
    expect(r.jahr_cent).toBe(4_508_229);
    expect(r.je_bezahlte_stunde_cent).toBe(2160);
    expect(r.je_arbeitsstunde_cent).toBe(2551);
    expect(kostenRechnen({ ...stunde, sonderzahlung_jahr_cent: 100_000 }, vollzeit, 25).jahr_cent).toBe(4_628_229);
  });
  it("nennt bei Stundenlohn ohne Wochenplan nur den Satz je bezahlte Stunde", () => {
    expect(kostenRechnen({ ...k, lohnart: "stunde", gehalt_monat_cent: 0, stundenlohn_cent: 1800 }, [], 25)).toEqual({
      jahr_cent: null, monat_cent: null, je_bezahlte_stunde_cent: 2160, je_arbeitsstunde_cent: null, arbeitsstunden_jahr: null,
    });
  });
});
