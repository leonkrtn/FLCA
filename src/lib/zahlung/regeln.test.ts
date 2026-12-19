import { describe, expect, it } from "vitest";
import { anzahlungBetrag, erstattungBeiAbsage, nachTerminende, vollBetrag } from "./regeln";

const radwechsel = { id: "rw", preis_cent: 4000, preis_ab: false };
const reparatur = { id: "rep", preis_cent: 9000, preis_ab: true };
const wuchten = { id: "wu", preis_cent: 1000, preis_ab: false, anzahlung_cent: null };

describe("Anzahlung", () => {
  it("Standard je Leistung, höchstens der Festpreis", () => {
    expect(anzahlungBetrag([radwechsel], 2000)).toBe(2000);
    expect(anzahlungBetrag([radwechsel, wuchten], 2000)).toBe(3000);
    expect(anzahlungBetrag([reparatur], 2000)).toBe(2000);
  });

  it("eigener Betrag je Leistung, 0 heißt keine", () => {
    expect(anzahlungBetrag([{ ...radwechsel, anzahlung_cent: 0 }], 2000)).toBe(0);
    expect(anzahlungBetrag([{ ...reparatur, anzahlung_cent: 5000 }], 2000)).toBe(5000);
  });

  it("Angebotspreis deckelt", () => {
    expect(anzahlungBetrag([radwechsel], 5000, { rw: { cent: 3000 } })).toBe(3000);
  });
});

describe("Voller Betrag vorab", () => {
  it("nur bei lauter Festpreisen", () => {
    expect(vollBetrag([radwechsel, wuchten])).toBe(5000);
    expect(vollBetrag([radwechsel, reparatur])).toBeNull();
    expect(vollBetrag([{ id: "x", preis_cent: null, preis_ab: false }])).toBeNull();
    expect(vollBetrag([radwechsel], { rw: { cent: 3500 } })).toBe(3500);
    expect(vollBetrag([])).toBeNull();
  });
});

describe("Absage und Ende", () => {
  const jetzt = new Date("2026-12-10T10:00:00Z");
  it("Erstattung bis 24 Stunden vorher", () => {
    expect(erstattungBeiAbsage("2026-12-11T10:00:00Z", jetzt, 24)).toBe(true);
    expect(erstattungBeiAbsage("2026-12-11T09:59:00Z", jetzt, 24)).toBe(false);
  });

  it("nicht erschienen behält ein, Ablehnung erstattet", () => {
    expect(nachTerminende("bezahlt", "nicht_erschienen", true)).toBe("einbehalten");
    expect(nachTerminende("bezahlt", "abgelehnt", false)).toBe("erstatten");
    expect(nachTerminende("bezahlt", "storniert", false)).toBe("einbehalten");
    expect(nachTerminende("bezahlt", "storniert", true)).toBe("erstatten");
    expect(nachTerminende("offen", "storniert", true)).toBe("offen");
  });
});
