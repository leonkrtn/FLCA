import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { zeitkonto } from "./mitarbeiter";

/** Tabellen im Speicher; der Nachbau filtert wie Supabase, damit ein zu kurz geladener Zeitraum auffällt. */
const { tabellen } = vi.hoisted(() => ({ tabellen: {} as Record<string, Record<string, unknown>[]> }));
type Filter = (z: Record<string, unknown>) => boolean;
function abfrage(tabelle: string, filter: Filter[] = [], seite: [number, number] = [0, 999]) {
  const mit = (f: Filter) => abfrage(tabelle, [...filter, f], seite);
  const zeilen = () => (tabellen[tabelle] ?? []).filter((z) => filter.every((f) => f(z)));
  const s = (x: unknown) => String(x);
  return {
    select: () => abfrage(tabelle, filter, seite),
    order: () => abfrage(tabelle, filter, seite),
    limit: () => abfrage(tabelle, filter, seite),
    not: () => abfrage(tabelle, filter, seite),
    eq: (k: string, w: unknown) => mit((z) => z[k] === w),
    in: (k: string, w: unknown[]) => mit((z) => w.includes(z[k])),
    gte: (k: string, w: string) => mit((z) => s(z[k]) >= w),
    lte: (k: string, w: string) => mit((z) => s(z[k]) <= w),
    lt: (k: string, w: string) => mit((z) => s(z[k]) < w),
    range: (ab: number, ende: number) => abfrage(tabelle, filter, [ab, Math.min(ende, ab + 999)]),
    maybeSingle: async () => ({ data: zeilen()[0] ?? null, error: null }),
    then: (ok: (e: unknown) => unknown) => Promise.resolve({ data: zeilen().slice(seite[0], seite[1] + 1), error: null }).then(ok),
  };
}
vi.mock("server-only", () => ({}));
vi.mock("./auth", () => ({ mussPasswortWechseln: () => false, STARTPASSWORT: "startpasswort" }));
vi.mock("./fehler", () => ({ fehlerMelden: vi.fn() }));
vi.mock("./einstellungen", () => ({ einstellungen: async () => ({ oeffnungszeiten: {} }) }));
vi.mock("./supabase/admin", () => ({ db: () => ({ from: (t: string) => abfrage(t) }), dbRoh: vi.fn(), pruefe: (e: { data: unknown }) => e.data }));

const eintrag = (id: number, tag: string, von: string, bis: string) => ({
  id: String(id).padStart(6, "0"),
  profil_id: "p",
  beginn: new Date(`${tag}T${von}:00+01:00`).toISOString(),
  ende: new Date(`${tag}T${bis}:00+01:00`).toISOString(),
  pause_min: 0,
  pausen: [],
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-10T10:00:00+01:00"), toFake: ["Date"] });
  tabellen.profile = [{ id: "p", name: "Test", email: "t@example.org", nimmt_auftraege: true, aktiv: true, rolle: "mitarbeiter", erstellt_am: "2026-01-01T00:00:00Z" }];
  // Nur donnerstags, 8 bis 12 Uhr
  tabellen.arbeitszeiten = [{ profil_id: "p", wochentag: 4, beginn: "08:00", ende: "12:00", woche: "jede" }];
});
afterEach(() => void vi.useRealTimers());

it("Saldo gesamt bleibt gleich, egal welcher Monat offen ist", async () => {
  // Donnerstage 19.11., 26.11. und 3.12.; einmal eine Stunde länger
  tabellen.zeiteintraege = [eintrag(1, "2026-11-19", "08:00", "12:00"), eintrag(2, "2026-11-26", "08:00", "13:00"), eintrag(3, "2026-12-03", "08:00", "12:00")];
  const dezember = await zeitkonto("p", "2026-12");
  const november = await zeitkonto("p", "2026-11");
  expect(dezember.saldoGesamt).toBe(60);
  expect(november.saldoGesamt).toBe(60);
  expect(november.istMonat).toBe(9 * 60);
  expect(dezember.istMonat).toBe(4 * 60);
});

it("Tage vor dem ersten Eintrag zählen im Monatssaldo nicht als Minus", async () => {
  tabellen.zeiteintraege = [eintrag(1, "2026-11-19", "08:00", "12:00"), eintrag(2, "2026-11-26", "08:00", "13:00"), eintrag(3, "2026-12-03", "08:00", "12:00")];
  expect((await zeitkonto("p", "2026-11")).saldoMonat).toBe(60);
  expect((await zeitkonto("p", "2026-10")).saldoMonat).toBe(0);
  tabellen.zeiteintraege = [];
  expect((await zeitkonto("p", "2026-11")).saldoMonat).toBeNull();
});

it("zählt auch mehr als 1000 Einträge vollständig", async () => {
  // 1200 Einträge von einer Minute an einem Donnerstag (Soll 240 Minuten)
  tabellen.zeiteintraege = Array.from({ length: 1200 }, (_, i) => {
    const beginn = Date.parse("2026-12-03T00:00:00+01:00") + i * 60000;
    return { ...eintrag(i, "2026-12-03", "08:00", "08:01"), beginn: new Date(beginn).toISOString(), ende: new Date(beginn + 60000).toISOString() };
  });
  expect((await zeitkonto("p", "2026-12")).saldoGesamt).toBe(1200 - 240);
});
