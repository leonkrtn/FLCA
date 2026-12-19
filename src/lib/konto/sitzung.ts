import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { einstellungen } from "../einstellungen";
import { KONFIGURIERT } from "../env";
import { melden } from "../ereignisse";
import { weich } from "../fehler";
import { db } from "../supabase/admin";
import { sitzung } from "../supabase/server";

/**
 * Kundenkonto auf der Website (/konto). Kunden und Mitarbeiter teilen sich Supabase Auth; ein Kundenkonto trägt
 * `app_metadata.art = "kunde"` (setzt nur der Server in `codeAnfordern`) und hat kein Profil (Trigger
 * `neues_profil` überspringt es). Umgekehrt meldet sich ein Mitarbeiterkonto nie per Code an.
 *
 * Verknüpft wird über die E-Mail-Adresse (durch den Code bestätigt) mit genau einer Zeile in `kunden`
 * (`konto_id`). Ab `konto_seit` zählen Besuche und Punkte (Wunsch des Betreibers: nichts rückwirkend).
 */

export const KUNDE_FELDER = "id, nummer, name, email, telefon, strasse, plz, ort, konto_seit, in_kartei";

export type KontoKunde = {
  id: string;
  nummer: number;
  name: string;
  email: string;
  telefon: string;
  strasse: string;
  plz: string;
  ort: string;
  konto_seit: string;
  in_kartei: boolean;
};

export type Konto = { userId: string; email: string; kunde: KontoKunde };

export const istKundenkonto = (user: { app_metadata?: Record<string, unknown> } | null | undefined) => user?.app_metadata?.art === "kunde";

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (z) => `\\${z}`);

/**
 * Sucht oder legt die Kundenzeile zum Konto an. Erst eine schon verknüpfte, dann ein Kunde aus der Kartei mit
 * derselben Adresse (bei mehreren der zuletzt angelegte), sonst ein neuer Kunde. Kunden außerhalb der Kartei
 * (`in_kartei = false`) zählen nicht als Treffer: Sie wollten ausdrücklich nicht gespeichert werden.
 */
export async function kontoVerknuepfen(userId: string, email: string): Promise<KontoKunde> {
  const { data: schon } = await db().from("kunden").select(KUNDE_FELDER).eq("konto_id", userId).maybeSingle();
  if (schon) return schon as KontoKunde;
  const jetzt = new Date().toISOString();
  const { data: treffer } = await db()
    .from("kunden")
    .select("id")
    .ilike("email", escapeLike(email))
    .eq("in_kartei", true)
    .is("konto_id", null)
    .order("erstellt_am", { ascending: false })
    .limit(1);
  if (treffer?.length) {
    const { data } = await db().from("kunden").update({ konto_id: userId, konto_seit: jetzt }).eq("id", treffer[0].id).select(KUNDE_FELDER).single();
    await melden("konto.angelegt", { kunde_id: treffer[0].id, verknuepft: true });
    return data as KontoKunde;
  }
  const { data } = await db().from("kunden").insert({ name: "", email, konto_id: userId, konto_seit: jetzt }).select(KUNDE_FELDER).single();
  await melden("konto.angelegt", { kunde_id: (data as KontoKunde).id, verknuepft: false });
  return data as KontoKunde;
}

/** Das angemeldete Kundenkonto oder null (auch für Mitarbeiter, die sich mit Passwort angemeldet haben). */
export const aktuellesKonto = cache(async (): Promise<Konto | null> => {
  if (!KONFIGURIERT.supabase || !KONFIGURIERT.supabaseAdmin) return null;
  const {
    data: { user },
  } = await (await sitzung()).auth.getUser();
  if (!user?.email || !istKundenkonto(user)) return null;
  if (!(await einstellungen()).kundenkonto.aktiv) return null;
  // Ohne Migration „kundenkonto“ (Spalte konto_id fehlt) wie abgemeldet; der Fehler landet im Protokoll.
  const email = user.email;
  return weich(async () => ({ userId: user.id, email, kunde: await kontoVerknuepfen(user.id, email) }), null, "Kundenkonto laden");
});

/** Für Seiten und Aktionen unter /konto: ohne Konto zur Anmeldung (Aktionen werfen, damit das Formular bleibt). */
export async function kontoPflicht(): Promise<Konto> {
  const konto = await aktuellesKonto();
  if (konto) return konto;
  if ((await headers()).has("next-action")) throw new Error("Sie sind nicht mehr angemeldet. Bitte melden Sie sich neu an.");
  redirect("/konto/anmelden");
}
