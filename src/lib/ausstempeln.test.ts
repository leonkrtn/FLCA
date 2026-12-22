import { describe, expect, it } from "vitest";
import { ausstempelNotiz, feierabend } from "./ausstempeln";
import { berlin } from "./zeit";

const beginn = berlin("2026-12-22", "08:00");
const jetzt = new Date(berlin("2026-12-22", "18:10").getTime() + 20_000);
const am = (uhr: string, datum = "2026-12-22", b = beginn) => feierabend({ beginn: b, datum, uhr, jetzt });

describe("Ausstempeln von außerhalb", () => {
  it("nimmt unverändert den genauen Zeitpunkt, auch direkt nach dem Einstempeln", () => {
    expect(am("18:10")).toEqual({ ende: jetzt, angepasst: false });
    expect(am("18:10", "2026-12-22", new Date(jetzt.getTime() - 5000))).toEqual({ ende: jetzt, angepasst: false });
  });

  it("gilt nicht als angepasst, wenn nur das Fenster kurz offen stand", () => {
    expect(am("18:07")).toEqual({ ende: berlin("2026-12-22", "18:07"), angepasst: false });
  });

  it("übernimmt eine frühere Uhrzeit, auch vom Vortag", () => {
    expect(am("17:00")).toEqual({ ende: berlin("2026-12-22", "17:00"), angepasst: true });
    expect(am("17:00", "2026-12-21", berlin("2026-12-21", "08:00"))).toEqual({ ende: berlin("2026-12-21", "17:00"), angepasst: true });
  });

  it("weist Zukunft, Zeiten vor dem Einstempeln und Unlesbares ab", () => {
    expect(am("18:30")).toEqual({ fehler: "Die Uhrzeit liegt in der Zukunft." });
    expect(am("08:00")).toEqual({ fehler: "Eingestempelt hast du um 08:00 Uhr. Der Feierabend muss danach liegen." });
    expect(am("17:00", "2026-12-21")).toHaveProperty("fehler");
    expect(am("")).toHaveProperty("fehler");
    expect(am("25:00")).toHaveProperty("fehler");
    expect(am("17:00", "")).toHaveProperty("fehler");
  });

  it("vermerkt Abstand und Anpassung am Eintrag", () => {
    expect(ausstempelNotiz(5230, { ende: jetzt, angepasst: false }, jetzt)).toBe("außerhalb ausgestempelt (etwa 5,2 km)");
    expect(ausstempelNotiz(null, { ende: berlin("2026-12-22", "17:00"), angepasst: true }, jetzt)).toBe("ohne Standort ausgestempelt, Uhrzeit angepasst, getippt um 18:10 Uhr");
    expect(ausstempelNotiz(400, { ende: berlin("2026-12-21", "17:00"), angepasst: true }, jetzt)).toBe("außerhalb ausgestempelt (etwa 400 m), Uhrzeit angepasst, getippt am 22.12. um 18:10 Uhr");
  });
});
