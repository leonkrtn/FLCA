import { describe, expect, it } from "vitest";
import { naechsterSchritt, type SchrittTermin } from "./termin-schritt";

const lage = { tag: "2026-12-22", heute: "2026-12-22", rechnung: null, zusatzEntwurf: 0, zusatzOffen: 0, mitRechnungen: true } as const;
const t = (x: Partial<SchrittTermin> = {}): SchrittTermin => ({ status: "bestaetigt", auftrag_status: "offen", ...x });
const erteilt = { auftrag_nummer: "WA-1", auftrag_erteilt_am: "2026-12-22T07:00:00Z" };
const art = (x: Partial<SchrittTermin>, l: Partial<Parameters<typeof naechsterSchritt>[1]> = {}) => naechsterSchritt(t(x), { ...lage, ...l })?.art;

describe("naechsterSchritt", () => {
  it("beantwortet Anfragen und plant Aufträge ein", () => {
    expect(art({ status: "angefragt" })).toBe("anfrage");
    expect(art({ status: "ungeplant" })).toBe("einplanen");
    expect(art({ status: "ungeplant", auftrag_nummer: "WA-1", auftrag_gesendet_am: "2026-12-20T07:00:00Z" })).toBeNull();
  });
  it("führt am Tag selbst vom Auftrag in die Werkstatt", () => {
    expect(art({})).toBe("auftrag");
    expect(art({ auftrag_nummer: "WA-1" })).toBe("auftrag");
    expect(naechsterSchritt(t(erteilt), lage)).toMatchObject({ art: null, titel: "Heute in der Werkstatt" });
    expect(naechsterSchritt(t({ ...erteilt, auftrag_status: "in_arbeit" }), lage)).toMatchObject({ art: null, titel: "In Arbeit" });
  });
  it("drängt vor dem Termin zu nichts und erinnert danach ans Abschließen", () => {
    expect(art({}, { tag: "2026-12-23" })).toBeNull();
    expect(art({}, { tag: "2026-12-21" })).toBe("abschliessen");
  });
  it("geht nach „fertig“ über Abholzeit und Rechnung zum Abschluss", () => {
    const fertig = { ...erteilt, auftrag_status: "fertig" as const };
    const abholung_am = "2026-12-22T15:00:00Z";
    expect(art(fertig)).toBe("abholung");
    expect(art({ ...fertig, abholung_am })).toBe("rechnung");
    expect(art({ ...fertig, abholung_am }, { rechnung: "entwurf" })).toBe("rechnung_stellen");
    expect(art({ ...fertig, abholung_am }, { rechnung: "gestellt" })).toBe("abschliessen");
    expect(art({ ...fertig, abholung_am }, { mitRechnungen: false })).toBe("abschliessen");
  });
  it("stellt Mehrkosten und nicht verschickte Zusatzarbeiten voran", () => {
    expect(naechsterSchritt(t({ ...erteilt, auftrag_kostengrenze_cent: 10000, auftrag_summe_brutto_cent: 15000 }), lage)?.titel).toBe("Mehrkosten klären");
    expect(art({ ...erteilt, auftrag_status: "fertig" }, { zusatzEntwurf: 1 })).toBe("zusatz");
    expect(naechsterSchritt(t({ ...erteilt, auftrag_status: "in_arbeit" }), { ...lage, zusatzOffen: 1 })?.titel).toBe("Wartet auf den Kunden");
  });
  it("kennt nach dem Abschluss nur noch die Rechnung", () => {
    expect(art({ status: "erledigt" })).toBe("rechnung");
    expect(art({ status: "erledigt" }, { rechnung: "gestellt" })).toBe("zahlung");
    expect(naechsterSchritt(t({ status: "erledigt" }), { ...lage, rechnung: "bezahlt" })).toBeNull();
    expect(naechsterSchritt(t({ status: "storniert" }), lage)).toBeNull();
  });
});
