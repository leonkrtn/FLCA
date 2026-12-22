"use server";

import { revalidatePath } from "next/cache";
import { benutzerMitRecht } from "../auth";
import { centAus, type Ergebnis, text, zahl } from "../forms";
import { sicher } from "../sicher";
import { DbFehler, dbRoh, db } from "../supabase/admin";

/** Kosten einer Person hinterlegen (nur Inhaber). Leeres Gehalt oder leerer Stundenlohn nimmt den Eintrag wieder heraus. */
export async function personalkostenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  // Ohne `fd`: Sonst kämen bei einem Fehler die Gehaltsangaben mit der Antwort zurück, und die Felder behalten sie ohnehin.
  return sicher(null, async () => {
    const b = await benutzerMitRecht("personal");
    const stunde = text(fd, "lohnart") === "stunde";
    const lohn = centAus(fd, "lohn");
    const fehler: Record<string, string> = {};
    if (!text(fd, "lohn")) {
      await db().from("personalkosten").delete().eq("profil_id", id);
      revalidatePath(`/admin/mitarbeiter/${id}`);
      return { status: "ok", meldung: "Keine Kosten hinterlegt." };
    }
    const nebenkosten = zahl(fd, "nebenkosten");
    const sonder = text(fd, "sonderzahlung") ? centAus(fd, "sonderzahlung") : 0;
    const fehltage = zahl(fd, "fehltage");
    // Eigene Grenzen je Lohnart, damit ein Monatsgehalt im Feld für den Stundenlohn auffällt und umgekehrt
    if (stunde && (lohn === null || lohn <= 0 || lohn > 50_000)) fehler.lohn = "Bitte den Bruttolohn je Stunde eingeben, z. B. 18,50.";
    if (!stunde && (lohn === null || lohn < 0 || lohn > 10_000_000)) fehler.lohn = "Bitte das Bruttogehalt im Monat eingeben, z. B. 3.200.";
    if (nebenkosten === null || nebenkosten < 0 || nebenkosten > 100) fehler.nebenkosten = "Bitte einen Wert von 0 bis 100 eingeben.";
    if (sonder === null || sonder < 0 || sonder > 100_000_000) fehler.sonderzahlung = "Bitte einen Betrag eingeben oder leer lassen.";
    if (fehltage === null || fehltage < 0 || fehltage > 200) fehler.fehltage = "Bitte die Tage im Jahr eingeben, z. B. 15.";
    if (Object.keys(fehler).length) return { status: "fehler", meldung: Object.values(fehler).join(" "), fehler };
    const zeile = {
      profil_id: id,
      gehalt_monat_cent: stunde ? 0 : lohn,
      nebenkosten_prozent: nebenkosten,
      sonderzahlung_jahr_cent: sonder,
      fehltage: Math.round(fehltage!),
      geaendert_am: new Date().toISOString(),
      geaendert_von: b.id,
    };
    const tabelle = () => dbRoh().from("personalkosten");
    let { error } = await tabelle().upsert({ ...zeile, lohnart: stunde ? "stunde" : "monat", stundenlohn_cent: stunde ? lohn : null });
    if (error && ["PGRST204", "42703"].includes(error.code)) {
      if (stunde) return { status: "fehler", meldung: "Für den Stundenlohn fehlt in der Datenbank noch die Migration 20261224100000_stundenlohn.sql." };
      ({ error } = await tabelle().upsert(zeile));
    }
    if (error) throw new DbFehler(error, { tabelle: "personalkosten" });
    revalidatePath(`/admin/mitarbeiter/${id}`);
    return { status: "ok", meldung: "Gespeichert." };
  });
}
