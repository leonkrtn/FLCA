import { describe, expect, it } from "vitest";
import { type Alter, alterBeimAbruf, ERNEUERN_MS, vorladeAdresse, vorladeListe, zuAlt } from "./vorladen";

const W = "https://werkstatt.example";

describe("vorladeAdresse", () => {
  it("nimmt Seiten desselben Bereichs mit Filter, ohne Sprungmarke", () => {
    expect(vorladeAdresse(`${W}/app/termine/1?ansicht=x#zusatz`, `${W}/app`)).toBe("/app/termine/1?ansicht=x");
    expect(vorladeAdresse(`${W}/team/woche`, `${W}/team`)).toBe("/team/woche");
  });
  it("lädt weder fremde Adressen noch andere Bereiche vor", () => {
    expect(vorladeAdresse("https://anderswo.example/app", `${W}/app`)).toBeNull();
    expect(vorladeAdresse("tel:+4960740000", `${W}/app`)).toBeNull();
    expect(vorladeAdresse(`${W}/admin/kunden`, `${W}/app`)).toBeNull();
    expect(vorladeAdresse(`${W}/team`, `${W}/app`)).toBeNull();
    expect(vorladeAdresse(`${W}/application`, `${W}/app`)).toBeNull();
  });
  it("lässt Dateien und die offene Seite aus", () => {
    expect(vorladeAdresse(`${W}/team/auftrag/1/akte/pdf`, `${W}/team`)).toBeNull();
    expect(vorladeAdresse(`${W}/app/mehr#unten`, `${W}/app/mehr`)).toBeNull();
    expect(vorladeAdresse(`${W}/app?tag=2026-12-24`, `${W}/app`)).toBe("/app?tag=2026-12-24");
  });
});

describe("vorladeListe", () => {
  it("setzt Tabs und „zurück“ nach vorn und begrenzt nur den Inhalt", () => {
    const inhalt = ["/app/mehr", "/app/a", "/app/a", "/app/b", "/app/c"].map((x) => W + x);
    expect(vorladeListe([`${W}/app`, `${W}/app/mehr`], inhalt, `${W}/app`, 2)).toEqual(["/app/mehr", "/app/a", "/app/b"]);
  });
  it("nimmt Datensätze vor Listen und leere Formulare zuletzt", () => {
    const akte = "/app/termine/00000000-0000-4000-8000-000000000303";
    const inhalt = ["/app/neu?datum=2026-12-24", "/app/rechnungen/alle", akte].map((x) => W + x);
    expect(vorladeListe([], inhalt, `${W}/app/kalender`)).toEqual([akte, "/app/rechnungen/alle", "/app/neu?datum=2026-12-24"]);
  });
});

describe("Alter der Daten", () => {
  const s = (sekunden: number) => 1_000_000 + sekunden * 1000;
  it("Vorladen und Öffnen addieren sich nicht: Nach 10 s wird aufgefrischt", () => {
    const vorgeladen = alterBeimAbruf(undefined, s(0));
    const geoeffnet: Alter = { ...alterBeimAbruf(vorgeladen, s(24)), besucht: s(24) };
    expect(zuAlt(geoeffnet, s(8))).toBe(false);
    expect(zuAlt(geoeffnet, s(24))).toBe(true);
    // Der Router hält sie ab dem Öffnen weitere 30 s vor, die Daten sind trotzdem von Sekunde 0
    expect(zuAlt(alterBeimAbruf(geoeffnet, s(46)), s(46))).toBe(true);
  });
  it("hin und her zu springen macht Daten nicht jünger", () => {
    let a = alterBeimAbruf(undefined, s(0));
    for (const t of [20, 40, 60, 80]) a = { ...alterBeimAbruf(a, s(t)), besucht: s(t) };
    expect(a.stand).toBe(s(0));
  });
  it("was der Router nicht mehr vorhält, kommt frisch und muss nicht noch einmal geholt werden", () => {
    const alt: Alter = { stand: s(0), besucht: s(10) };
    expect(zuAlt(alterBeimAbruf(alt, s(60)), s(60))).toBe(false);
    expect(alterBeimAbruf({ stand: s(0), besucht: 0 }, s(0) + ERNEUERN_MS).stand).toBe(s(0) + ERNEUERN_MS);
  });
});
