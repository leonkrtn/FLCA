import { describe, expect, it } from "vitest";
import { LEER, WIEDERHOLUNG } from "./forms";
import { abgesichert, meldungOhneAntwort } from "./verbindung";

const eingabe = () => {
  const fd = new FormData();
  fd.set("name", "Hans Beispiel");
  fd.set("datum", "2026-12-29");
  return fd;
};

describe("abgesichert", () => {
  it("reicht die Antwort des Servers unverändert durch", async () => {
    const e = await abgesichert(async () => ({ status: "ok", meldung: "Gespeichert." }))(LEER, eingabe());
    expect(e).toEqual({ status: "ok", meldung: "Gespeichert." });
  });

  it("macht aus einem Funkloch eine Meldung und behält die Eingaben", async () => {
    const e = await abgesichert(async () => {
      throw new TypeError("Load failed");
    })(LEER, eingabe());
    expect(e.status).toBe("fehler");
    expect(e.meldung).toContain("nicht gespeichert");
    expect(e.werte).toEqual({ name: "Hans Beispiel", datum: "2026-12-29" });
  });

  it("kennzeichnet nur den Versuch nach einem Funkloch als Wiederholung", async () => {
    const gesendet: (FormDataEntryValue | null)[] = [];
    let netz = false;
    const senden = abgesichert(async (_v, fd) => {
      gesendet.push(fd.get(WIEDERHOLUNG));
      if (!netz) throw new TypeError("Load failed");
      return { status: "fehler", meldung: "Schon belegt." };
    });
    const erst = await senden(LEER, eingabe());
    netz = true;
    const zweit = await senden(erst, eingabe());
    await senden(zweit, eingabe());
    expect(gesendet).toEqual([null, "1", null]);
  });

  it("lässt Weiterleitungen durch", async () => {
    const weiter = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/app/termine;307;" });
    await expect(
      abgesichert(async () => {
        throw weiter;
      })(LEER, eingabe()),
    ).rejects.toBe(weiter);
  });
});

describe("meldungOhneAntwort", () => {
  it("nennt den Fehlercode, wenn der Server geantwortet hat", () => {
    expect(meldungOhneAntwort(Object.assign(new Error("x"), { digest: "123" }), false)).toContain("Fehlercode 123");
  });
  it("bittet nach einem Update ums Neuladen", () => {
    expect(meldungOhneAntwort(new Error("x"), true)).toContain("neu laden");
  });
});
