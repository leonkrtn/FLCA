import { describe, expect, it } from "vitest";
import { erinnerbar, bereitsBezahlt, durchZahlungErledigt, fassungsNummer, grundPruefen, offenerBetrag, rechnungStand, stornoStand, zahlungseingang } from "./korrektur";

describe("Rechnungskorrektur", () => {
  it("Nummer der Fassung", () => {
    expect(fassungsNummer("RE-2026-0001", false, [])).toBe("RE-2026-0001.1");
    // Korrektur einer Korrektur: dieselbe Wurzel, nächste Fassung
    expect(fassungsNummer("RE-2026-0001.1", true, ["RE-2026-0001.1"])).toBe("RE-2026-0001.2");
    expect(fassungsNummer("RE-2026-0001.2", true, ["RE-2026-0001.1", "RE-2026-0001.2", "RE-2026-0010.1"])).toBe("RE-2026-0001.3");
    // Andere Nummern mit gleichem Anfang zählen nicht
    expect(fassungsNummer("RE-2026-0001", false, ["RE-2026-00011.1", "RE-2026-0001.x"])).toBe("RE-2026-0001.1");
    // Punkt im Präfix: nur abschneiden, wenn das Original selbst eine Korrektur ist
    expect(fassungsNummer("RE.0001", false, [])).toBe("RE.0001.1");
  });

  it("Schon Gezahltes", () => {
    expect(bereitsBezahlt({ summe_brutto_cent: 10000, bezahlt_am: null })).toBe(0);
    expect(bereitsBezahlt({ summe_brutto_cent: 10000, bezahlt_am: "2026-11-02" })).toBe(10000);
    // Offene Korrektur trägt weiter, was sie selbst übernommen hat
    expect(bereitsBezahlt({ summe_brutto_cent: 12000, bereits_bezahlt_cent: 10000, bezahlt_am: null })).toBe(10000);
    // Bezahlt mit Überzahlung: das Gezahlte zählt
    expect(bereitsBezahlt({ summe_brutto_cent: 8000, bereits_bezahlt_cent: 10000, bezahlt_am: "2026-11-02" })).toBe(10000);
  });

  it("Offen, erledigt, DATEV", () => {
    const hoeher = { summe_brutto_cent: 12000, bereits_bezahlt_cent: 10000 };
    expect(offenerBetrag(hoeher)).toBe(2000);
    expect(durchZahlungErledigt(hoeher)).toBe(false);
    expect(zahlungseingang(hoeher)).toBe(2000);

    const niedriger = { summe_brutto_cent: 8000, bereits_bezahlt_cent: 10000 };
    expect(offenerBetrag(niedriger)).toBe(-2000);
    expect(durchZahlungErledigt(niedriger)).toBe(true);
    expect(zahlungseingang(niedriger)).toBe(0);

    expect(durchZahlungErledigt({ summe_brutto_cent: 8000 })).toBe(false);
    expect(zahlungseingang({ summe_brutto_cent: 8000 })).toBe(8000);
  });

  it("Stand einer Stornorechnung", () => {
    // Original war bezahlt, ohne Korrektur: Geld geht zurück
    expect(stornoStand({ status: "gestellt" })).toBe("Zu erstatten");
    expect(stornoStand({ status: "bezahlt", zahlungsart: "ueberweisung" })).toBe("Erstattet");
    // Original unbezahlt oder Zahlung auf die neue Fassung übergegangen: erledigt ohne Geldfluss
    expect(stornoStand({ status: "bezahlt", zahlungsart: null })).toBe("Erledigt");
  });

  it("Pflichtgrund", () => {
    expect(() => grundPruefen("  ")).toThrow(/Grund/);
    expect(grundPruefen("  falsche   Anschrift ")).toBe("falsche Anschrift");
  });
});

describe("erinnerbar", () => {
  const r = { status: "gestellt", summe_brutto_cent: 10000, faellig_am: "2026-12-10" };
  it("nur überfällige Rechnungen mit offenem Betrag", () => {
    expect(erinnerbar(r, "2026-12-11")).toBe(true);
    expect(erinnerbar(r, "2026-12-10")).toBe(false);
    expect(erinnerbar({ ...r, faellig_am: null }, "2026-12-11")).toBe(false);
    expect(erinnerbar({ ...r, bereits_bezahlt_cent: 10000 }, "2026-12-11")).toBe(false);
    expect(erinnerbar({ ...r, bereits_bezahlt_cent: 4000 }, "2026-12-11")).toBe(true);
  });
  it.each(["entwurf", "bezahlt", "storniert"])("nie bei „%s“", (status) => expect(erinnerbar({ ...r, status }, "2026-12-11")).toBe(false));
  it("nie bei einer Stornorechnung", () => expect(erinnerbar({ ...r, storno_zu: "x" }, "2026-12-11")).toBe(false));
});

describe("rechnungStand", () => {
  const r = { summe_brutto_cent: 1000, status: "gestellt", faellig_am: "2026-12-19" };
  it("nennt eine offene Rechnung erst nach dem Fälligkeitstag überfällig", () => {
    expect(rechnungStand(r, "2026-12-19")).toEqual({ text: "Offen", ton: "warnung" });
    expect(rechnungStand(r, "2026-12-20")).toEqual({ text: "Überfällig", ton: "rot" });
    expect(rechnungStand({ ...r, status: "bezahlt" }, "2026-12-20")).toEqual({ text: "Bezahlt", ton: "ok" });
  });
  it("nennt eine Stornorechnung nie überfällig", () => {
    expect(rechnungStand({ ...r, summe_brutto_cent: -1000, storno_zu: "x" }, "2026-12-20").text).toBe("Zu erstatten");
  });
});
