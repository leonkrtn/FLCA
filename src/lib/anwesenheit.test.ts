import { describe, expect, it } from "vitest";
import { anwesenheit } from "./anwesenheit";
import type { PlanAbwesenheit } from "./planung";

// Dienstag, 22.12.2026, 10:00 Uhr in Berlin
const jetzt = new Date("2026-12-22T09:00:00Z");
const urlaub = (von: string, bis: string, zeiten?: [string, string]) => ({ art: "urlaub", von, bis, von_zeit: zeiten?.[0] ?? null, bis_zeit: zeiten?.[1] ?? null }) as PlanAbwesenheit;
const tag = [["08:00", "17:00"]] as [string, string][];

describe("anwesenheit", () => {
  it("nimmt die Stempeluhr vor dem Plan", () => {
    expect(anwesenheit({ abw: null, fenster: [], stempel: [{ beginn: "2026-12-22T06:52:00Z", ende: null }] }, jetzt)).toEqual({ gruppe: "da", text: "da seit 07:52", ton: "ok" });
  });
  it("zeigt Pause und vergessenes Ausstempeln", () => {
    expect(anwesenheit({ abw: null, fenster: tag, stempel: [{ beginn: "2026-12-22T07:00:00Z", ende: null, pause_seit: "2026-12-22T08:45:00Z" }] }, jetzt).text).toBe("Pause seit 09:45");
    expect(anwesenheit({ abw: null, fenster: tag, stempel: [{ beginn: "2026-12-21T07:00:00Z", ende: null }] }, jetzt)).toMatchObject({ text: "seit 21.12. nicht ausgestempelt", ton: "warnung" });
  });
  it("meldet Abwesenheit mit Ende", () => {
    expect(anwesenheit({ abw: urlaub("2026-12-21", "2026-12-31"), fenster: [], stempel: null }, jetzt)).toMatchObject({ gruppe: "fehlt", text: "Urlaub bis 31.12." });
    expect(anwesenheit({ abw: urlaub("2026-12-22", "2026-12-22"), fenster: [], stempel: null }, jetzt).text).toBe("Urlaub");
  });
  it("ein halber Tag Urlaub ist nicht abwesend", () => {
    expect(anwesenheit({ abw: urlaub("2026-12-22", "2026-12-22", ["08:00", "12:00"]), fenster: [["12:00", "17:00"]], stempel: null }, jetzt)).toMatchObject({ gruppe: "da", text: "12:00–17:00" });
  });
  it("weist auf fehlendes Einstempeln hin, aber erst nach der Karenz", () => {
    expect(anwesenheit({ abw: null, fenster: tag, stempel: [] }, jetzt).ton).toBe("warnung");
    expect(anwesenheit({ abw: null, fenster: tag, stempel: [] }, new Date("2026-12-22T07:10:00Z")).ton).toBe("neutral");
    // Stempelt nicht oder darf nicht gesehen werden: nur der Plan
    expect(anwesenheit({ abw: null, fenster: tag, stempel: null }, jetzt)).toMatchObject({ text: "08:00–17:00", ton: "neutral" });
  });
  it("kennt schon gegangen und frei", () => {
    expect(anwesenheit({ abw: null, fenster: tag, stempel: [{ beginn: "2026-12-22T06:00:00Z", ende: "2026-12-22T08:30:00Z" }] }, jetzt).text).toBe("gegangen um 09:30");
    expect(anwesenheit({ abw: null, fenster: [], stempel: null }, jetzt).gruppe).toBe("frei");
  });
});
