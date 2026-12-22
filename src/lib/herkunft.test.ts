import { describe, expect, it } from "vitest";
import { nachLoeschen, rueckwegLesen, verlaufLesen, verlaufWeiter, zurueckZiel } from "./herkunft";

const KUNDE = "/app/kunden/10000000-0000-4000-8000-000000000001";
const TERMIN = "/app/termine/30000000-0000-4000-8000-000000000001";
const RECHNUNG = "/app/rechnungen/40000000-0000-4000-8000-000000000001";
const KV = "/app/kostenvoranschlaege/50000000-0000-4000-8000-000000000001";

/** Geht den Weg über Links ab; „<“ tippt auf „← zurück“, „!“ davor ist eine Weiterleitung nach dem Speichern. */
function weg(...schritte: string[]): string[] {
  return schritte.reduce<string[]>((v, s) => {
    if (s === "<") return verlaufWeiter(v, zurueckZiel(v, v.at(-1)!.split("?")[0], "/app/mehr"), "zurueck");
    return s.startsWith("!") ? verlaufWeiter(v, s.slice(1), null) : verlaufWeiter(v, s, "link");
  }, []);
}

describe("rueckwegLesen", () => {
  it("nimmt Seiten der Apps mit Filter und Zeitraum", () => {
    for (const x of ["/app", "/app?tag=2026-12-24", KUNDE, "/app/kalender?woche=2026-12-21&person=ab-1", "/app/kunden?q=M%C3%BCller", "/team/woche"]) expect(rueckwegLesen(x)).toBe(x);
  });
  it("weist alles andere ab", () => {
    for (const x of [null, 5, "/admin", "/apple", "https://boese.example", "//boese.example", "/app/../admin", "/app//boese.example", "/app\\boese"]) expect(rueckwegLesen(x)).toBeNull();
    expect(rueckwegLesen("/app/kunden?q=//boese.example")).toBe("/app/kunden");
  });
  it("lässt offene Formulare und Meldungen weg", () => {
    expect(rueckwegLesen("/app/kunden?neu=1&q=a")).toBe("/app/kunden?q=a");
    expect(rueckwegLesen("/app/kunden?geloescht=1")).toBe("/app/kunden");
  });
});

describe("verlaufLesen", () => {
  it("übersteht einen kaputten Speicher", () => {
    for (const x of [null, "", "{", "{}", "7"]) expect(verlaufLesen(x)).toEqual([]);
    expect(verlaufLesen('["/app", "/admin", 3]')).toEqual(["/app"]);
  });
});

describe("zurück", () => {
  it("führt von der Rechnung zum Kunden und von dort zur Liste mit ihrer Suche", () => {
    expect(weg("/app/mehr", "/app/kunden?q=a", KUNDE, RECHNUNG, "<")).toEqual(["/app/mehr", "/app/kunden?q=a", KUNDE]);
    expect(weg("/app/mehr", "/app/kunden?q=a", KUNDE, RECHNUNG, "<", "<").at(-1)).toBe("/app/kunden?q=a");
  });
  it("führt auch dann zur Seite davor, wenn man dort schon einmal war", () => {
    const v = weg("/app", KUNDE, TERMIN, KUNDE);
    expect(zurueckZiel(v, KUNDE, "/app")).toBe(TERMIN);
    expect(weg("/app", KUNDE, TERMIN, KUNDE, "<", "<")).toEqual(["/app", KUNDE]);
  });
  it("zählt Filter und Monat nicht als eigenen Schritt, einen Bereich der Einstellungen schon", () => {
    expect(weg("/app", "/app/kalender?woche=2026-12-14", "/app/kalender?woche=2026-12-21", TERMIN, "<")).toEqual(["/app", "/app/kalender?woche=2026-12-21"]);
    expect(weg("/app/mehr", "/app/einstellungen", "/app/einstellungen?bereich=mail", "<")).toEqual(["/app/mehr", "/app/einstellungen"]);
  });
  it("überspringt Formulare nach dem Speichern", () => {
    expect(weg("/app/kunden", KUNDE, "/app/rechnungen/neu?kunde=1", `!${RECHNUNG}`, "<").at(-1)).toBe(KUNDE);
    expect(weg("/app/kunden", KUNDE, "/app/neu?kunde=1", `!${KUNDE}`)).toEqual(["/app/kunden", KUNDE]);
  });
  it("kommt nach dem Speichern einer Unterseite nicht zu ihr zurück", () => {
    expect(weg("/app/anfragen", TERMIN, `${TERMIN}/auftrag`, `!${TERMIN}`)).toEqual(["/app/anfragen", TERMIN]);
    expect(weg("/app", KUNDE, RECHNUNG, "!/app/rechnungen")).toEqual(["/app", KUNDE, "/app/rechnungen"]);
  });
  it("nimmt direkt geöffnet den Standard und pendelt danach nicht", () => {
    expect(zurueckZiel([RECHNUNG], RECHNUNG, TERMIN)).toBe(TERMIN);
    expect(verlaufWeiter([RECHNUNG], TERMIN, "zurueck")).toEqual([TERMIN]);
    expect(zurueckZiel([KUNDE], RECHNUNG, "/app/rechnungen")).toBe("/app/rechnungen");
  });
  it("behält die Stelle auf der Seite", () => {
    expect(zurueckZiel([`${TERMIN}?kal=tag`, `${TERMIN}/zusatz/neu`], `${TERMIN}/zusatz/neu`, `${TERMIN}#zusatz`)).toBe(`${TERMIN}?kal=tag#zusatz`);
  });
});

describe("nachLoeschen", () => {
  it("führt auf die Seite davor, nie auf Gelöschtes", () => {
    expect(nachLoeschen(["/app/kunden", KUNDE, TERMIN], TERMIN)).toBe(KUNDE);
    expect(nachLoeschen(["/app", KV, TERMIN, `${TERMIN}/auftrag`, KUNDE, TERMIN], TERMIN)).toBe("/app");
    expect(nachLoeschen([TERMIN], TERMIN)).toBeNull();
  });
});
