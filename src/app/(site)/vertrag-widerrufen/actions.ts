"use server";

import { type Ergebnis, FALLE, istEmail, text } from "@/lib/forms";
import { imLimit } from "@/lib/limit";
import { sicher } from "@/lib/sicher";
import { widerrufErklaeren } from "@/lib/widerruf";

/**
 * „Widerruf bestätigen“ (§ 356a Abs. 3 BGB). Name, Vertrag und E-Mail sind Pflicht (Abs. 2); mehr wird nicht
 * verlangt, damit der Widerruf nie an Formalien scheitert.
 */
export async function widerrufAbsenden(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      const name = text(fd, "name", 200);
      const vertrag = text(fd, "vertrag", 1000);
      const email = text(fd, "email", 200);
      const fehler: Record<string, string> = {};
      if (!name) fehler.name = "Bitte nennen Sie Ihren Namen.";
      if (!vertrag) fehler.vertrag = "Bitte nennen Sie den Vertrag, zum Beispiel Termin, Leistung oder Auftragsnummer.";
      if (!istEmail(email)) fehler.email = "An diese Adresse schicken wir die Eingangsbestätigung. Bitte prüfen Sie sie.";
      if (Object.keys(fehler).length) return { status: "fehler", fehler, werte: { name, vertrag, email } };
      // Nur die Falle, nicht die Zeit (`istSpam`): Vorausgefüllt schickt ein Kunde in unter zwei Sekunden ab, und ein
      // echter Widerruf darf nie still verloren gehen. Spam bekommt dieselbe Antwort, damit Bots nichts lernen.
      if (fd.get(FALLE)) return { status: "ok", meldung: "Ihr Widerruf ist bei uns eingegangen." };
      if ((await imLimit("widerruf")) === "limit") return { status: "fehler", meldung: "Bitte versuchen Sie es gleich noch einmal oder schreiben Sie uns eine E-Mail.", werte: { name, vertrag, email } };
      const { eingang } = await widerrufErklaeren({ name, vertrag, email, termin: text(fd, "termin", 64), kv: text(fd, "kv", 64) });
      return { status: "ok", meldung: `Ihr Widerruf ist am ${eingang} bei uns eingegangen. Die Bestätigung haben wir an ${email} geschickt.` };
    },
    true,
  );
}
