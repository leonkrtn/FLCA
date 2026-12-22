import "server-only";
import { benutzerMitRecht } from "../auth";
import { db } from "../supabase/admin";
import { fahrzeugakteLaden, type Fahrzeugakte, ohnePreise } from "./daten";

/**
 * Fahrzeugakte in der Team-App: immer ohne Preise und nur über einen eigenen Auftrag. Eine Adresse mit der Kennung
 * des Fahrzeugs gibt es dort nicht, sonst könnte sich jemand durch die ganze Kartei klicken.
 */
export async function akteZumAuftrag(terminId: string): Promise<Fahrzeugakte | null> {
  const b = await benutzerMitRecht("werkstatt");
  if (!/^[0-9a-f-]{36}$/i.test(terminId)) return null;
  const { data: t } = await db().from("termine").select("fahrzeug_id, zugewiesen_an, status").eq("id", terminId).maybeSingle();
  if (!t?.fahrzeug_id || !["bestaetigt", "erledigt"].includes(t.status as string)) return null;
  if (b.rolle === "mitarbeiter" && t.zugewiesen_an !== b.id) return null;
  const a = await fahrzeugakteLaden(t.fahrzeug_id as string);
  return a ? ohnePreise(a) : null;
}
