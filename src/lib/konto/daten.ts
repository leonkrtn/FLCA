import "server-only";
import { weich } from "../fehler";
import { fehlendeAngaben } from "../fahrzeug-daten";
import { offenerBetrag } from "../rechnung/korrektur";
import { db, dbRoh } from "../supabase/admin";

/**
 * Was das Kundenkonto zeigt. Jede Abfrage filtert auf den Kunden des Kontos; die Seiten bekommen die Kunden-Id
 * nur aus `kontoPflicht()`, nie aus der Adresse.
 */

export type KontoTermin = {
  id: string;
  token: string;
  status: string;
  beginn: string | null;
  leistung_name: string;
  auftrag_nummer: string | null;
  fahrzeug: { kennzeichen: string } | null;
};

export async function kontoTermine(kundeId: string): Promise<KontoTermin[]> {
  const { data } = await db()
    .from("termine")
    .select("id, token, status, beginn, leistung_name, auftrag_nummer, fahrzeug:fahrzeuge(kennzeichen)")
    .eq("kunde_id", kundeId)
    .order("beginn", { ascending: false, nullsFirst: true })
    .limit(100);
  return (data ?? []) as unknown as KontoTermin[];
}

export async function kontoKvs(kundeId: string) {
  const { data } = await db()
    .from("kostenvoranschlaege")
    .select("id, token, nummer, status, summe_brutto_cent, gueltig_bis, datum")
    .eq("kunde_id", kundeId)
    .in("status", ["offen", "angenommen"])
    .not("nummer", "is", null)
    .order("erstellt_am", { ascending: false })
    .limit(30);
  return (data ?? []) as { id: string; token: string; nummer: string; status: string; summe_brutto_cent: number; gueltig_bis: string | null; datum: string | null }[];
}

export async function kontoRechnungen(kundeId: string) {
  const { data } = await db()
    .from("rechnungen")
    .select("id, token, nummer, status, rechnungsdatum, summe_brutto_cent, bereits_bezahlt_cent, bezahlt_am, storno_zu")
    .eq("kunde_id", kundeId)
    .in("status", ["gestellt", "bezahlt", "storniert"])
    .order("rechnungsdatum", { ascending: false })
    .limit(100);
  return ((data ?? []) as { id: string; token: string; nummer: string; status: string; rechnungsdatum: string; summe_brutto_cent: number; bereits_bezahlt_cent: number | null; bezahlt_am: string | null; storno_zu: string | null }[]).map(
    (r) => ({ ...r, offen: r.status === "gestellt" && !r.storno_zu ? Math.max(0, offenerBetrag(r)) : 0 }),
  );
}

export type KontoFahrzeug = {
  id: string;
  kennzeichen: string;
  marke_modell: string;
  marke: string;
  modell: string;
  fin: string;
  hsn: string;
  tsn: string;
  motorcode: string;
  erstzulassung: string;
  leistung_kw: number | null;
  hubraum_ccm: number | null;
  kraftstoff: string;
  hu_faellig: string;
  reifengroesse: string;
  km_stand: number | null;
  schein_pfad: string | null;
  fehlt: string[];
};

export async function kontoFahrzeuge(kundeId: string): Promise<KontoFahrzeug[]> {
  const { data } = await dbRoh().from("fahrzeuge").select("*").eq("kunde_id", kundeId).order("erstellt_am", { ascending: false });
  return ((data ?? []) as Omit<KontoFahrzeug, "fehlt">[]).map((f) => ({ ...f, fehlt: fehlendeAngaben(f) }));
}

export type KontoEinlagerung = {
  id: string;
  nummer: number;
  saison: string;
  reifen_marke: string;
  reifengroesse: string;
  dot: string;
  mit_felgen: boolean;
  anzahl: number;
  profil_vl: number | null;
  profil_vr: number | null;
  profil_hl: number | null;
  profil_hr: number | null;
  rdks_vorhanden?: boolean | null;
  rdks_typ?: string;
  rdks?: unknown;
  eingelagert_am: string;
  ausgelagert_am: string | null;
  fahrzeug: { kennzeichen: string } | null;
  fotos: string[];
};

/** Eingelagerte Räder mit Fotos (kurz gültige Links aus dem privaten Speicher). */
export async function kontoEinlagerungen(kundeId: string): Promise<KontoEinlagerung[]> {
  const { data } = await db().from("einlagerungen").select("*, fahrzeug:fahrzeuge(kennzeichen)").eq("kunde_id", kundeId).order("eingelagert_am", { ascending: false }).limit(30);
  const liste = (data ?? []) as unknown as Omit<KontoEinlagerung, "fotos">[];
  const fotos = await weich(
    async () =>
      liste.length ? (((await dbRoh().from("einlagerung_fotos").select("einlagerung_id, pfad").in("einlagerung_id", liste.map((e) => e.id)).order("erstellt_am")).data ?? []) as { einlagerung_id: string; pfad: string }[]) : [],
    [],
    "Fotos der Einlagerung (Konto)",
  );
  const signiert = fotos.length ? ((await db().storage.from("auftragsfotos").createSignedUrls(fotos.map((f) => f.pfad), 3600)).data ?? []) : [];
  return liste.map((e) => ({ ...e, fotos: fotos.map((f, i) => (f.einlagerung_id === e.id ? signiert[i]?.signedUrl ?? "" : "")).filter(Boolean) }));
}

/** Formulare (Achsvermessung, AU …), die für den Kunden freigegeben sind. Geöffnet über `formularDatei`. */
export async function kundenFormulare(terminIds: string[]): Promise<{ id: string; termin_id: string; art: string; erstellt_am: string }[]> {
  if (!terminIds.length) return [];
  return weich(
    async () =>
      ((await dbRoh().from("auftrag_formulare").select("id, termin_id, art, erstellt_am").in("termin_id", terminIds).eq("fuer_kunde", true).order("erstellt_am")).data ?? []) as {
        id: string;
        termin_id: string;
        art: string;
        erstellt_am: string;
      }[],
    [],
    "Formulare für den Kunden",
  );
}

/**
 * Ein freigegebenes Formular als Datei, nur wenn es zu einem der Termine gehört (Konto: Termine des Kunden,
 * Terminlink: dieser Termin). Sonst null.
 */
export async function formularDatei(id: string, terminIds: string[]): Promise<{ daten: Blob; art: string } | null> {
  if (!/^[0-9a-f-]{36}$/.test(id) || !terminIds.length) return null;
  const { data: f } = await dbRoh().from("auftrag_formulare").select("pfad, art, termin_id, fuer_kunde").eq("id", id).maybeSingle();
  if (!f || !f.fuer_kunde || !terminIds.includes(f.termin_id as string)) return null;
  const { data } = await db().storage.from("auftragsfotos").download(f.pfad as string);
  return data ? { daten: data, art: f.art as string } : null;
}
