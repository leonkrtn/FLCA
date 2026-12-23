"use server";

import { revalidatePath } from "next/cache";
import { benutzerMitRecht } from "../auth";
import type { Ergebnis } from "../forms";
import { PUSH_THEMEN, type PushThema, themaSetzen } from "../push-themen";
import { pushSenden } from "../services/push";
import { db, DbFehler, dbRoh } from "../supabase/admin";

/** Trägt ein Gerät ein (oder aktualisiert es). `test`: Bestätigung per Push, beim stillen Abgleich nicht. */
export async function pushAbonnieren(abo: { endpoint: string; keys: { p256dh: string; auth: string } }, geraet: string, test = true): Promise<{ ok: boolean }> {
  const b = await benutzerMitRecht("werkstatt");
  if (!/^https:\/\//.test(abo.endpoint) || !abo.keys?.p256dh || !abo.keys?.auth) return { ok: false };
  await db().from("push_abos").upsert({ profil_id: b.id, endpoint: abo.endpoint, p256dh: abo.keys.p256dh, auth: abo.keys.auth, geraet: geraet.slice(0, 120) }, { onConflict: "endpoint" });
  if (test) await pushSenden({ profile: [b.id] }, { titel: "Push ist an", text: "So sehen Benachrichtigungen aus.", url: "/app" });
  return { ok: true };
}

export async function pushAbmelden(endpoint: string): Promise<void> {
  const b = await benutzerMitRecht("werkstatt");
  await db().from("push_abos").delete().eq("endpoint", endpoint).eq("profil_id", b.id);
}

/** Ein Thema für die angemeldete Person an- oder ausschalten (Werkstatt-App unter „Mehr“). */
export async function pushThemaSchalten(thema: PushThema, an: boolean): Promise<{ ok: boolean; meldung?: string }> {
  const b = await benutzerMitRecht("termine");
  if (!PUSH_THEMEN.some((t) => t.schluessel === thema && b.rolle && t.rollen.includes(b.rolle))) return { ok: false, meldung: "Dieses Thema gibt es nicht." };
  const { data } = await db().from("profile").select("*").eq("id", b.id).single();
  const { error } = await dbRoh().from("profile").update({ push_aus: themaSetzen(data?.push_aus, thema, an === true) }).eq("id", b.id);
  if (error && ["42703", "PGRST204"].includes(error.code)) return { ok: false, meldung: "Dafür fehlt in der Datenbank noch die Migration 20261225100000_push_themen.sql." };
  if (error) throw new DbFehler(error, { tabelle: "profile" });
  // Sonst steht der Schalter nach „zurück“ kurz wieder auf dem alten Stand
  revalidatePath("/app/mehr");
  return { ok: true };
}

/** Test-Push an alle Geräte der angemeldeten Person, um zu prüfen, ob Benachrichtigungen ankommen. */
export async function pushTest(_v: Ergebnis): Promise<Ergebnis> {
  const b = await benutzerMitRecht("werkstatt");
  const { count } = await db().from("push_abos").select("id", { count: "exact", head: true }).eq("profil_id", b.id);
  if (!count) return { status: "fehler", meldung: "Auf keinem Gerät ist Push eingeschaltet. Bitte oben einschalten." };
  await pushSenden({ profile: [b.id] }, { titel: "Test", text: "Push-Nachrichten kommen auf diesem Gerät an.", url: b.rolle === "mitarbeiter" ? "/team/mehr" : "/app/mehr", tag: "test" });
  return { status: "ok", meldung: `Gesendet an ${count === 1 ? "1 Gerät" : `${count} Geräte`}. Kommt nichts an, die Mitteilungen für die App in den iPhone-Einstellungen prüfen.` };
}
