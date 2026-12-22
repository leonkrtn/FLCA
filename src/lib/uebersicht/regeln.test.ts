import { describe, expect, it } from "vitest";
import { aufgaben, type AufgabenStand, standHeute } from "./regeln";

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
