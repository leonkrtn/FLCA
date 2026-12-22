import { describe, expect, it } from "vitest";
import {
  ausfallVon,
  erStand,
  erSummen,
  kontenMitSteuer,
  type FaelligGeraet,
  faelligkeiten,
  geraetStatus,
  gesperrteLeistungen,
  intervallText,
  inventarAusText,
  kapazitaetAm,
  partnerZurAdresse,
  plusIntervall,
  pruefgerecht,
  rechnungsnummerSchluessel,
  stufe,
  ueberbuchte,
  unterweisungOffen,
  vertragStand,
} from "./regeln";

const heute = "2026-12-01";

describe("Intervalle", () => {
  it("rechnet Tage, Wochen, Monate, Jahre", () => {
    expect(plusIntervall("2026-01-31", 1, "monat")).toBe("2026-02-28");
    expect(plusIntervall("2026-12-01", 2, "woche")).toBe("2026-12-15");
    expect(plusIntervall("2024-02-29", 1, "jahr")).toBe("2025-02-28");
    expect(plusIntervall("2026-12-31", 1, "tag")).toBe("2027-01-01");
  });
  it("Text", () => {
    expect(intervallText(1, "jahr")).toBe("jährlich");
    expect(intervallText(4, "jahr")).toBe("alle 4 Jahre");
  });
});

describe("Status", () => {
  it("abgeleitet aus Abgang und Störungen", () => {
    expect(geraetStatus({ abgang_am: null }, [])).toBe("in_betrieb");
    expect(geraetStatus({ abgang_am: null }, [{ art: "schaden" }])).toBe("schaden");
    expect(geraetStatus({ abgang_am: null }, [{ art: "schaden" }, { art: "defekt" }])).toBe("defekt");
    expect(geraetStatus({ abgang_am: "2026-01-01" }, [{ art: "defekt" }])).toBe("ausgemustert");
  });
  it("prüfgerecht nur ohne überfällige Prüfung oder Kalibrierung", () => {
    expect(pruefgerecht([{ art: "pflege", naechste_am: "2026-11-01", aktiv: true }], heute)).toBe(true);
    expect(pruefgerecht([{ art: "pruefung", naechste_am: "2026-11-30", aktiv: true }], heute)).toBe(false);
    expect(pruefgerecht([{ art: "pruefung", naechste_am: "2026-11-30", aktiv: false }], heute)).toBe(true);
    expect(pruefgerecht([{ art: "pruefung", naechste_am: heute, aktiv: true }], heute)).toBe(true);
  });
});

describe("Verträge", () => {
  const basis = { automatische_verlaengerung: true, verlaengerung_monate: 12, kuendigungsfrist_wert: 3, kuendigungsfrist_einheit: "monat" as const, gekuendigt_am: null };
  it("verlängert sich selbst, Kündigung bis drei Monate vorher", () => {
    expect(vertragStand({ ...basis, ende: "2026-06-30" }, heute)).toEqual({ ende: "2027-06-30", kuendigenBis: "2027-03-30", abgelaufen: false });
  });
  it("gekündigt: kein Weiterrücken, nur Ende", () => {
    expect(vertragStand({ ...basis, ende: "2027-06-30", gekuendigt_am: "2026-11-01" }, heute)).toEqual({ ende: "2027-06-30", kuendigenBis: null, abgelaufen: false });
    expect(vertragStand({ ...basis, ende: "2026-06-30", gekuendigt_am: "2026-01-01" }, heute).abgelaufen).toBe(true);
  });
  it("ohne Ende: nichts", () => {
    expect(vertragStand({ ...basis, ende: null }, heute).ende).toBeNull();
  });
});

describe("Ausfälle und Planung", () => {
  const geraete = [
    { id: "b1", ist_arbeitsplatz: true, leistung_ids: [], abgang_am: null },
    { id: "b2", ist_arbeitsplatz: true, leistung_ids: [], abgang_am: null },
    { id: "achs", ist_arbeitsplatz: false, leistung_ids: ["achsvermessung"], abgang_am: null },
    { id: "rdks1", ist_arbeitsplatz: false, leistung_ids: ["rdks"], abgang_am: null },
    { id: "rdks2", ist_arbeitsplatz: false, leistung_ids: ["rdks"], abgang_am: null },
  ];
  it("Schaden zählt nie, Defekt ab Meldung", () => {
    expect(ausfallVon({ geraet_id: "b1", art: "schaden", gemeldet_tag: heute, behoben_tag: null, voraussichtlich_bis: null }, heute)).toBeNull();
    expect(ausfallVon({ geraet_id: "b1", art: "defekt", gemeldet_tag: heute, behoben_tag: null, voraussichtlich_bis: null }, heute)).toEqual({ geraetId: "b1", von: heute, bis: null });
  });
  it("voraussichtlich repariert: bis dahin, abgelaufen mindestens bis heute", () => {
    expect(ausfallVon({ geraet_id: "b1", art: "defekt", gemeldet_tag: "2026-11-20", behoben_tag: null, voraussichtlich_bis: "2026-12-05" }, heute)?.bis).toBe("2026-12-05");
    expect(ausfallVon({ geraet_id: "b1", art: "defekt", gemeldet_tag: "2026-11-20", behoben_tag: null, voraussichtlich_bis: "2026-11-25" }, heute)?.bis).toBe(heute);
  });
  it("behoben: bis zum Vortag", () => {
    expect(ausfallVon({ geraet_id: "b1", art: "defekt", gemeldet_tag: "2026-11-20", behoben_tag: "2026-11-22", voraussichtlich_bis: null }, heute)?.bis).toBe("2026-11-21");
  });
  it("defekte Bühne ist ein Platz weniger, nie unter 0", () => {
    const aus = [{ geraetId: "b1", von: heute, bis: "2026-12-03" }];
    expect(kapazitaetAm(2, geraete, aus, heute)).toBe(1);
    expect(kapazitaetAm(2, geraete, aus, "2026-12-04")).toBe(2);
    expect(kapazitaetAm(1, geraete, [...aus, { geraetId: "b2", von: heute, bis: null }], heute)).toBe(0);
    expect(kapazitaetAm(2, geraete, [{ geraetId: "achs", von: heute, bis: null }], heute)).toBe(2);
  });
  it("Leistung gesperrt erst, wenn alle Geräte dafür defekt sind", () => {
    expect([...gesperrteLeistungen(geraete, [{ geraetId: "achs", von: heute, bis: null }], heute)]).toEqual(["achsvermessung"]);
    expect([...gesperrteLeistungen(geraete, [{ geraetId: "rdks1", von: heute, bis: null }], heute)]).toEqual([]);
    expect([...gesperrteLeistungen(geraete, [{ geraetId: "rdks1", von: heute, bis: null }, { geraetId: "rdks2", von: heute, bis: null }], heute)]).toEqual(["rdks"]);
  });
  it("überbuchte Termine bei weniger Plätzen", () => {
    const h = 3_600_000;
    const termine = [
      { id: "a", beginn: 8 * h, bis: 10 * h, tag: heute },
      { id: "b", beginn: 9 * h, bis: 11 * h, tag: heute },
      { id: "c", beginn: 12 * h, bis: 13 * h, tag: heute },
    ];
    expect([...ueberbuchte(termine, () => 2)]).toEqual([]);
    expect([...ueberbuchte(termine, () => 1)].sort()).toEqual(["a", "b"]);
    expect([...ueberbuchte(termine, () => 0)].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("Fälligkeiten", () => {
  const g: FaelligGeraet = {
    id: "g1",
    name: "Bühne 1",
    inventarnummer: "INV-0001",
    abgang_am: null,
    anschaffungsart: "kauf",
    laufzeit_ende: null,
    kuendigungsfrist_wert: null,
    kuendigungsfrist_einheit: "monat",
    software_stand_am: null,
    update_intervall_wert: null,
    update_intervall_einheit: "monat",
  };
  it("Stufen", () => {
    expect(stufe("2026-11-30", heute, 30)).toBe("ueberfaellig");
    expect(stufe("2026-12-31", heute, 30)).toBe("bald");
    expect(stufe("2027-01-01", heute, 30)).toBe("spaeter");
  });
  it("sortiert, Pflege nur überfällig, ausgemusterte Geräte ohne", () => {
    const f = faelligkeiten(
      {
        geraete: [g, { ...g, id: "g2", abgang_am: "2026-01-01" }, { ...g, id: "g3", anschaffungsart: "leasing", laufzeit_ende: "2027-03-31", kuendigungsfrist_wert: 3 }],
        aufgaben: [
          { id: "a1", geraet_id: "g1", art: "pruefung", name: "UVV", naechste_am: "2026-12-20", aktiv: true },
          { id: "a2", geraet_id: "g1", art: "pflege", name: "Schmieren", naechste_am: heute, aktiv: true },
          { id: "a3", geraet_id: "g1", art: "pflege", name: "Entwässern", naechste_am: "2026-11-28", aktiv: true },
          { id: "a4", geraet_id: "g2", art: "pruefung", name: "UVV", naechste_am: "2026-11-01", aktiv: true },
        ],
        vertraege: [],
      },
      heute,
      30,
    );
    expect(f.map((x) => x.schluessel)).toEqual(["aufgabe:a3:2026-11-28", "aufgabe:a1:2026-12-20", "leasing:g3:2026-12-31"]);
    expect(f[0].stufe).toBe("ueberfaellig");
    expect(f[2].titel).toBe("Kündigungsfrist Leasing");
    expect(f[1].titel).toBe("Prüfung: UVV");
    expect(f[1].detail).toBe("Bühne 1 · INV-0001");
  });
  it("Verträge: Kündigungsfrist statt Ende, wenn er sich verlängert", () => {
    const f = faelligkeiten(
      {
        geraete: [g],
        aufgaben: [],
        vertraege: [
          { id: "v1", typ: "lizenz", bezeichnung: "Diagnose-Abo", geraet_ids: ["g1"], erinnern: true, ende: "2027-01-31", automatische_verlaengerung: true, verlaengerung_monate: 12, kuendigungsfrist_wert: 1, kuendigungsfrist_einheit: "monat", gekuendigt_am: null },
          { id: "v2", typ: "garantie", bezeichnung: "Herstellergarantie", geraet_ids: ["g1"], erinnern: true, ende: "2026-12-15", automatische_verlaengerung: false, verlaengerung_monate: 12, kuendigungsfrist_wert: null, kuendigungsfrist_einheit: "monat", gekuendigt_am: null },
          { id: "v3", typ: "versicherung", bezeichnung: "Aus", geraet_ids: ["g1"], erinnern: false, ende: "2026-12-15", automatische_verlaengerung: false, verlaengerung_monate: 12, kuendigungsfrist_wert: null, kuendigungsfrist_einheit: "monat", gekuendigt_am: null },
        ],
      },
      heute,
      30,
    );
    expect(f.map((x) => [x.art, x.datum])).toEqual([
      ["vertragsende", "2026-12-15"],
      ["kuendigung", "2026-12-31"],
    ]);
  });
  it("Software: ohne Stand sofort, sonst nach Intervall", () => {
    const f = faelligkeiten({ geraete: [{ ...g, update_intervall_wert: 3, software_stand_am: "2026-10-01" }], aufgaben: [], vertraege: [] }, heute, 30);
    expect(f[0]).toMatchObject({ art: "update", datum: "2027-01-01", stufe: "spaeter" });
  });
});

describe("Unterweisung", () => {
  it("offen ohne Nachweis oder abgelaufen", () => {
    expect(unterweisungOffen(undefined, heute)).toBe(true);
    expect(unterweisungOffen({ gueltig_bis: "2026-11-30" }, heute)).toBe(true);
    expect(unterweisungOffen({ gueltig_bis: heute }, heute)).toBe(false);
    expect(unterweisungOffen({ gueltig_bis: null }, heute)).toBe(false);
  });
});

describe("Eingangsrechnungen", () => {
  it("Summen je Steuersatz", () => {
    expect(erSummen([{ netto_cent: 10_000, mwst_satz: 19 }, { netto_cent: 5_005, mwst_satz: 19 }, { netto_cent: 1_000, mwst_satz: 7 }])).toEqual({
      netto: 16_005,
      steuer: 2_921,
      brutto: 18_926,
      jeSatz: [
        { satz: 19, netto: 15_005, steuer: 2_851 },
        { satz: 7, netto: 1_000, steuer: 70 },
      ],
    });
  });
  it("Gutschrift ist nie überfällig", () => {
    expect(erStand({ bezahlt_am: null, faellig_am: "2026-11-01", summe_brutto_cent: -500 }, heute)).toBe("offen");
    expect(erStand({ bezahlt_am: null, faellig_am: "2026-11-01", summe_brutto_cent: 500 }, heute)).toBe("ueberfaellig");
    expect(erStand({ bezahlt_am: "2026-11-02", faellig_am: "2026-11-01", summe_brutto_cent: 500 }, heute)).toBe("bezahlt");
  });
});

describe("Zuordnung und Scan", () => {
  const partner = [
    { id: "p1", email: "service@bosch.de", mail_domain: "", kontakte: [{ email: "Max@Haendler.de" }] },
    { id: "p2", email: "", mail_domain: "hella-gutmann.com", kontakte: [] },
  ];
  it("Partner über Adresse, Kontakt oder Domain", () => {
    expect(partnerZurAdresse(partner, "SERVICE@bosch.de")?.id).toBe("p1");
    expect(partnerZurAdresse(partner, "max@haendler.de")?.id).toBe("p1");
    expect(partnerZurAdresse(partner, "info@mail.hella-gutmann.com")?.id).toBe("p2");
    expect(partnerZurAdresse(partner, "x@fremd.de")).toBeNull();
  });
  it("Inventarnummer aus Adresse oder Eingabe", () => {
    expect(inventarAusText("https://flc.de/g/INV-0007")).toBe("INV-0007");
    expect(inventarAusText("inv7")).toBe("INV-0007");
    expect(inventarAusText("INV-12345")).toBe("INV-12345");
    expect(inventarAusText("Hallo Welt")).toBeNull();
  });
});

describe("rechnungsnummerSchluessel", () => {
  it("übersieht Schreibweise, Leer- und Trennzeichen", () => {
    expect(rechnungsnummerSchluessel(" RE 2026/0042 ")).toBe(rechnungsnummerSchluessel("re-2026-0042"));
    expect(rechnungsnummerSchluessel("R.-Nr. 77")).toBe("rnr77");
  });
  it("führende Nullen zählen nur bei reinen Zahlen nicht", () => {
    expect(rechnungsnummerSchluessel("0042")).toBe("42");
    expect(rechnungsnummerSchluessel("000")).toBe("0");
    expect(rechnungsnummerSchluessel("RE-0042")).not.toBe(rechnungsnummerSchluessel("RE-42"));
  });
  it("hält verschiedene Nummern auseinander und lässt Leeres leer", () => {
    expect(rechnungsnummerSchluessel("4711")).not.toBe(rechnungsnummerSchluessel("4712"));
    expect(rechnungsnummerSchluessel(" - ")).toBe("");
  });
});

it("verteilt die Belegsteuer ohne Centdifferenz auf mehrere Konten", () => {
  const posten = [1003, 1003].map((netto, i) => ({ konto: String(i), netto, satz: 19 }));
  expect(kontenMitSteuer(posten).reduce((summe, p) => summe + p.brutto, 0)).toBe(2387);
  const gemischt = [...posten, { konto: "3", netto: -720, satz: 19 }, { konto: "4", netto: 404, satz: 7 }];
  const beleg = erSummen(gemischt.map((g) => ({ netto_cent: g.netto, mwst_satz: g.satz })));
  expect(kontenMitSteuer(gemischt).reduce((summe, p) => summe + p.brutto, 0)).toBe(beleg.brutto);
  expect(kontenMitSteuer(gemischt)).toEqual(kontenMitSteuer([...gemischt].reverse()));
});
