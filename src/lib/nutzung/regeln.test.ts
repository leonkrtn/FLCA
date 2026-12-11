import { describe, expect, it } from "vitest";
import { bereichVon, ereignisseAnnehmen, feldnameBereinigen, pfadNormalisieren, textBereinigen, zeigtAufDatensatz } from "./regeln";

describe("pfadNormalisieren", () => {
  it("ersetzt Kennungen, Zahlen und Daten durch Platzhalter", () => {
    expect(pfadNormalisieren("/admin/kunden/3f2a9c1e-1234-4abc-9def-0123456789ab")).toBe("/admin/kunden/[id]");
    expect(pfadNormalisieren("/app/termine/42/")).toBe("/app/termine/[n]");
    expect(pfadNormalisieren("/admin/kalender/2026-12-10")).toBe("/admin/kalender/[datum]");
    expect(pfadNormalisieren("/admin/rechnungen/RE-2026-0001")).toBe("/admin/rechnungen/[schluessel]");
    expect(pfadNormalisieren("/admin/kundenbildschirm/abcdefghijklmnopqrstuvwx12")).toBe("/admin/kundenbildschirm/[schluessel]");
  });

  it("behält Steuerwerte und verdeckt Suchtexte", () => {
    expect(pfadNormalisieren("/admin/einstellungen?q=Müller&bereich=fehler")).toBe("/admin/einstellungen?bereich=fehler&q=…");
    expect(pfadNormalisieren("/admin/kunden?q=meier")).toBe("/admin/kunden?q=…");
    expect(pfadNormalisieren("/admin/mail?an=kunde&ansicht=neu")).toBe("/admin/mail?an=…&ansicht=neu");
    expect(pfadNormalisieren("/admin/kunden?q=Max Mustermann&seite=3")).toBe("/admin/kunden?q=…&seite=[n]");
    expect(pfadNormalisieren("/admin/termine?tag=2026-12-10#oben")).toBe("/admin/termine?tag=[datum]");
  });

  it("lässt normale Seitennamen stehen", () => {
    expect(pfadNormalisieren("/team/schulung")).toBe("/team/schulung");
    expect(pfadNormalisieren("/admin")).toBe("/admin");
    expect(pfadNormalisieren("/")).toBe("/");
  });
});

describe("textBereinigen", () => {
  it("verdeckt Zahlen und Mailadressen und kürzt", () => {
    expect(textBereinigen("Anrufen 0176 1234567")).toBe("Anrufen #");
    expect(textBereinigen("Mail an max@beispiel.de")).toBe("Mail an [mail]");
    expect(textBereinigen("  Speichern \n ")).toBe("Speichern");
    expect(textBereinigen("a".repeat(50), 10)).toBe(`${"a".repeat(9)}…`);
    expect(textBereinigen(null)).toBe("");
  });
});

describe("feldnameBereinigen", () => {
  it("ersetzt Kennungen in Feldnamen", () => {
    expect(feldnameBereinigen("zugriff_3f2a9c1e-1234-4abc-9def-0123456789ab")).toBe("zugriff_[id]");
    expect(feldnameBereinigen("darf_3f2a9c1e-1234-4abc-9def-0123456789ab_3f2a9c1e-1234-4abc-9def-0123456789ac")).toBe("darf_[id]_[id]");
    expect(feldnameBereinigen("leistung_frei")).toBe("leistung_frei");
  });
});

describe("zeigtAufDatensatz und bereichVon", () => {
  it("erkennt Datensätze und Bereiche", () => {
    expect(zeigtAufDatensatz("/admin/kunden/[id]")).toBe(true);
    expect(zeigtAufDatensatz("/admin/kunden")).toBe(false);
    expect(bereichVon("/app")).toBe("app");
    expect(bereichVon("/app/termine/[n]")).toBe("app");
    expect(bereichVon("/application")).toBeNull();
    expect(bereichVon("/team?x=1")).toBe("team");
    expect(bereichVon("/termin")).toBeNull();
  });
});

describe("ereignisseAnnehmen", () => {
  const wer = { person: "P-abcdef", rolle: "buero" };
  const jetzt = Date.parse("2026-12-10T10:00:00Z");
  const basis = { sitzung: "sitzung-1", aufruf: "aufruf-1", am: jetzt - 1000 };

  it("nimmt gültige Ereignisse an und setzt Person, Rolle und Bereich selbst", () => {
    const [z] = ereignisseAnnehmen([{ ...basis, art: "seite", pfad: "/app/termine/17", daten: { von: "/app?q=Meier", laden_ms: 812.4, breite: "handy" } }], wer, jetzt);
    expect(z).toMatchObject({ person: "P-abcdef", rolle: "buero", bereich: "app", art: "seite", pfad: "/app/termine/[n]", aufruf: "aufruf-1" });
    expect(z.daten).toEqual({ von: "/app?q=…", laden_ms: 812.4, breite: "handy" });
    expect(z.am).toBe(new Date(jetzt - 1000).toISOString());
  });

  it("verwirft Unbrauchbares und vom Browser behauptete Server Actions", () => {
    const z = ereignisseAnnehmen(
      [
        { ...basis, art: "aktion", pfad: "/admin" },
        { ...basis, art: "quatsch", pfad: "/admin" },
        { ...basis, art: "klick", pfad: "/kontakt" },
        { ...basis, sitzung: "<script>", art: "klick", pfad: "/admin" },
        null,
        "text",
      ],
      wer,
      jetzt,
    );
    expect(z).toEqual([]);
    expect(ereignisseAnnehmen({ nicht: "liste" }, wer, jetzt)).toEqual([]);
  });

  it("entfernt den Text von Links auf Datensätze und verdeckt Zahlen", () => {
    const z = ereignisseAnnehmen(
      [
        { ...basis, art: "klick", pfad: "/admin/kunden", ziel: "link: Max Mustermann → /admin/kunden/3f2a9c1e-1234-4abc-9def-0123456789ab" },
        { ...basis, art: "klick", pfad: "/admin/kunden", ziel: "link (menü): Kunden → /admin/kunden" },
        { ...basis, art: "klick", pfad: "/admin", ziel: "knopf: Termin 14:30 bestätigen" },
      ],
      wer,
      jetzt,
    );
    expect(z.map((x) => x.ziel)).toEqual(["link → /admin/kunden/[id]", "link (menü): Kunden → /admin/kunden", "knopf: Termin # bestätigen"]);
  });

  it("gleicht die Uhr des Geräts über `gesendet` mit der Serverzeit ab", () => {
    // Gerät geht 3 s nach: Ereignis 1 s vor dem Absenden liegt 1 s vor der Serverzeit
    const [z] = ereignisseAnnehmen([{ ...basis, am: jetzt - 4000, art: "klick", pfad: "/admin" }], wer, jetzt, jetzt - 3000);
    expect(z.am).toBe(new Date(jetzt - 1000).toISOString());
    // Unbrauchbares `gesendet` ändert nichts, und nichts landet in der Zukunft
    const [y] = ereignisseAnnehmen([{ ...basis, art: "klick", pfad: "/admin" }], wer, jetzt, "gestern");
    expect(y.am).toBe(new Date(jetzt - 1000).toISOString());
    const [x] = ereignisseAnnehmen([{ ...basis, am: jetzt + 5000, art: "klick", pfad: "/admin" }], wer, jetzt);
    expect(x.am).toBe(new Date(jetzt).toISOString());
  });

  it("nimmt bei falsch gestellter Uhr die Serverzeit und begrenzt Dauer und Menge", () => {
    const [z] = ereignisseAnnehmen([{ ...basis, am: 0, art: "verlassen", pfad: "/team", dauer_ms: 1e12 }], wer, jetzt);
    expect(z.am).toBe(new Date(jetzt).toISOString());
    expect(z.dauer_ms).toBe(86_400_000);
    const viele = Array.from({ length: 500 }, () => ({ ...basis, art: "klick", pfad: "/team" }));
    expect(ereignisseAnnehmen(viele, wer, jetzt)).toHaveLength(200);
  });
});
