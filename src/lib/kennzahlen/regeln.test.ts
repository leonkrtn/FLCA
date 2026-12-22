import { describe, expect, it } from "vitest";
import { anfragen, auslastung, auslastungZeitraum, umsatzAm, kostenvoranschlaege, monateBis, offenePosten, quote, termineErgebnis, umsatz, veraenderung, type RechnungZeile, type TerminZeile } from "./regeln";

const r = (x: Partial<RechnungZeile>): RechnungZeile => ({
  status: "gestellt",
  storno_zu: null,
  rechnungsdatum: "2026-12-05",
  faellig_am: null,
  summe_netto_cent: 10000,
  summe_brutto_cent: 11900,
  bereits_bezahlt_cent: 0,
  ...x,
});

const t = (x: Partial<TerminZeile>): TerminZeile => ({ status: "erledigt", quelle: "website", angelegt: "2026-12-01", tag: "2026-12-07", minuten: 60, bestaetigt: true, ...x });

describe("Umsatz", () => {
  it("netto nach Rechnungsdatum, ohne Entwürfe und andere Monate", () => {
    const u = umsatz([r({}), r({ status: "bezahlt", summe_netto_cent: 5000 }), r({ status: "entwurf" }), r({ rechnungsdatum: "2026-11-30" })], "2026-12");
    expect(u).toEqual({ nettoCent: 15000, anzahl: 2, schnittCent: 7500 });
  });

  it("Storno hebt das Original auf und zählt nicht als Rechnung", () => {
    const u = umsatz([r({ status: "storniert" }), r({ storno_zu: "x", summe_netto_cent: -10000 }), r({ summe_netto_cent: 8000 })], "2026-12");
    expect(u.nettoCent).toBe(8000);
    expect(u.anzahl).toBe(1);
  });
});

describe("Offene Posten", () => {
  it("nach Alter ab Fälligkeit, Bezahltes und Erstattungen nicht", () => {
    const p = offenePosten(
      [
        r({ faellig_am: "2026-12-30" }),
        r({ faellig_am: "2026-12-01" }),
        r({ faellig_am: "2026-10-01", bereits_bezahlt_cent: 1900 }),
        r({ status: "bezahlt" }),
        r({ storno_zu: "x", summe_brutto_cent: -11900 }),
        r({ summe_brutto_cent: 5000, bereits_bezahlt_cent: 8000 }),
      ],
      "2026-12-21",
    );
    expect(p.nicht_faellig).toEqual({ cent: 11900, anzahl: 1 });
    expect(p.bis30).toEqual({ cent: 11900, anzahl: 1 });
    expect(p.bis60.anzahl).toBe(0);
    expect(p.ueber60).toEqual({ cent: 10000, anzahl: 1 });
  });
});

describe("Anfragen und Termine", () => {
  it("Quote ohne offene Anfragen, angenommen auch wenn später abgesagt", () => {
    const a = anfragen(
      [
        t({}),
        t({ status: "storniert", bestaetigt: true }),
        t({ status: "abgelehnt", bestaetigt: false }),
        t({ status: "angefragt", bestaetigt: false }),
        t({ quelle: "admin" }),
        t({ angelegt: "2026-11-30" }),
      ],
      "2026-12",
    );
    expect(a).toEqual({ gesamt: 4, angenommen: 2, abgelehnt: 1, offen: 1, quote: 67 });
  });

  it("nicht erschienen im Verhältnis zu erledigt", () => {
    expect(termineErgebnis([t({}), t({}), t({}), t({ status: "nicht_erschienen" })], "2026-12")).toEqual({ erledigt: 3, nichtErschienen: 1, ausfallQuote: 25 });
  });

  it("Kostenvoranschläge: Quote nur aus beantworteten", () => {
    const k = kostenvoranschlaege(
      [
        { status: "angenommen", abgeschlossen: "2026-12-02" },
        { status: "abgelehnt", abgeschlossen: "2026-12-03" },
        { status: "offen", abgeschlossen: "2026-12-04" },
        { status: "entwurf", abgeschlossen: null },
        { status: "angenommen", abgeschlossen: "2026-11-02" },
      ],
      "2026-12",
    );
    expect(k).toEqual({ gesamt: 3, angenommen: 1, abgelehnt: 1, offen: 1, quote: 50 });
  });
});

it("Umsatz eines Tages zählt Stornos negativ und Entwürfe nicht", () => {
  const r = (status: string, summe_netto_cent: number, rechnungsdatum = "2026-12-22") => ({ status, rechnungsdatum, summe_netto_cent });
  expect(umsatzAm([r("gestellt", 10000), r("bezahlt", 5000), r("gestellt", -5000), r("entwurf", 900), r("gestellt", 700, "2026-12-21")], "2026-12-22")).toBe(10000);
});

describe("Auslastung", () => {
  const zeiten = { "1": [["08:00", "12:00"], ["13:00", "17:00"]] as [string, string][] };

  it("Öffnungszeit je Wochentag mal Plätze", () => {
    // Dezember 2026 hat vier Montage (7., 14., 21., 28.): 4 × 8 Std. × 2 Plätze
    const a = auslastung([t({ minuten: 480 }), t({ status: "storniert", minuten: 480 }), t({ tag: "2026-11-30", minuten: 480 })], "2026-12", zeiten, 2);
    expect(a.moeglichMin).toBe(4 * 480 * 2);
    expect(a.belegtMin).toBe(480);
    expect(a.quote).toBe(Math.round((480 / 3840) * 100));
  });

  it("ein einzelner Tag, wie im Dashboard", () => {
    expect(auslastungZeitraum([{ status: "bestaetigt", tag: "2026-12-07", minuten: 120 }, { status: "angefragt", tag: "2026-12-07", minuten: 60 }], "2026-12-07", "2026-12-08", zeiten, 1)).toEqual({ belegtMin: 120, moeglichMin: 480, quote: 25 });
    expect(auslastungZeitraum([], "2026-12-08", "2026-12-09", zeiten, 1).quote).toBeNull();
  });

  it("laufender Monat nur bis heute", () => {
    expect(auslastung([], "2026-12", zeiten, 1, "2026-12-08").moeglichMin).toBe(480);
  });
});

describe("Hilfen", () => {
  it("Monate, Quote, Veränderung", () => {
    expect(monateBis("2027-02", 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(quote(1, 0)).toBeNull();
    expect(veraenderung(110, 100)).toBe(10);
    expect(veraenderung(5, 0)).toBeNull();
  });
});
