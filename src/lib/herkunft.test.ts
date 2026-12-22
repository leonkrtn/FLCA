import { describe, expect, it } from "vitest";
import { listeLesen, zurueckZiel } from "./herkunft";

describe("listeLesen", () => {
  it("nimmt bekannte Listen und den Tag auf „Heute“", () => {
    expect(listeLesen("/app/anfragen")).toBe("/app/anfragen");
    expect(listeLesen("/app?tag=2026-12-24")).toBe("/app?tag=2026-12-24");
  });
  it("weist alles andere ab", () => {
    for (const x of [null, 5, "/admin", "https://boese.example", "//boese.example", "/app/termine/1", "/app/../admin"]) expect(listeLesen(x)).toBeNull();
    expect(listeLesen("/app?tag=morgen")).toBe("/app");
    expect(listeLesen("/app/suche?q=Muster")).toBe("/app/suche");
  });
});

describe("zurueckZiel", () => {
  it("führt zur gemerkten Liste, sonst zum Standard", () => {
    expect(zurueckZiel("/app/team", "/app")).toBe("/app/team");
    expect(zurueckZiel(null, "/app")).toBe("/app");
  });
});
