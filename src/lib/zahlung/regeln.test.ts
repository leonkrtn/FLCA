import { describe, expect, it } from "vitest";
import { anzahlungBetrag, ausfallAufteilen, erstattungBeiAbsage, nachTerminende, vollBetrag, widerrufsfristLaeuft } from "./regeln";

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
    expect(erstattungBeiAbsage("2026-12-11T09:59:00Z", jetzt, 24, "2026-11-20T10:00:00Z")).toBe(false);
  });

  it("in der Widerrufsfrist immer Erstattung, auch kurz vor dem Termin", () => {
    // Bezahlt am 1.12., Absage am 10.12. eine Stunde vor der Abgabe: Widerruf, also volles Geld zurück
    expect(erstattungBeiAbsage("2026-12-10T11:00:00Z", jetzt, 24, "2026-12-01T10:00:00Z")).toBe(true);
    // Ohne bekannten Zahlungszeitpunkt zugunsten des Kunden
    expect(erstattungBeiAbsage("2026-12-10T11:00:00Z", jetzt, 24)).toBe(true);
  });

  it("Widerrufsfrist endet mit Ablauf des 14. Tages nach der Zahlung (Berlin)", () => {
    // Bezahlt 26.11. abends (Berlin), Frist bis einschließlich 10.12.
    expect(widerrufsfristLaeuft("2026-11-26T22:30:00Z", new Date("2026-12-10T22:59:00Z"))).toBe(true);
    expect(widerrufsfristLaeuft("2026-11-26T22:30:00Z", new Date("2026-12-10T23:01:00Z"))).toBe(false);
    expect(widerrufsfristLaeuft(null, jetzt)).toBe(true);
  });

  it("Ausfallgebühr höchstens in Höhe der Anzahlung", () => {
    expect(ausfallAufteilen(2000, 2000)).toEqual({ einbehalten: 2000, zurueck: 0 });
    expect(ausfallAufteilen(18900, 2000)).toEqual({ einbehalten: 2000, zurueck: 16900 });
    expect(ausfallAufteilen(1500, 2000)).toEqual({ einbehalten: 1500, zurueck: 0 });
  });

  it("nicht erschienen behält ein, Ablehnung erstattet", () => {
    expect(nachTerminende("bezahlt", "nicht_erschienen", true)).toBe("einbehalten");
    expect(nachTerminende("bezahlt", "abgelehnt", false)).toBe("erstatten");
    expect(nachTerminende("bezahlt", "storniert", false)).toBe("einbehalten");
    expect(nachTerminende("bezahlt", "storniert", true)).toBe("erstatten");
    expect(nachTerminende("offen", "storniert", true)).toBe("offen");
  });
});
