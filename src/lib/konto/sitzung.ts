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
 * Sucht die Kundenzeile zum Konto. Erst eine schon verknüpfte, dann ein Kunde aus der Kartei mit derselben Adresse
 * (bei mehreren der zuletzt angelegte). Kunden außerhalb der Kartei (`in_kartei = false`) zählen nicht als Treffer:
 * Sie wollten ausdrücklich nicht gespeichert werden. Ohne Treffer null: Neue Kunden legt erst `kontoAnlegen` an, wenn
 * Name und Anschrift da sind, sonst sammeln sich leere Kunden in der Kartei.
 */
export async function kontoVerknuepfen(userId: string, email: string): Promise<KontoKunde | null> {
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
  return null;
}

/** Neues Konto fertig anlegen: mit Name und Anschrift, die der Kunde gerade eingegeben hat. */
export async function kontoAnlegen(userId: string, email: string, daten: Pick<KontoKunde, "name" | "telefon" | "strasse" | "plz" | "ort">): Promise<void> {
  // Schon da: ein zweiter Klick, inzwischen vom Büro angelegt, oder ein leeres Konto von früher
  const da = await kontoVerknuepfen(userId, email);
  if (da) {
    if (!da.name.trim()) await db().from("kunden").update(daten).eq("id", da.id);
    return;
  }
  const { data } = await db().from("kunden").insert({ ...daten, email, konto_id: userId, konto_seit: new Date().toISOString() }).select("id").single();
  await melden("konto.angelegt", { kunde_id: data!.id, verknuepft: false });
}

/** Wer mit Code angemeldet ist, auch wenn Name und Anschrift noch fehlen (`kunde` dann null oder ohne Namen). */
export const angemeldet = cache(async (): Promise<{ userId: string; email: string; kunde: KontoKunde | null } | null> => {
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

/** Das fertige Kundenkonto oder null (auch für Mitarbeiter, die sich mit Passwort angemeldet haben). */
export async function aktuellesKonto(): Promise<Konto | null> {
  const a = await angemeldet();
  return a?.kunde?.name.trim() ? { ...a, kunde: a.kunde } : null;
}

/**
 * Für Seiten und Aktionen unter /konto: ohne Anmeldung zur Anmeldung, ohne Angaben zum Anlegen (Aktionen werfen, damit
 * das Formular bleibt).
 */
export async function kontoPflicht(): Promise<Konto> {
  const konto = await aktuellesKonto();
  if (konto) return konto;
  if ((await headers()).has("next-action")) throw new Error("Sie sind nicht mehr angemeldet. Bitte melden Sie sich neu an.");
  redirect((await angemeldet()) ? "/konto/anlegen" : "/konto/anmelden");
}
