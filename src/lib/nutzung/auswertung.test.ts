import { describe, expect, it } from "vitest";
import { nutzungsBericht, quantil, seitenName } from "./auswertung";
import type { NutzungZeile } from "./regeln";

let n = 0;
function z(teil: Partial<NutzungZeile> & Pick<NutzungZeile, "art" | "pfad">): NutzungZeile {
  n++;
  return {
    am: new Date(Date.parse("2026-12-10T08:00:00Z") + n * 1000).toISOString(),
    sitzung: "s1",
    aufruf: null,
    person: "P-aaaaaa",
    rolle: "buero",
    bereich: "admin",
    ziel: null,
    dauer_ms: null,
    daten: {},
    ...teil,
  };
}

describe("quantil", () => {
  it("liefert Median und 90 %", () => {
    expect(quantil([], 0.5)).toBeNull();
    expect(quantil([5, 1, 3], 0.5)).toBe(3);
    expect(quantil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(9);
  });
});

describe("nutzungsBericht", () => {
  const zeilen: NutzungZeile[] = [
    z({ art: "seite", pfad: "/admin", aufruf: "a1", daten: { laden_ms: 900, breite: "rechner", installiert: false, erste: true } }),
    z({ art: "klick", pfad: "/admin", aufruf: "a1", ziel: "link (menü): Kunden → /admin/kunden" }),
    z({ art: "verlassen", pfad: "/admin", aufruf: "a1", dauer_ms: 4000 }),
    z({ art: "verlassen", pfad: "/admin", aufruf: "a1", dauer_ms: 2000 }),
    z({ art: "seite", pfad: "/admin/kunden", aufruf: "a2", daten: { von: "/admin", laden_ms: 3000 } }),
    z({ art: "eingabe", pfad: "/admin/kunden", aufruf: "a2", ziel: "name", daten: { formular: true } }),
    z({ art: "tot", pfad: "/admin/kunden", aufruf: "a2", ziel: "td Spalte Name" }),
    z({ art: "seite", pfad: "/admin/kunden/neu", aufruf: "a3", daten: { von: "/admin/kunden", laden_ms: 400 } }),
    z({ art: "eingabe", pfad: "/admin/kunden/neu", aufruf: "a3", ziel: "name", daten: { formular: true } }),
    z({ art: "aktion", pfad: "/admin/kunden/neu", aufruf: "a3", ziel: "name, telefon", dauer_ms: 300, daten: { ergebnis: "fehler", meldung: "Bitte Name angeben." } }),
    z({ art: "aktion", pfad: "/admin/kunden/neu", aufruf: "a3", ziel: "name, telefon", dauer_ms: 500, daten: { ergebnis: "weiter" } }),
    z({ art: "fehler", pfad: "/admin/kunden/neu", aufruf: "a3", ziel: "x is undefined" }),
    z({ art: "seite", pfad: "/team", aufruf: "b1", sitzung: "s2", person: "P-bbbbbb", rolle: "mitarbeiter", bereich: "team", daten: { breite: "handy", installiert: true } }),
  ];
  const b = nutzungsBericht(zeilen);

  it("zählt den Überblick je Bereich, Rolle und Gerät", () => {
    expect(b.ueberblick).toMatchObject({ ereignisse: 13, sitzungen: 2, personen: 2, seitenaufrufe: 4, tage_mit_nutzung: 1 });
    expect(b.ueberblick.je_bereich.admin).toEqual({ aufrufe: 3, sitzungen: 1, personen: 1 });
    expect(b.ueberblick.je_bereich.team).toEqual({ aufrufe: 1, sitzungen: 1, personen: 1 });
    expect(b.ueberblick.je_rolle).toEqual({ buero: 3, mitarbeiter: 1 });
    expect(b.ueberblick.geraete).toEqual({ rechner: 1, handy: 1 });
    expect(b.ueberblick.als_app_installiert_anteil).toBe(0.5);
  });

  it("rechnet Seiten mit Verweildauer je Aufruf und Ladezeiten", () => {
    const start = b.seiten.find((s) => s.pfad === "/admin")!;
    // Die erste Seite einer Sitzung ist der App-Start, nicht ein Seitenwechsel
    expect(start).toMatchObject({ aufrufe: 1, verweil_median_s: 6, laden_median_ms: null, start_median_ms: 900, klicks: 1 });
    expect(b.ueberblick.app_start).toEqual({ anzahl: 1, median_ms: 900, p90_ms: 900 });
    expect(b.seiten.find((s) => s.pfad === "/admin/kunden")).toMatchObject({ langsam_ueber_2s: 1, tote_klicks: 1 });
  });

  it("findet Wege, Einstiege, Klicks und Tippen ins Leere", () => {
    expect(b.wege).toEqual(
      expect.arrayContaining([
        { von: "/admin", nach: "/admin/kunden", anzahl: 1 },
        { von: "/admin/kunden", nach: "/admin/kunden/neu", anzahl: 1 },
      ]),
    );
    expect(b.einstiege.map((e) => e.wert)).toEqual(["/admin", "/team"]);
    expect(b.klicks[0]).toEqual({ pfad: "/admin", ziel: "link (menü): Kunden → /admin/kunden", anzahl: 1, personen: 1 });
    expect(b.tote_klicks).toEqual([{ pfad: "/admin/kunden", ziel: "td Spalte Name", anzahl: 1 }]);
  });

  it("wertet Server Actions und begonnene, nicht abgeschickte Formulare aus", () => {
    expect(b.aktionen).toEqual([
      {
        pfad: "/admin/kunden/neu",
        formular: "name, telefon",
        anzahl: 2,
        ok: 0,
        fehler: 1,
        weiter: 1,
        systemfehler: 0,
        dauer_median_ms: 300,
        dauer_p90_ms: 500,
        bis_seite_median_ms: null,
        bis_seite_p90_ms: null,
        meldungen: [{ wert: "Bitte Name angeben.", anzahl: 1 }],
      },
    ]);
    // Auf /admin/kunden wurde getippt und nichts abgeschickt, auf /admin/kunden/neu schon
    expect(b.begonnen_nicht_abgeschickt).toEqual([{ pfad: "/admin/kunden", begonnen: 1, ohne_absenden: 1, anteil: 1, erste_felder: [{ wert: "name", anzahl: 1 }] }]);
    expect(b.fehler_im_browser).toEqual([{ pfad: "/admin/kunden/neu", meldung: "x is undefined", anzahl: 1 }]);
  });

  it("verteilt auf Berliner Stunden und Wochentage und fasst Personen zusammen", () => {
    // 08:00 UTC im Dezember = 09:00 in Berlin, 10.12.2026 ist ein Donnerstag
    expect(b.zeiten.je_stunde[9]).toBe(4);
    expect(b.zeiten.je_wochentag.Do).toBe(4);
    expect(b.personen[0]).toMatchObject({ person: "P-aaaaaa", rolle: "buero", aufrufe: 3, aktionen: 2, bereiche: ["admin"] });
  });

  it("zählt Seiten mit abgeschickten Formularen", () => {
    expect(b.formularseiten).toEqual([{ pfad: "/admin/kunden/neu", aufrufe: 1, abgeschickt: 1, begonnen_nicht_abgeschickt: 0, nur_angesehen: 0 }]);
  });

  it("kommt mit leeren Daten aus", () => {
    const leer = nutzungsBericht([]);
    expect(leer.ueberblick.ereignisse).toBe(0);
    expect(leer.seiten).toEqual([]);
    expect(leer.ueberblick.als_app_installiert_anteil).toBeNull();
  });
});

describe("seitenName", () => {
  it("lässt Parameter weg, die nur einen Wert tragen, und behält Steuerwerte und Suchen", () => {
    expect(seitenName("/admin/kalender?woche=…")).toBe("/admin/kalender");
    expect(seitenName("/admin/termine/neu?datum=…&kal=…&uhrzeit=…")).toBe("/admin/termine/neu");
    expect(seitenName("/admin/termine/[id]?kal=…")).toBe("/admin/termine/[id]");
    expect(seitenName("/admin/kunden?q=…&seite=[n]")).toBe("/admin/kunden?q=…");
    expect(seitenName("/admin/mitarbeiter?ansicht=urlaub&woche=…")).toBe("/admin/mitarbeiter?ansicht=urlaub");
    expect(seitenName("/admin")).toBe("/admin");
  });
});

describe("nutzungsBericht: Ladezeiten, Formulare, Reihenfolge", () => {
  const s = "s9";
  const zeilen: NutzungZeile[] = [
    z({ sitzung: s, art: "seite", pfad: "/admin/kalender?woche=…", aufruf: "k1", daten: { durch: "start", erste: true, laden_ms: 2000 } }),
    z({ sitzung: s, art: "klick", pfad: "/admin/kalender?woche=…", aufruf: "k1", ziel: "link: Neuer Termin → /admin/termine/neu?datum=…&uhrzeit=…" }),
    // Formular geöffnet, nur angesehen, weiter zum Wochenplan
    z({ sitzung: s, art: "seite", pfad: "/admin/termine/neu?datum=…&uhrzeit=…", aufruf: "n1", daten: { von: "/admin/kalender?woche=…", durch: "link", laden_ms: 300 } }),
    z({ sitzung: s, art: "seite", pfad: "/admin/mitarbeiter", aufruf: "m1", daten: { von: "/admin/termine/neu?datum=…", durch: "link", nicht_fertig: true, gewartet_ms: 4000 } }),
    z({ sitzung: s, art: "seite", pfad: "/admin/termine/neu", aufruf: "n2", daten: { von: "/admin/mitarbeiter", durch: "link", laden_ms: 100 } }),
    // Aktion steht (Serverzeit) vor ihrer Seite und vor dem Schalter-Klick: Sie zählt trotzdem
    z({ sitzung: s, art: "aktion", pfad: "/admin/termine/neu", aufruf: "n3", ziel: "name", dauer_ms: 1700, daten: { ergebnis: "weiter" } }),
    z({ sitzung: s, art: "seite", pfad: "/admin/termine/neu", aufruf: "n3", daten: { von: "/admin/termine/neu", durch: "link", laden_ms: 100 } }),
    z({ sitzung: s, art: "klick", pfad: "/admin/termine/neu", aufruf: "n2", ziel: "schalter: Radwechsel", daten: { formular: true } }),
    // Nach dem Absenden: Die Ladezeit der Terminseite gehört der Aktion
    z({ sitzung: s, art: "seite", pfad: "/admin/termine/[id]?kal=…", aufruf: "t1", daten: { von: "/admin/termine/neu", durch: "formular", laden_ms: 2600 } }),
  ];
  const b = nutzungsBericht(zeilen);

  it("fasst Seiten mit und ohne Wertparameter zusammen, auch in Klickzielen", () => {
    expect(b.seiten.find((x) => x.pfad === "/admin/termine/neu")?.aufrufe).toBe(3);
    expect(b.seiten.some((x) => x.pfad.includes("?"))).toBe(false);
    expect(b.klicks[0].ziel).toBe("link: Neuer Termin → /admin/termine/neu");
  });

  it("trennt App-Start, Seitenwechsel und Wartezeit nach dem Absenden", () => {
    const kalender = b.seiten.find((x) => x.pfad === "/admin/kalender")!;
    expect(kalender).toMatchObject({ start_median_ms: 2000, laden_median_ms: null });
    expect(b.seiten.find((x) => x.pfad === "/admin/termine/[id]")).toMatchObject({ laden_median_ms: null, langsam_ueber_2s: 0 });
    expect(b.aktionen[0]).toMatchObject({ pfad: "/admin/termine/neu", dauer_median_ms: 1700, bis_seite_median_ms: 2600 });
  });

  it("zählt Seiten, die vor dem Fertigladen verlassen wurden, als langsam", () => {
    expect(b.seiten.find((x) => x.pfad === "/admin/mitarbeiter")?.vor_fertig_verlassen).toBe(1);
    expect(b.langsame_seiten.map((x) => x.pfad)).toEqual(["/admin/mitarbeiter"]);
  });

  it("erkennt Formulare, die nur angesehen oder per Schalter begonnen und nicht abgeschickt wurden", () => {
    expect(b.formularseiten).toEqual([{ pfad: "/admin/termine/neu", aufrufe: 3, abgeschickt: 1, begonnen_nicht_abgeschickt: 1, nur_angesehen: 1 }]);
    expect(b.begonnen_nicht_abgeschickt).toEqual([{ pfad: "/admin/termine/neu", begonnen: 1, ohne_absenden: 1, anteil: 1, erste_felder: [] }]);
  });
});

describe("nutzungsBericht: Messfehler", () => {
  it("zählt Ladezeiten aus dem Hintergrund, Doppeltippen in Textfelder und Suchfelder nicht", () => {
    const b = nutzungsBericht([
      z({ sitzung: "h1", art: "seite", pfad: "/team", aufruf: "h1", bereich: "team", daten: { durch: "start", erste: true, laden_ms: 2_129_093 } }),
      z({ sitzung: "h2", art: "seite", pfad: "/team", aufruf: "h2", bereich: "team", daten: { durch: "start", erste: true, laden_ms: 2000 } }),
      z({ sitzung: "h2", art: "tot", pfad: "/team", aufruf: "h2", bereich: "team", ziel: "input in Positionen" }),
      z({ sitzung: "h2", art: "seite", pfad: "/admin/rechnungen/neu", aufruf: "h3", daten: { durch: "link", laden_ms: 500 } }),
      z({ sitzung: "h2", art: "eingabe", pfad: "/admin/rechnungen/neu", aufruf: "h3", ziel: "Kunde suchen" }),
    ]);
    expect(b.ueberblick.app_start).toEqual({ anzahl: 1, median_ms: 2000, p90_ms: 2000 });
    expect(b.tote_klicks).toEqual([]);
    expect(b.begonnen_nicht_abgeschickt).toEqual([]);
  });
});
