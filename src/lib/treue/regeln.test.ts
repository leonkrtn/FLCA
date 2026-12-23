import { describe, expect, it } from "vitest";
import { berechne } from "../rechnung/berechnung";
import { besucheZaehlen, codeAus, naechsteStufe, punkteFuerBetrag, punkteStand, STUFEN_STANDARD, stufeFuer, treueHinweis, treueRabattZeile } from "./regeln";

const t = (status: string, beginn: string) => ({ status, beginn });

describe("Besuche und Stufen", () => {
  it("zählt nur erledigte Termine seit dem Konto", () => {
    const termine = [t("erledigt", "2026-01-10T09:00:00Z"), t("erledigt", "2026-12-01T09:00:00Z"), t("bestaetigt", "2026-12-20T09:00:00Z"), t("storniert", "2026-12-05T09:00:00Z")];
    expect(besucheZaehlen(termine, "2026-11-01T00:00:00Z")).toBe(1);
    expect(besucheZaehlen(termine, null)).toBe(0);
  });

  it("nicht erschienen setzt auf 0, danach geht es weiter", () => {
    const termine = [t("erledigt", "2026-01-01T09:00:00Z"), t("erledigt", "2026-02-01T09:00:00Z"), t("nicht_erschienen", "2026-03-01T09:00:00Z"), t("erledigt", "2026-04-01T09:00:00Z")];
    expect(besucheZaehlen(termine, "2025-01-01T00:00:00Z")).toBe(1);
  });

  it("Stufe ab 3, 5 und 10 Besuchen", () => {
    expect(stufeFuer(2, STUFEN_STANDARD)).toBeNull();
    expect(stufeFuer(3, STUFEN_STANDARD)?.ohneAnzahlung).toBe(true);
    expect(stufeFuer(7, STUFEN_STANDARD)?.rabattProzent).toBe(5);
    expect(stufeFuer(12, STUFEN_STANDARD)?.rabattProzent).toBe(10);
    expect(naechsteStufe(1, STUFEN_STANDARD)).toEqual({ stufe: STUFEN_STANDARD[0], fehlen: 2 });
    expect(naechsteStufe(10, STUFEN_STANDARD)).toBeNull();
  });
});

describe("Punkte", () => {
  it("je vollem Euro", () => {
    expect(punkteFuerBetrag(38999, 1)).toBe(389);
    expect(punkteFuerBetrag(-5000, 1)).toBe(0);
    expect(punkteFuerBetrag(10000, 2)).toBe(200);
  });

  it("Einlösen verbraucht die ältesten Punkte, Rest verfällt nach drei Jahren", () => {
    const b = [
      { punkte: 300, erstellt_am: "2023-01-10T10:00:00Z" },
      { punkte: 200, erstellt_am: "2025-06-01T10:00:00Z" },
      { punkte: -250, erstellt_am: "2025-07-01T10:00:00Z" },
    ];
    // Bis zum Verfall: 250 eingelöst aus dem alten Topf, 50 + 200 übrig
    expect(punkteStand(b, "2025-12-31", 3).stand).toBe(250);
    // Der alte Topf mit 50 Restpunkten verfällt am 10.1.2026
    expect(punkteStand(b, "2026-01-11", 3).stand).toBe(200);
    expect(punkteStand(b, "2025-12-01", 3)).toMatchObject({ baldVerfallend: 50, baldAm: "2026-01-10" });
    // Ohne Verfall bleibt alles
    expect(punkteStand(b, "2030-01-01", 0).stand).toBe(250);
  });

  it("zweimal gleichzeitig eingelöst: Stand unter 0, damit die Rücknahme greift", () => {
    const b = [
      { punkte: 100, erstellt_am: "2026-01-10T10:00:00Z" },
      { punkte: -100, erstellt_am: "2026-02-01T10:00:00.100Z" },
      { punkte: -100, erstellt_am: "2026-02-01T10:00:00.110Z" },
    ];
    expect(punkteStand(b, "2026-02-01", 3).stand).toBe(-100);
  });

  it("Zahlung zurückgenommen und wieder gebucht, nachdem eingelöst wurde: keine geschenkten Punkte", () => {
    const b = [100, -100, -100, 100].map((punkte, i) => ({ punkte, erstellt_am: `2026-01-1${i}T10:00:00Z` }));
    expect(punkteStand(b, "2026-02-01", 3).stand).toBe(0);
  });

  it("Storno einer Rechnung, deren Punkte schon verfallen sind, macht keine Schulden", () => {
    const b = [
      { punkte: 100, erstellt_am: "2022-01-10T10:00:00Z" },
      { punkte: -100, erstellt_am: "2026-01-10T10:00:00Z" },
      { punkte: 40, erstellt_am: "2026-02-10T10:00:00Z" },
    ];
    expect(punkteStand(b, "2026-03-01", 3).stand).toBe(40);
  });
});

describe("Treuerabatt", () => {
  const leistungen = new Set(["radwechsel"]);
  const pos = [
    { text: "Radwechsel", menge: 1, einheit: "Stk", einzel_netto_cent: 3361.34, mwst_satz: 19, artikel_id: "radwechsel" },
    { text: "Arbeitslohn", menge: 2, einheit: "Std", einzel_netto_cent: 7500, mwst_satz: 19, lohnart: "Mechanik" },
    { text: "Bremsscheibe", menge: 2, einheit: "Stk", einzel_netto_cent: 5000, mwst_satz: 19, ek_cent: 3800 },
    { text: "Ölwechsel (Angebot)", menge: 1, einheit: "Stk", einzel_netto_cent: 4000, mwst_satz: 19, artikel_id: "radwechsel", angebot: "Winteraktion" },
  ];

  it("nur auf Arbeitslohn, nicht auf Teile und Angebote", () => {
    const z = treueRabattZeile(pos, 5, "Stammkunde Silber", leistungen)!;
    // (3361 + 15000) × 5 % = 918
    expect(z.rabatt.betrag_cent).toBe(918);
    const s = berechne([...pos, z]);
    expect(s.rabatt).toBe(918);
  });

  it("ohne Prozent oder ohne Arbeitslohn keine Zeile", () => {
    expect(treueRabattZeile(pos, 0, "x", leistungen)).toBeNull();
    expect(treueRabattZeile([pos[2]], 10, "x", leistungen)).toBeNull();
  });

  it("Satz für die Rechnung", () => {
    expect(treueHinweis({ punkte: 245, stand: 1230, stufe: STUFEN_STANDARD[1] })).toBe(
      "Mit dieser Rechnung sammeln Sie 245 Punkte, sobald sie bezahlt ist. Ihr Punktestand: 1.230 Punkte. Ihre Stufe: Stammkunde Silber (5 % auf Arbeitslohn).",
    );
    expect(treueHinweis({ punkte: 0, stand: 0, stufe: null })).toBe("Ihr Punktestand: 0 Punkte.");
  });

  it("Code ohne verwechselbare Zeichen", () => {
    const c = codeAus([0, 1, 2, 3, 4, 5, 6]);
    expect(c).toHaveLength(6);
    expect(c).not.toMatch(/[01IOL]/);
  });
});
