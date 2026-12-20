import { describe, expect, it } from "vitest";
import { vertragBezeichnung, widerrufErstattet, widerrufSagtAb } from "./widerruf-regeln";

const jetzt = new Date("2026-12-20T10:00:00Z");

describe("Widerruf über die Website", () => {
  it("sagt nur ab, solange nichts angefangen hat", () => {
    expect(widerrufSagtAb({ status: "bestaetigt", beginn: "2026-12-22T08:00:00Z", auftrag_status: "offen" }, jetzt)).toBe(true);
    expect(widerrufSagtAb({ status: "angefragt", beginn: "2026-12-22T08:00:00Z" }, jetzt)).toBe(true);
    expect(widerrufSagtAb({ status: "ungeplant", beginn: null, auftrag_status: "offen" }, jetzt)).toBe(true);
    // Auto schon abgegeben, in Arbeit oder fertig: das Büro klärt Wertersatz von Hand
    expect(widerrufSagtAb({ status: "bestaetigt", beginn: "2026-12-20T08:00:00Z" }, jetzt)).toBe(false);
    expect(widerrufSagtAb({ status: "bestaetigt", beginn: "2026-12-22T08:00:00Z", auftrag_status: "in_arbeit" }, jetzt)).toBe(false);
    expect(widerrufSagtAb({ status: "erledigt", beginn: "2026-12-10T08:00:00Z" }, jetzt)).toBe(false);
  });

  it("erstattet auch nach Absage oder Nichterscheinen, nie nach erledigter Arbeit", () => {
    expect(widerrufErstattet({ status: "nicht_erschienen", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe(true);
    expect(widerrufErstattet({ status: "storniert", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe(true);
    expect(widerrufErstattet({ status: "erledigt", beginn: "2026-12-18T08:00:00Z" }, jetzt)).toBe(false);
    expect(widerrufErstattet({ status: "bestaetigt", beginn: "2026-12-20T08:00:00Z", auftrag_status: "in_arbeit" }, jetzt)).toBe(false);
  });

  it("nennt Auftrag, Leistung, Abgabe und Kennzeichen", () => {
    expect(vertragBezeichnung({ leistung_name: "Ölwechsel", auftrag_nummer: "A-2026-0012", abgabe: "am Dienstag, 22. Dezember um 09:00 Uhr", kennzeichen: "OF-AB 123" })).toBe(
      "Werkstattauftrag A-2026-0012: Ölwechsel, Abgabe am Dienstag, 22. Dezember um 09:00 Uhr, OF-AB 123",
    );
    expect(vertragBezeichnung({ leistung_name: "Radwechsel" })).toBe("Termin: Radwechsel");
  });
});
