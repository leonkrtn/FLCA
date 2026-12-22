import "server-only";
import { DbFehler, dbRoh } from "../supabase/admin";
import type { Personalkosten } from "./regeln";

/** Fehlt die Tabelle, ist die Migration 20261223100000 noch nicht ausgeführt. */
export const kostenFehlen = (code?: string) => code === "42P01" || code === "PGRST205";

/**
 * Hinterlegte Kosten einer Person. Nur nach `benutzerMitRecht("personal")` aufrufen (Inhaber): Weder das Büro noch
 * die Person selbst sieht sie, deshalb stehen sie auch nicht in `profile`.
 */
export async function personalkostenVon(id: string): Promise<{ kosten: Personalkosten | null; unmigriert: boolean }> {
  const { data, error } = await dbRoh().from("personalkosten").select("*").eq("profil_id", id).maybeSingle();
  if (error) {
    if (kostenFehlen(error.code)) return { kosten: null, unmigriert: true };
    throw new DbFehler(error, { tabelle: "personalkosten" });
  }
  if (!data) return { kosten: null, unmigriert: false };
  return {
    kosten: {
      // Ohne die Migration 20261224100000 gibt es die Spalten nicht, dann ist alles ein Monatsgehalt
      lohnart: data.lohnart === "stunde" ? "stunde" : "monat",
      gehalt_monat_cent: Number(data.gehalt_monat_cent),
      stundenlohn_cent: data.stundenlohn_cent ?? null,
      nebenkosten_prozent: Number(data.nebenkosten_prozent),
      sonderzahlung_jahr_cent: Number(data.sonderzahlung_jahr_cent),
      fehltage: data.fehltage,
    },
    unmigriert: false,
  };
}
