import { describe, expect, it } from "vitest";
import { PUSH_THEMEN, themaSetzen, willPush } from "./push-themen";

describe("Push-Themen", () => {
  it("schickt alles, was nicht abgeschaltet ist", () => {
    expect(willPush([], "team")).toBe(true);
    expect(willPush(["team"], "team")).toBe(false);
    expect(willPush(["team"], "anfragen")).toBe(true);
  });
  it("schickt Nachrichten ohne Thema und ohne die Migration immer", () => {
    expect(willPush(PUSH_THEMEN.map((t) => t.schluessel), undefined)).toBe(true);
    expect(willPush(undefined, "team")).toBe(true);
  });
  it("schaltet einzeln und wirft Unbekanntes hinaus", () => {
    expect(themaSetzen(["geraete", "gibtsnicht"], "anfragen", false)).toEqual(["anfragen", "geraete"]);
    expect(themaSetzen(["geraete"], "geraete", true)).toEqual([]);
    expect(themaSetzen(undefined, "morgen", false)).toEqual(["morgen"]);
  });
});
