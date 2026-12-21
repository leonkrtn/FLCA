import { describe, expect, it } from "vitest";
import { erinnerungsFenster, huErinnerungFaellig, huMonateFaellig, huSendetag, serviceErinnerungen, serviceFaellig, serviceZeitraum, tagWort, type Besuch } from "./regeln";

describe("HU-Erinnerung", () => {
  it("vier Wochen vor dem 1. des HU-Monats", () => {
    expect(huSendetag("2027-03", 28)).toBe("2027-02-01");
    expect(huSendetag("2027-01", 28)).toBe("2026-12-04");
    expect(huSendetag("", 28)).toBeNull();
    expect(huSendetag("2027-13", 28)).toBeNull();
  });

  it("fällig ab dem Sendetag, eine Woche nachholbar, nicht vorher", () => {
    expect(huErinnerungFaellig("2027-01-31", "2027-03", 28)).toBe(false);
    expect(huErinnerungFaellig("2027-02-01", "2027-03", 28)).toBe(true);
    expect(huErinnerungFaellig("2027-02-08", "2027-03", 28)).toBe(true);
    expect(huErinnerungFaellig("2027-02-09", "2027-03", 28)).toBe(false);
  });

  it("findet die Monate, deren Erinnerung heute dran ist", () => {
    expect(huMonateFaellig("2027-02-03", 28)).toEqual(["2027-03"]);
    expect(huMonateFaellig("2027-02-20", 28)).toEqual([]);
    expect(huMonateFaellig("2026-12-04", 28)).toEqual(["2027-01"]);
    // 90 Tage Vorlauf: drei Monate voraus
    expect(huMonateFaellig("2027-01-01", 90)).toEqual(["2027-04"]);
  });
});

describe("Service-Erinnerung", () => {
  const b = (id: string, kunde: string, fahrzeug: string | null, status: string, tag: string | null): Besuch => ({ id, kunde_id: kunde, fahrzeug_id: fahrzeug, status, tag });

  it("zwölf Monate nach dem letzten Besuch, zwei Wochen nachholbar", () => {
    expect(serviceFaellig("2027-12-14", "2026-12-15", 12)).toBe(false);
    expect(serviceFaellig("2027-12-15", "2026-12-15", 12)).toBe(true);
    expect(serviceFaellig("2027-12-29", "2026-12-15", 12)).toBe(true);
    expect(serviceFaellig("2027-12-30", "2026-12-15", 12)).toBe(false);
  });

  it("Zeitraum für die Abfrage umfasst das Fenster", () => {
    const z = serviceZeitraum("2027-12-20", 12);
    expect(z.von <= "2026-12-06").toBe(true);
    expect(z.bis >= "2026-12-20").toBe(true);
  });

  it("nimmt je Fahrzeug nur den letzten erledigten Termin", () => {
    const liste = [b("alt", "k1", "f1", "erledigt", "2026-12-15"), b("neu", "k1", "f1", "erledigt", "2027-06-01")];
    expect(serviceErinnerungen(liste, "2027-12-16", 12)).toEqual([]);
    expect(serviceErinnerungen([liste[0]], "2027-12-16", 12).map((x) => x.id)).toEqual(["alt"]);
  });

  it("nichts, wenn beim Kunden etwas offen ist; Vergangenes Offenes stört nicht", () => {
    const erledigt = b("e", "k1", "f1", "erledigt", "2026-12-15");
    expect(serviceErinnerungen([erledigt, b("a", "k1", "f2", "angefragt", "2028-01-10")], "2027-12-16", 12)).toEqual([]);
    expect(serviceErinnerungen([erledigt, b("u", "k1", null, "ungeplant", null)], "2027-12-16", 12)).toEqual([]);
    expect(serviceErinnerungen([erledigt, b("v", "k1", "f1", "bestaetigt", "2027-01-10")], "2027-12-16", 12)).toHaveLength(1);
    expect(serviceErinnerungen([erledigt, b("s", "k1", "f1", "storniert", "2028-01-10")], "2027-12-16", 12)).toHaveLength(1);
  });

  it("ohne Fahrzeug je Kunde", () => {
    const liste = [b("x", "k1", null, "erledigt", "2026-12-15"), b("y", "k2", null, "erledigt", "2026-12-15")];
    expect(serviceErinnerungen(liste, "2027-12-15", 12)).toHaveLength(2);
  });
});

describe("Termin-Erinnerung", () => {
  it("Fenster um die eingestellten Stunden", () => {
    expect(erinnerungsFenster(24)).toEqual({ abStd: 20, bisStd: 26 });
    expect(erinnerungsFenster(6)).toEqual({ abStd: 2, bisStd: 8 });
  });

  it("nennt den Tag vom Versand aus", () => {
    expect(tagWort("2026-12-21", "2026-12-21", "Montag, 21. Dezember")).toBe("heute");
    expect(tagWort("2026-12-21", "2026-12-22", "Dienstag, 22. Dezember")).toBe("morgen");
    expect(tagWort("2026-12-21", "2026-12-23", "Mittwoch, 23. Dezember")).toBe("übermorgen");
    expect(tagWort("2026-12-21", "2026-12-24", "Donnerstag, 24. Dezember")).toBe("am Donnerstag, 24. Dezember");
  });
});
