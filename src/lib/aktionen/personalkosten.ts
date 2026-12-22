"use server";

import { revalidatePath } from "next/cache";
import { benutzerMitRecht } from "../auth";
import { centAus, type Ergebnis, text, zahl } from "../forms";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";

/** Kosten einer Person hinterlegen (nur Inhaber). Leeres Gehalt nimmt den Eintrag wieder heraus. */
export async function personalkostenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  // Ohne `fd`: Sonst kämen bei einem Fehler die Gehaltsangaben mit der Antwort zurück, und die Felder behalten sie ohnehin.
  return sicher(null, async () => {
    const b = await benutzerMitRecht("personal");
    const gehalt = centAus(fd, "gehalt");
    const fehler: Record<string, string> = {};
    if (!text(fd, "gehalt")) {
      await db().from("personalkosten").delete().eq("profil_id", id);
      revalidatePath(`/admin/mitarbeiter/${id}`);
      return { status: "ok", meldung: "Kein Gehalt hinterlegt." };
    }
    const nebenkosten = zahl(fd, "nebenkosten");
    const sonder = text(fd, "sonderzahlung") ? centAus(fd, "sonderzahlung") : 0;
    const fehltage = zahl(fd, "fehltage");
    if (gehalt === null || gehalt < 0 || gehalt > 10_000_000) fehler.gehalt = "Bitte das Bruttogehalt im Monat eingeben, z. B. 3.200.";
    if (nebenkosten === null || nebenkosten < 0 || nebenkosten > 100) fehler.nebenkosten = "Bitte einen Wert von 0 bis 100 eingeben.";
    if (sonder === null || sonder < 0 || sonder > 100_000_000) fehler.sonderzahlung = "Bitte einen Betrag eingeben oder leer lassen.";
    if (fehltage === null || fehltage < 0 || fehltage > 200) fehler.fehltage = "Bitte die Tage im Jahr eingeben, z. B. 15.";
    if (Object.keys(fehler).length) return { status: "fehler", meldung: Object.values(fehler).join(" "), fehler };
    await db().from("personalkosten").upsert({
      profil_id: id,
      gehalt_monat_cent: gehalt,
      nebenkosten_prozent: nebenkosten,
      sonderzahlung_jahr_cent: sonder,
      fehltage: Math.round(fehltage!),
      geaendert_am: new Date().toISOString(),
      geaendert_von: b.id,
    });
    revalidatePath(`/admin/mitarbeiter/${id}`);
    return { status: "ok", meldung: "Gespeichert." };
  });
}
