import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { appPfad, fuerOrt, istHandy } from "./app-pfad";

const ID = "3f2b8c1e-0000-4000-8000-1234567890ab";

describe("appPfad", () => {
  it.each([
    ["/admin", "/app"],
    ["/admin/kalender?woche=2026-12-21", "/app/kalender?woche=2026-12-21"],
    [`/admin/termine/${ID}?kal=w2026-12-21#zusatz`, `/app/termine/${ID}?kal=w2026-12-21#zusatz`],
    ["/admin/termine/neu?kunde=1", "/app/neu?kunde=1"],
    ["/admin/auftraege/neu?kunde=1", "/app/neu?auftrag=1&weiter=auftrag&kunde=1"],
    ["/admin/rechnungen", "/app/rechnungen"],
    ["/admin/rechnungen?status=bezahlt", "/app/rechnungen/alle?status=bezahlt"],
    [`/admin/geraete/${ID}`, `/app/geraete/${ID}`],
    [`/admin/geraete/${ID}?bereich=kosten`, `/app/geraete/${ID}/bearbeiten?bereich=kosten`],
    [`/admin/mitarbeiter/antrag/${ID}`, `/app/team/antrag/${ID}`],
    ["/team", "/app/ich"],
    [`/team/auftrag/${ID}`, `/app/ich/auftrag/${ID}`],
    ["/team/mehr", "/app/mehr"],
  ])("%s → %s", (von, nach) => expect(appPfad(von)).toBe(nach));

  it("lässt Dateien, App-Seiten und Fremdes in Ruhe", () => {
    for (const x of [`/admin/rechnungen/${ID}/pdf`, "/admin/rechnungen/export?monat=2026-11", `/admin/geraete/datei/${ID}`, "/app/termine", "/termin", "https://beispiel.de/admin", "?seite=2"]) expect(appPfad(x)).toBeNull();
  });
});

describe("fuerOrt", () => {
  it("übersetzt nur in der Werkstatt-App", () => {
    expect(fuerOrt("/admin/kunden", "/app/mehr")).toBe("/app/kunden");
    expect(fuerOrt("/admin/kunden", "/admin")).toBe("/admin/kunden");
    expect(fuerOrt("/team/woche", "/team")).toBe("/team/woche");
    expect(fuerOrt("/admin/kunden", null)).toBe("/admin/kunden");
    expect(fuerOrt("?seite=2", "/app/kunden")).toBe("?seite=2");
  });
});

it("erkennt Handys, aber keine Tablets und Rechner", () => {
  expect(istHandy("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile/15E148")).toBe(true);
  expect(istHandy("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36")).toBe(true);
  expect(istHandy("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605")).toBe(false);
  expect(istHandy("Mozilla/5.0 (Linux; Android 15; SM-X910) Chrome/140 Safari/537.36")).toBe(false);
  expect(istHandy(null)).toBe(false);
});

/** Alle Seiten unter einem Ordner als Adresse („/admin/kunden/[id]“), ohne Routengruppen. */
function seiten(ordner: string, praefix: string): string[] {
  return readdirSync(ordner, { recursive: true, withFileTypes: true })
    .filter((e) => e.name === "page.tsx")
    .map((e) => `${praefix}/${relative(ordner, e.parentPath)}`.split("/").filter((t) => t && !/^\(.*\)$/.test(t)).join("/"))
    .map((p) => `/${p}`);
}

describe("jede Seite gibt es auch in der App", () => {
  const app = join(process.cwd(), "src/app");
  const vorhanden = new Set(seiten(join(app, "app"), "/app").map((p) => p.replace(/\[\w+\]/g, "[]")));
  const alle = [...seiten(join(app, "admin"), "/admin"), ...seiten(join(app, "team"), "/team")];
  it("findet die Seiten überhaupt", () => {
    expect(alle.length).toBeGreaterThan(50);
    expect(existsSync(join(app, "app/(verwaltung)/layout.tsx"))).toBe(true);
  });
  it.each(alle)("%s", (seite) => {
    const ziel = appPfad(seite.replace(/\[\w+\]/g, ID));
    expect(ziel, `${seite} fehlt in src/lib/app-pfad.ts`).not.toBeNull();
    const pfad = ziel!.split("?")[0].replaceAll(ID, "[]");
    // „neu“ ist bei manchen Bereichen eine eigene Seite, bei anderen die Detailseite ohne Datensatz
    expect(vorhanden.has(pfad) || vorhanden.has(pfad.replace(/\/neu$/, "/[]")), `Seite ${pfad} fehlt unter src/app/app`).toBe(true);
  });
  it.each(["rechnungen", "kostenvoranschlaege", "geraete"])("%s mit Filter", (x) => {
    expect(vorhanden.has(appPfad(`/admin/${x}?status=alle`)!.split("?")[0])).toBe(true);
  });
});
