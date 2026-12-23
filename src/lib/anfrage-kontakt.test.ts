import { describe, expect, it } from "vitest";
import { abweichend, nummerKern } from "./anfrage-kontakt";

describe("Angaben der Anfrage gegen die Kartei", () => {
  it("dieselbe Nummer in anderer Schreibweise weicht nicht ab", () => {
    for (const t of ["0171 1112223", "+49 171 1112223", "0049171/1112223", "+49 (0)171-1112223"]) expect(nummerKern(t)).toBe("01711112223");
    expect(abweichend({ name: "Otto Opfer", telefon: "0171 1112223" }, { name: " otto  opfer", telefon: "+49 171 1112223" })).toBe("");
  });
  it("nennt nur, was anders ist", () => {
    expect(abweichend({ name: "Otto Opfer", telefon: "0171 1" }, { name: "Eva Fremd", telefon: "0171 1" })).toBe("Eva Fremd");
    expect(abweichend({ name: "Otto Opfer", telefon: "0171 1" }, { name: "Eva Fremd", telefon: "0151 9" })).toBe("Eva Fremd, 0151 9");
  });
  it("was in der Kartei fehlt, weicht nicht ab", () => {
    expect(abweichend({ name: "Otto", telefon: "" }, { name: "Otto", telefon: "0151 9" })).toBe("");
  });
});
