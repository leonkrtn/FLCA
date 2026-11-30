import { describe, expect, it } from "vitest";
import { darfPersonalVon } from "./rollen";

describe("Personalsachen einer Person", () => {
  it("Inhaber darf bei allen, auch bei sich", () => {
    expect(darfPersonalVon("inhaber", { rolle: "buero", eigen: false })).toBe(true);
    expect(darfPersonalVon("inhaber", { rolle: "inhaber", eigen: true })).toBe(true);
  });

  it("Büro darf bei Mitarbeitern und noch nicht Freigeschalteten", () => {
    expect(darfPersonalVon("buero", { rolle: "mitarbeiter", eigen: false })).toBe(true);
    expect(darfPersonalVon("buero", { rolle: null, eigen: false })).toBe(true);
  });

  it("Büro darf nicht bei Inhaber, Büro oder sich selbst", () => {
    expect(darfPersonalVon("buero", { rolle: "inhaber", eigen: false })).toBe(false);
    expect(darfPersonalVon("buero", { rolle: "buero", eigen: false })).toBe(false);
    expect(darfPersonalVon("buero", { rolle: "buero", eigen: true })).toBe(false);
  });

  it("Mitarbeiter dürfen nie", () => {
    expect(darfPersonalVon("mitarbeiter", { rolle: "mitarbeiter", eigen: false })).toBe(false);
    expect(darfPersonalVon(null, { rolle: "mitarbeiter", eigen: false })).toBe(false);
  });
});
