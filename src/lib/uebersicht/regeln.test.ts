import { describe, expect, it } from "vitest";
import { aufgaben, type AufgabenStand, morgenText, standHeute } from "./regeln";

const leer: AufgabenStand = { fehler: 0, ueberbucht: 0, defekte: 0, anfragen: 0, anfrageTage: 0, meldungen: 0, meldungenDringend: 0, zusatzEntwurf: 0, zusatzOffen: 0, ueberfaellig: 0, kvs: 0, ohneTermin: 0, ohneAbholzeit: 0 };

describe("aufgaben", () => {
  it("ist leer, wenn nichts offen ist", () => expect(aufgaben(leer)).toEqual([]));
  it("stellt Dringendes nach vorn", () => {
    const l = aufgaben({ ...leer, kvs: 2, anfragen: 1, anfrageTage: 3, meldungen: 4, ueberfaellig: 1 });
    expect(l.map((a) => [a.schluessel, a.dringend])).toEqual([["ueberfaellig", true], ["anfragen", true], ["meldungen", false], ["kvs", false]]);
  });
  it("wählt Einzahl und Mehrzahl", () => {
    expect(aufgaben({ ...leer, kvs: 1 })[0].text).toBe("Kostenvoranschlag ohne Antwort");
    expect(aufgaben({ ...leer, kvs: 2 })[0].text).toBe("Kostenvoranschläge ohne Antwort");
  });
  it("drängt bei Meldungen nur, wenn eine dringend ist", () => {
    expect(aufgaben({ ...leer, meldungen: 1 })[0].dringend).toBe(false);
    expect(aufgaben({ ...leer, meldungen: 1, meldungenDringend: 1 })[0].dringend).toBe(true);
  });
});

it("standHeute nennt den Stand der Werkstatt", () => {
  expect(standHeute({ status: "bestaetigt", auftrag_status: "fertig" }).text).toBe("Abholbereit");
  expect(standHeute({ status: "bestaetigt", auftrag_status: "offen" }).text).toBe("Geplant");
  expect(standHeute({ status: "erledigt", auftrag_status: "fertig" }).text).toBe("Erledigt");
  expect(standHeute({ status: "angefragt", auftrag_status: "offen" }).text).toBe("Anfrage");
});

describe("aufgaben in der Werkstatt-App", () => {
  const voll = Object.fromEntries(Object.keys(leer).map((k) => [k, 1])) as AufgabenStand;
  it("führt auf Seiten der App, nur das Fehlerprotokoll liegt in der Verwaltung", () => {
    const l = aufgaben({ ...voll, antraege: 1, ohneMitarbeiter: 1 }, "app");
    expect(l).toHaveLength(13);
    expect(l.filter((a) => a.href.startsWith("/admin")).map((a) => a.schluessel)).toEqual(["fehler"]);
  });
  it("lässt die Verwaltung unverändert", () => expect(aufgaben({ ...leer, anfragen: 1 })[0].href).toBe("/admin/termine?ansicht=anfragen"));
});

describe("morgenText", () => {
  it("fasst den Tag zusammen, Dringendes zuerst", () => {
    expect(morgenText({ ...leer, anfragen: 2, ueberfaellig: 1 }, { termine: 5, fehlen: ["Max"] })).toEqual({ titel: "Heute 5 Termine", text: "Max fehlt · 1 Rechnung überfällig · 2 Terminanfragen beantworten" });
  });
  it("kürzt lange Listen", () => {
    expect(morgenText({ ...leer, anfragen: 1, kvs: 1, ohneTermin: 1, meldungen: 1, zusatzOffen: 1 }, { termine: 1, fehlen: [] })!.text).toMatch(/2 weitere Punkte$/);
  });
  it("schweigt an einem leeren Tag", () => expect(morgenText(leer, { termine: 0, fehlen: [] })).toBeNull());
  it("nennt einen Tag ohne Termine beim Namen", () => expect(morgenText({ ...leer, kvs: 1 }, { termine: 0, fehlen: [] })!.titel).toBe("Heute keine Termine"));
});
