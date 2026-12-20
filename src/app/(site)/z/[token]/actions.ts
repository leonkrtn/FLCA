"use server";

import { redirect } from "next/navigation";
import { type Ergebnis, ja } from "@/lib/forms";
import { imLimit } from "@/lib/limit";
import { sicher } from "@/lib/sicher";
import { bezahlenStarten, ZahlungFehler } from "@/lib/zahlung/daten";

/** Weiter zur Bezahlseite des Anbieters. Zahlungspflichtig: AGB müssen bestätigt sein, beim vollen Betrag auch der Beginn vor Ablauf der Widerrufsfrist. */
export async function bezahlen(token: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(
    fd,
    async (): Promise<Ergebnis> => {
      if (!ja(fd, "agb")) return { status: "fehler", fehler: { agb: "Bitte bestätigen Sie die AGB." } };
      const art = fd.get("art") === "voll" ? "voll" : "anzahlung";
      if (art === "voll" && !ja(fd, "vorab")) return { status: "fehler", fehler: { vorab: "Bitte bestätigen Sie, dass wir vor Ablauf der Widerrufsfrist beginnen sollen." } };
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Bitte gleich noch einmal versuchen." };
      try {
        ziel = await bezahlenStarten(token, art, ja(fd, "vorab"));
      } catch (fehler) {
        if (fehler instanceof ZahlungFehler) return { status: "fehler", meldung: fehler.message };
        throw fehler;
      }
      return { status: "ok" };
    },
    true,
  );
  if (ziel) redirect(ziel);
  return e;
}
