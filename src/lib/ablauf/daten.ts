import "server-only";
import type { Benutzer } from "../auth";
import { datumZeit, zeit } from "../format";
import { berlinDatum } from "../zeit";
import { db, dbRoh, DbFehler } from "../supabase/admin";
import { leistungIdsVon, type Termin } from "../termine";
import { blattAufteilen, druckLayout, istDruckLayout, type BlattSeite, type DruckLayout } from "./blatt";

/**
 * Ablaufpläne laden. Ein Plan hängt an einem Termin oder steht für sich; Punkte, Fotos, Kommentare und Scans
 * gehören zu ihm. Schreiben nur über `src/lib/aktionen/ablauf.ts`. Vor der Migration „ablaufplaene“ liefern die
 * Listen leer (`TABELLE_FEHLT`), damit Termin- und Team-Seiten nicht umfallen.
 */

export const TABELLE_FEHLT = ["42P01", "PGRST205"];
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AblaufTermin = {
  id: string;
  beginn: string | null;
  ende: string | null;
  status: Termin["status"];
  leistung_name: string;
  zugewiesen_an: string | null;
  fahrzeug: { kennzeichen: string; marke_modell: string } | null;
  kunde: { name: string } | null;
  mitarbeiter: { name: string } | null;
};

export type Ablaufplan = {
  id: string;
  nummer: number;
  titel: string;
  termin_id: string | null;
  zugewiesen_an: string | null;
  hinweis: string;
  erledigt_am: string | null;
  erledigt_von: string | null;
  erstellt_am: string;
  termin: AblaufTermin | null;
  person: { name: string } | null;
  abschluss: { name: string } | null;
};

export type AblaufPunkt = {
  id: string;
  plan_id: string;
  position: number;
  text: string;
  erledigt_am: string | null;
  erledigt_von: string | null;
  per_scan: boolean;
  ergaenzt_von: string | null;
  erlediger: { name: string } | null;
  ergaenzer: { name: string } | null;
  fotos: { id: string; url: string }[];
};

export type AblaufKommentar = { id: string; text: string; erstellt_am: string; profil: { name: string } | null };
export type AblaufScan = { id: string; seite: number; url: string; notizen_url: string | null; erstellt_am: string; ergebnis: Record<string, unknown>; profil: { name: string } | null };

const PLAN_FELDER =
  "*, termin:termine(id, beginn, ende, status, leistung_name, zugewiesen_an, fahrzeug:fahrzeuge(kennzeichen, marke_modell), kunde:kunden(name), mitarbeiter:profile!termine_zugewiesen_an_fkey(name)), person:profile!ablaufplaene_zugewiesen_an_fkey(name), abschluss:profile!ablaufplaene_erledigt_von_fkey(name)";

/** Wer am Plan arbeitet: mit Termin die Person am Termin, sonst die am Plan eingetragene. */
export const zustaendig = (p: Pick<Ablaufplan, "termin" | "zugewiesen_an">) => (p.termin ? p.termin.zugewiesen_an : p.zugewiesen_an);
export const personName = (p: Pick<Ablaufplan, "termin" | "person">) => (p.termin ? p.termin.mitarbeiter?.name : p.person?.name) ?? null;

/** Inhaber und Büro sehen alle Pläne, Mitarbeiter nur die, an denen sie arbeiten. */
export function darfPlan(b: Pick<Benutzer, "id" | "rolle">, p: Pick<Ablaufplan, "termin" | "zugewiesen_an">): boolean {
  return b.rolle !== "mitarbeiter" || zustaendig(p) === b.id;
}

export async function signiert(pfade: string[]): Promise<string[]> {
  if (!pfade.length) return [];
  const { data } = await db().storage.from("ablauf").createSignedUrls(pfade, 3600);
  return pfade.map((_, i) => data?.[i]?.signedUrl ?? "");
}

export async function planLaden(id: string): Promise<Ablaufplan | null> {
  if (!UUID.test(id)) return null;
  const { data } = await db().from("ablaufplaene").select(PLAN_FELDER).eq("id", id).maybeSingle();
  return (data as Ablaufplan | null) ?? null;
}

/** Plan am Termin; null auch vor der Migration. */
export async function planZumTermin(terminId: string): Promise<(Ablaufplan & { offen: number; gesamt: number }) | null> {
  const { data, error } = await dbRoh().from("ablaufplaene").select(`${PLAN_FELDER}, punkte:ablauf_punkte(erledigt_am)`).eq("termin_id", terminId).maybeSingle();
  if (error && TABELLE_FEHLT.includes(error.code)) return null;
  if (error) throw new DbFehler(error, { tabelle: "ablaufplaene" });
  if (!data) return null;
  const punkte = (data as { punkte: { erledigt_am: string | null }[] }).punkte ?? [];
  return { ...(data as Ablaufplan), gesamt: punkte.length, offen: punkte.filter((p) => !p.erledigt_am).length };
}

export async function punkteLaden(planId: string): Promise<AblaufPunkt[]> {
  const { data } = await db()
    .from("ablauf_punkte")
    .select("*, erlediger:profile!ablauf_punkte_erledigt_von_fkey(name), ergaenzer:profile!ablauf_punkte_ergaenzt_von_fkey(name), fotos:ablauf_fotos(id, pfad, erstellt_am)")
    .eq("plan_id", planId)
    .order("position")
    .order("erstellt_am");
  const roh = (data ?? []) as (Omit<AblaufPunkt, "fotos"> & { fotos: { id: string; pfad: string; erstellt_am: string }[] })[];
  const alle = roh.flatMap((p) => [...p.fotos].sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am)));
  const urls = await signiert(alle.map((f) => f.pfad));
  const url = new Map(alle.map((f, i) => [f.id, urls[i]]));
  return roh.map((p) => ({ ...p, fotos: [...p.fotos].sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am)).map((f) => ({ id: f.id, url: url.get(f.id) ?? "" })) }));
}

export async function kommentareLaden(planId: string): Promise<AblaufKommentar[]> {
  const { data } = await db().from("ablauf_kommentare").select("id, text, erstellt_am, profil:profile(name)").eq("plan_id", planId).order("erstellt_am");
  return (data ?? []) as unknown as AblaufKommentar[];
}

export async function scansLaden(planId: string): Promise<AblaufScan[]> {
  const { data } = await db().from("ablauf_scans").select("id, seite, pfad, notizen_pfad, erstellt_am, ergebnis, profil:profile(name)").eq("plan_id", planId).order("erstellt_am", { ascending: false });
  const liste = (data ?? []) as unknown as (Omit<AblaufScan, "url" | "notizen_url"> & { pfad: string; notizen_pfad: string | null })[];
  const urls = await signiert(liste.flatMap((s) => [s.pfad, s.notizen_pfad ?? s.pfad]));
  return liste.map((s, i) => ({ ...s, url: urls[i * 2], notizen_url: s.notizen_pfad ? urls[i * 2 + 1] : null }));
}

export type PlanZeile = Ablaufplan & { gesamt: number; offen: number };

/** Liste für die Verwaltung. `unmigriert`: Die Tabellen gibt es noch nicht. */
export async function plaeneListe(ansicht: "offen" | "erledigt" | "alle", suche = ""): Promise<{ plaene: PlanZeile[]; unmigriert: boolean }> {
  // Gesucht wird in der Datenbank über alle Pläne, nicht auf den ersten 300 (Fehlerbuch)
  let q = (suche ? dbRoh().rpc("ablaufplaene_suchen", { suche }) : dbRoh().from("ablaufplaene"))
    .select(`${PLAN_FELDER}, punkte:ablauf_punkte(erledigt_am)`)
    .order("erstellt_am", { ascending: false })
    .limit(300);
  if (ansicht === "offen") q = q.is("erledigt_am", null);
  if (ansicht === "erledigt") q = q.not("erledigt_am", "is", null);
  const { data, error } = await q;
  if (error && TABELLE_FEHLT.includes(error.code)) return { plaene: [], unmigriert: true };
  if (error) throw new DbFehler(error, { tabelle: "ablaufplaene" });
  const plaene = ((data ?? []) as unknown as (Ablaufplan & { punkte: { erledigt_am: string | null }[] })[]).map(({ punkte, ...p }) => ({
    ...p,
    gesamt: punkte.length,
    offen: punkte.filter((x) => !x.erledigt_am).length,
  }));
  return { plaene, unmigriert: false };
}

/** Offene Pläne ohne Termin, die dieser Person zugeteilt sind (Team-App, Startseite). */
export async function meineFreienPlaene(profil: string): Promise<PlanZeile[]> {
  const { data, error } = await dbRoh()
    .from("ablaufplaene")
    .select(`${PLAN_FELDER}, punkte:ablauf_punkte(erledigt_am)`)
    .eq("zugewiesen_an", profil)
    .is("termin_id", null)
    .is("erledigt_am", null)
    .order("erstellt_am");
  if (error && TABELLE_FEHLT.includes(error.code)) return [];
  if (error) throw new DbFehler(error, { tabelle: "ablaufplaene" });
  return ((data ?? []) as (Ablaufplan & { punkte: { erledigt_am: string | null }[] })[]).map(({ punkte, ...p }) => ({ ...p, gesamt: punkte.length, offen: punkte.filter((x) => !x.erledigt_am).length }));
}

/**
 * Vorschlag für die Punkte eines neuen Plans am Termin: die Schritte aller Leistungen aus der Preisliste, in der
 * Reihenfolge der Leistungen. Hat eine Leistung keine Schritte, steht ihr Name als ein Punkt da; ohne
 * Leistungen die Positionen des Werkstattauftrags.
 */
export async function schritteFuerTermin(t: Pick<Termin, "leistung_ids" | "leistung_id" | "leistung_name" | "auftrag_positionen">): Promise<string[]> {
  const ids = leistungIdsVon(t);
  if (ids.length) {
    const { data, error } = await dbRoh().from("leistungen").select("id, name, ablauf_schritte").in("id", ids);
    if (error && !["42703", "PGRST204"].includes(error.code)) throw new DbFehler(error, { tabelle: "leistungen" });
    const liste = (data ?? []) as { id: string; name: string; ablauf_schritte?: string[] }[];
    const schritte = ids.flatMap((id) => {
      const l = liste.find((x) => x.id === id);
      if (!l) return [];
      return l.ablauf_schritte?.length ? l.ablauf_schritte : [l.name];
    });
    if (schritte.length) return schritte;
  }
  const positionen = (t.auftrag_positionen ?? []).filter((p) => !p.rabatt).map((p) => p.text).filter(Boolean);
  return positionen.length ? positionen : [t.leistung_name].filter(Boolean);
}

/** Vorlage einer einzelnen Leistung (für Pläne ohne Termin). */
export async function schritteDerLeistung(id: string): Promise<string[]> {
  if (!UUID.test(id)) return [];
  const { data } = await dbRoh().from("leistungen").select("name, ablauf_schritte").eq("id", id).maybeSingle();
  if (!data) return [];
  const l = data as { name: string; ablauf_schritte?: string[] };
  return l.ablauf_schritte?.length ? l.ablauf_schritte : [l.name];
}

export async function druckLaden(id: string): Promise<{ id: string; plan_id: string; layout: DruckLayout } | null> {
  if (!UUID.test(id)) return null;
  const { data } = await db().from("ablauf_drucke").select("id, plan_id, layout").eq("id", id).maybeSingle();
  if (!data || !istDruckLayout(data.layout)) return null;
  return data as { id: string; plan_id: string; layout: DruckLayout };
}

/** „AP 12“ */
export const planNummer = (p: Pick<Ablaufplan, "nummer">) => `AP ${p.nummer}`;

/**
 * Für den Ausdruck: Seiten aufteilen und die Lage der Kästen festhalten. Nur aus der PDF-Route (dort ist das
 * Recht geprüft), nie aus einer Server Action.
 */
export async function druckAnlegen(planId: string, punkte: { id: string; text: string; erledigt: boolean }[], von: string): Promise<{ id: string; seiten: BlattSeite[] }> {
  const seiten = blattAufteilen(punkte);
  const { data } = await db().from("ablauf_drucke").insert({ plan_id: planId, layout: druckLayout(seiten), erstellt_von: von }).select("id").single();
  return { id: (data as { id: string }).id, seiten };
}

/** Für die Checkliste: wer wann abgehakt hat, in einem Satz. Am selben Tag nur die Uhrzeit. */
export function punktAnsicht(p: AblaufPunkt, ich: string) {
  const wann = p.erledigt_am ? (berlinDatum(new Date(p.erledigt_am)) === berlinDatum() ? zeit(p.erledigt_am) : datumZeit(p.erledigt_am)) : "";
  const wer = p.per_scan ? ["laut Blatt", p.erlediger?.name].filter(Boolean).join(" · ") : [p.erlediger?.name, wann].filter(Boolean).join(" · ");
  return { id: p.id, text: p.text, erledigt: Boolean(p.erledigt_am), wer, ergaenzt: p.ergaenzer?.name ?? null, eigen: p.ergaenzt_von === ich, fotos: p.fotos };
}
