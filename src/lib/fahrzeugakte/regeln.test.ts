import { describe, expect, it } from "vitest";
import type { Position } from "../rechnung/berechnung";
import { type AkteRechnung, type AkteTermin, anstehend, arbeitenAus, gehoertZu, gesamtkosten, historie, istTeil, kmAktuell, kmImJahr, kmVerlauf, mangelStand } from "./regeln";

const pos = (a: Partial<Position>): Position => ({ text: "Bremsbelag", menge: 1, einheit: "Stk", einzel_netto_cent: 10000, mwst_satz: 19, ...a });
const termin = (a: Partial<AkteTermin>): AkteTermin => ({ id: "t1", status: "erledigt", beginn: "2026-05-04T08:00:00Z", tag: "2026-05-04", leistung_name: "Ölwechsel", km_stand: 50000, auftrag_positionen: [], ...a });
const rechnung = (a: Partial<AkteRechnung>): AkteRechnung => ({ id: "r1", nummer: "RE-1", status: "bezahlt", storno_zu: null, termin_id: "t1", rechnungsdatum: "2026-05-05", leistungsdatum: "2026-05-04", summe_brutto_cent: 11900, positionen: [pos({})], fahrzeug: { kennzeichen: "OF-AB 1" }, ...a });

describe("historie", () => {
  it("führt Besuch und Rechnung zu einem Eintrag zusammen", () => {
    const [e, ...rest] = historie([termin({})], [rechnung({})], []);
    expect(rest).toHaveLength(0);
    expect(e).toMatchObject({ art: "besuch", tag: "2026-05-04", km: 50000, cent: 11900, rechnungen: [{ nummer: "RE-1" }] });
  });
  it("zählt nach einer Korrektur nur die gültige Fassung", () => {
    const liste = historie([termin({})], [rechnung({ status: "storniert" }), rechnung({ id: "s", storno_zu: "r1", summe_brutto_cent: -11900, status: "gestellt" }), rechnung({ id: "r2", nummer: "RE-1.1", summe_brutto_cent: 9000 })], []);
    expect(liste).toHaveLength(1);
    expect(gesamtkosten(liste)).toBe(9000);
  });
  it("nimmt ohne Rechnung die Positionen des Auftrags und lässt die Kosten offen", () => {
    const [e] = historie([termin({ auftrag_positionen: [pos({ text: "Filter" })] })], [rechnung({ status: "entwurf" })], []);
    expect(e.arbeiten[0].text).toBe("Filter");
    expect(e.cent).toBeNull();
  });
  it("zeigt Rechnungen ohne Termin und frühere, jüngste zuerst, und lässt offene Termine weg", () => {
    const liste = historie(
      [termin({ status: "bestaetigt" })],
      [rechnung({ termin_id: null, leistungsdatum: "2026-08-01" })],
      [{ id: "a", nummer: "0055", rechnungsdatum: "2024-01-02", leistungsdatum: null, km_stand: 30000, endbetrag_cent: 5000, steuer: "kleinunternehmer", positionen: [{ text: "Radwechsel", menge: "1", summe_cent: 5000 }] }],
    );
    expect(liste.map((e) => [e.art, e.tag])).toEqual([["rechnung", "2026-08-01"], ["frueher", "2024-01-02"]]);
    expect(gesamtkosten(liste)).toBe(16900);
  });
});

describe("gehoertZu", () => {
  it("geht über den Termin, sonst über das Kennzeichen", () => {
    expect(gehoertZu({ termin_id: "t1", fahrzeug: null }, new Set(["t1"]), "OF-AB 1")).toBe(true);
    // Der Termin entscheidet: ein anderes Auto desselben Kunden bleibt draußen, auch mit falschem Kennzeichen auf dem Beleg
    expect(gehoertZu({ termin_id: "t2", fahrzeug: { kennzeichen: "OF-AB 1" } }, new Set(["t1"]), "OF-AB 1")).toBe(false);
    expect(gehoertZu({ termin_id: null, fahrzeug: { kennzeichen: "of ab1" } }, new Set(), "OF-AB 1")).toBe(true);
    expect(gehoertZu({ termin_id: null, fahrzeug: {} }, new Set(), "")).toBe(false);
  });
});

describe("Arbeiten und Teile", () => {
  it("trennt Teile von Lohn, Leistungen und Rabatt", () => {
    expect(istTeil(pos({}))).toBe(true);
    expect(istTeil(pos({ einheit: "Std" }))).toBe(false);
    expect(istTeil(pos({ artikel_id: "x" }))).toBe(false);
    expect(istTeil(pos({ text: "Ölwechsel", einheit: "Pauschal" }))).toBe(false);
    expect(istTeil(pos({ artikel_id: "x", ek_cent: 500 }))).toBe(true);
    expect(istTeil(pos({ rabatt: { prozent: 10 } }))).toBe(false);
  });
  it("rechnet Zeilen brutto", () => {
    expect(arbeitenAus([pos({ menge: 2 })])[0]).toMatchObject({ menge: "2 Stk", cent: 23800, teil: true });
  });
});

describe("Kilometer", () => {
  it("sortiert, fasst Tage zusammen und markiert Rückgänge", () => {
    const p = kmVerlauf([{ tag: "2026-01-01", km: 50000 }, { tag: "2025-01-01", km: 40000 }, { tag: "2026-01-01", km: 50010 }, { tag: "2026-06-01", km: 5200 }, { tag: "2026-07-01", km: null }]);
    expect(p).toEqual([
      { tag: "2025-01-01", km: 40000, auffaellig: false },
      { tag: "2026-01-01", km: 50010, auffaellig: false },
      { tag: "2026-06-01", km: 5200, auffaellig: true },
    ]);
    expect(kmImJahr(p)).toBeNull();
    expect(kmImJahr(p.slice(0, 2))).toBe(10000);
    expect(kmImJahr(kmVerlauf([{ tag: "2026-01-01", km: 1000 }, { tag: "2026-02-01", km: 2000 }]))).toBeNull();
  });
});

describe("kmAktuell", () => {
  const p = kmVerlauf([{ tag: "2026-01-01", km: 50000 }]);
  it("nimmt den eingetragenen Stand nur, wenn er höher ist als alles Erfasste", () => {
    expect(kmAktuell(p, 52000)).toEqual({ km: 52000, tag: null });
    expect(kmAktuell(p, 50000)).toEqual({ km: 50000, tag: "2026-01-01" });
    expect(kmAktuell(p, null)).toEqual({ km: 50000, tag: "2026-01-01" });
    expect(kmAktuell([], 1200)).toEqual({ km: 1200, tag: null });
    expect(kmAktuell([], null)).toBeNull();
  });
});

describe("anstehend", () => {
  it("nennt HU und Service mit Fälligkeit", () => {
    const l = anstehend({ hu: "2026-11", letzterBesuch: "2026-06-10", serviceMonate: 12, heute: "2026-12-22" });
    expect(l).toEqual([
      { text: "HU abgelaufen seit 11/2026", tag: "2026-11-01", faellig: true },
      { text: "Service, geschätzt 12 Monate nach dem letzten Besuch", tag: "2027-06-10", faellig: false },
    ]);
    expect(anstehend({ hu: "", letzterBesuch: null, serviceMonate: 12, heute: "2026-12-22" })).toEqual([]);
  });
});

it("mangelStand", () => {
  expect(mangelStand({ status: "genehmigt", abgehakt_am: null }, false, "erledigt")).toBe("behoben");
  expect(mangelStand({ status: "genehmigt", abgehakt_am: null }, false, "bestaetigt")).toBe("beauftragt");
  expect(mangelStand({ status: "abgelehnt", abgehakt_am: null }, true, "erledigt")).toBe("zurückgestellt");
  expect(mangelStand({ status: "abgelehnt", abgehakt_am: "x" }, false, "erledigt")).toBe("erledigt");
});
