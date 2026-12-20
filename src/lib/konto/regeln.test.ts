import { describe, expect, it } from "vitest";
import { aenderbar, besucheText, kommt, terminStand } from "./regeln";

const jetzt = new Date("2026-12-20T10:00:00Z");

describe("Kundenkonto: Termine", () => {
  it("vergangene offene Termine sind nicht mehr kommend", () => {
    expect(kommt({ status: "bestaetigt", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe(false);
    expect(kommt({ status: "bestaetigt", beginn: "2026-12-20T07:00:00Z" }, jetzt)).toBe(true);
    expect(kommt({ status: "ungeplant", beginn: null }, jetzt)).toBe(true);
    expect(kommt({ status: "erledigt", beginn: "2026-12-24T08:00:00Z" }, jetzt)).toBe(false);
  });
  it("Stand vergangener offener Termine", () => {
    expect(terminStand({ status: "bestaetigt", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe("In Arbeit");
    expect(terminStand({ status: "angefragt", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe("Nicht bestätigt");
    expect(terminStand({ status: "bestaetigt", beginn: "2026-12-24T08:00:00Z" }, jetzt)).toBe("Bestätigt");
  });
  it("ändern nur bis zur Frist", () => {
    expect(aenderbar({ status: "bestaetigt", beginn: "2026-12-21T09:00:00Z" }, jetzt, 24)).toBe(false);
    expect(aenderbar({ status: "bestaetigt", beginn: "2026-12-21T11:00:00Z" }, jetzt, 24)).toBe(true);
    expect(aenderbar({ status: "ungeplant", beginn: null }, jetzt, 24)).toBe(false);
  });
  it("Besuche mit Einzahl", () => {
    expect(besucheText(1, true)).toBe("1 Besuch");
    expect(besucheText(5, true)).toBe("5 Besuchen");
    expect(besucheText(3)).toBe("3 Besuche");
  });
});
