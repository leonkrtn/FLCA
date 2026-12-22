import { describe, expect, it } from "vitest";
import { berechne, type Position } from "../rechnung/berechnung";
import { ausMeldung, istFernabsatz, istZurueckgestellt, mitZusatz, zusatzHindernis } from "./regeln";

const pos = (text: string, netto: number, menge = 1): Position => ({ text, menge, einheit: "Stk", einzel_netto_cent: netto, mwst_satz: 19 });

describe("mitZusatz", () => {
  it("hängt die Positionen an und addiert die Summen", () => {
    const { positionen, summe } = mitZusatz([pos("Ölwechsel", 10000)], [[pos("Beläge", 5000, 2)], [pos("Scheiben", 20000)]]);
    expect(positionen.map((p) => p.text)).toEqual(["Ölwechsel", "Beläge", "Scheiben"]);
    expect(summe).toBe(47600);
  });
  it("lässt einen Prozentrabatt im Auftrag nicht auf die neuen Arbeiten wirken", () => {
    const rabatt: Position = { text: "Rabatt", menge: 1, einheit: "", einzel_netto_cent: 0, mwst_satz: 19, rabatt: { prozent: 10 } };
    const auftrag = [pos("Ölwechsel", 10000), rabatt];
    const zusatz = [pos("Beläge", 10000)];
    const { positionen, summe } = mitZusatz(auftrag, [zusatz]);
    expect(summe).toBe(berechne(auftrag).brutto + berechne(zusatz).brutto);
    expect(positionen[1]).toMatchObject({ text: "Rabatt 10 %", rabatt: { betrag_cent: 1000 } });
  });
  it("begrenzt auch einen Rabatt in der Zusatzarbeit auf diese", () => {
    const zusatz: Position[] = [pos("Beläge", 10000), { text: "Rabatt", menge: 1, einheit: "", einzel_netto_cent: 0, mwst_satz: 19, rabatt: { prozent: 50 } }];
    expect(mitZusatz([pos("Ölwechsel", 10000)], [zusatz]).summe).toBe(11900 + 5950);
  });
  it("stellt alte Bruttopositionen um, ohne ihren Preis zu ändern", () => {
    const alt: Position = { text: "Radwechsel", menge: 1, einheit: "Stk", einzel_brutto_cent: 4000, mwst_satz: 19 };
    expect(mitZusatz([alt], [[pos("Beläge", 10000)]]).summe).toBe(4000 + 11900);
  });
});

describe("zusatzHindernis", () => {
  const t = { status: "bestaetigt", auftrag_status: "in_arbeit", auftrag_nummer: "WA-1", auftrag_erteilt_am: "2026-12-22" };
  it("lässt erteilte, laufende Aufträge zu", () => {
    expect(zusatzHindernis(t, false)).toBe("");
    expect(zusatzHindernis({ ...t, status: "ungeplant", auftrag_status: "offen" }, false)).toBe("");
  });
  it("nennt den Grund, wenn es nicht geht", () => {
    expect(zusatzHindernis({ ...t, auftrag_nummer: null }, false)).toMatch(/Werkstattauftrag/);
    expect(zusatzHindernis({ ...t, auftrag_erteilt_am: null }, false)).toMatch(/noch nicht erteilt/);
    expect(zusatzHindernis({ ...t, auftrag_status: "fertig" }, false)).toMatch(/fertig/);
    expect(zusatzHindernis(t, true)).toMatch(/Rechnung/);
    expect(zusatzHindernis({ ...t, status: "erledigt" }, false)).toMatch(/abgeschlossen/);
  });
});

describe("istZurueckgestellt", () => {
  it("behält Abgelehntes, bis es abgehakt ist", () => {
    expect(istZurueckgestellt({ status: "abgelehnt", abgehakt_am: null }, "bestaetigt")).toBe(true);
    expect(istZurueckgestellt({ status: "abgelehnt", abgehakt_am: "2027-01-01" }, "erledigt")).toBe(false);
  });
  it("zählt Unbeantwortetes erst nach dem Termin", () => {
    expect(istZurueckgestellt({ status: "offen", abgehakt_am: null }, "bestaetigt")).toBe(false);
    expect(istZurueckgestellt({ status: "offen", abgehakt_am: null }, "erledigt")).toBe(true);
    expect(istZurueckgestellt({ status: "genehmigt", abgehakt_am: null }, "erledigt")).toBe(false);
    expect(istZurueckgestellt({ status: "zurueckgezogen", abgehakt_am: null }, "erledigt")).toBe(false);
  });
});

describe("ausMeldung", () => {
  it("nimmt kurze Meldungen ganz als Titel", () => {
    expect(ausMeldung("Bremsscheiben hinten unter Mindestmaß")).toEqual({ titel: "Bremsscheiben hinten unter Mindestmaß", beschreibung: "" });
    expect(ausMeldung("Achsmanschette gerissen.")).toEqual({ titel: "Achsmanschette gerissen", beschreibung: "" });
  });
  it("trennt den ersten Satz ab und behält den ganzen Text", () => {
    expect(ausMeldung("Achsmanschette rechts gerissen. Fett tritt aus.")).toEqual({ titel: "Achsmanschette rechts gerissen", beschreibung: "Achsmanschette rechts gerissen. Fett tritt aus." });
  });
  it("kürzt lange Sätze am Wort", () => {
    const { titel } = ausMeldung("Das ist ein sehr langer Satz ohne Punkt der immer weiter geht und deshalb irgendwo am Wortende gekürzt werden muss");
    expect(titel.length).toBeLessThanOrEqual(82);
    expect(titel).toMatch(/\S …$/);
  });
});

describe("istFernabsatz", () => {
  it("nur persönlich in der Werkstatt nicht", () => {
    expect(istFernabsatz("online")).toBe(true);
    expect(istFernabsatz("telefonisch")).toBe(true);
    expect(istFernabsatz("persönlich in der Werkstatt")).toBe(false);
  });
});
