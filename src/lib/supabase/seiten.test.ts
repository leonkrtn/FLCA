import { expect, it } from "vitest";
import { alle } from "./seiten";

it("liest auch Datensätze jenseits der Supabase-Seitengrenze ohne Lücken oder Wiederholungen", async () => {
  for (const n of [0, 1000, 2031]) {
    const liste = Array.from({ length: n }, (_, i) => i);
    expect(await alle<number>(async (ab, bis) => ({ data: liste.slice(ab, bis + 1) }))).toEqual(liste);
  }
});
