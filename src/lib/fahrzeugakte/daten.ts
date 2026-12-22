import "server-only";
import { fruehereRechnungen } from "../altbestand/daten";
import { einstellungen } from "../einstellungen";
import { weich } from "../fehler";
import { kennzeichenNorm } from "../format";
import { kvStatusText } from "../rechnung/kostenvoranschlaege";
import { db, dbRoh } from "../supabase/admin";
import { berlinDatum } from "../zeit";
import { istZurueckgestellt, type Zusatzarbeit } from "../zusatz/regeln";
import {
  type AkteEintrag,
  type AkteMangel,
  type AkteRechnung,
  type AkteTermin,
  type Anstehend,
  anstehend,
  gehoertZu,
  gesamtkosten,
  historie,
  type KmPunkt,
  kmVerlauf,
  mangelStand,
} from "./regeln";

/** Lädt die Fahrzeugakte: alles zu einem Fahrzeug an einer Stelle, für Verwaltung, Team-App und PDF. */

export type AkteFahrzeug = {
  id: string;
  kunde_id: string | null;
  kennzeichen: string;
  marke_modell: string;
  fin: string;
  hsn: string;
  tsn: string;
  erstzulassung: string;
  motorcode: string;
  leistung_kw: number | null;
  hubraum_ccm: number | null;
  kraftstoff: string;
  getriebe: string;
  antrieb: string;
  farbcode: string;
  hu_faellig: string;
  reifengroesse: string;
  oel_spezifikation: string;
  km_stand: number | null;
  kunde: { id: string; name: string; firma: string } | null;
};

export type AkteFoto = { id: string; terminId: string; art: string; url: string; tag: string };
export type AkteKv = { id: string; nummer: string; stand: string; tag: string; cent: number };
export type AkteKommend = { id: string; beginn: string | null; leistung_name: string; status: string };

export type Fahrzeugakte = {
  fahrzeug: AkteFahrzeug;
  verlauf: AkteEintrag[];
  km: KmPunkt[];
  fotos: AkteFoto[];
  maengel: AkteMangel[];
  kvs: AkteKv[];
  kommend: AkteKommend[];
  anstehend: Anstehend[];
  /** Summe aller Rechnungen (brutto), null in der Fassung ohne Preise */
  kostenCent: number | null;
};

/** So viele Fotos zeigt die Akte höchstens (die jüngsten); ältere bleiben am Termin. */
const FOTOS = 60;

export async function fahrzeugakteLaden(id: string): Promise<Fahrzeugakte | null> {
  const { data } = await db().from("fahrzeuge").select("*, kunde:kunden(id, name, firma)").eq("id", id).maybeSingle();
  if (!data) return null;
  const f = data as unknown as AkteFahrzeug;
  const heute = berlinDatum();

  const { data: tm } = await db().from("termine").select("id, status, beginn, leistung_name, km_stand, auftrag_positionen").eq("fahrzeug_id", id).order("beginn", { ascending: false });
  const termine = ((tm ?? []) as Omit<AkteTermin, "tag">[]).map((t): AkteTermin => ({ ...t, tag: t.beginn ? berlinDatum(new Date(t.beginn)) : null }));
  const ids = termine.map((t) => t.id);
  const mitId = new Set(ids);

  // Belege hängen am Termin oder tragen nur das Kennzeichen; Letztere nur beim heutigen Halter gesucht
  const oder = [ids.length ? `termin_id.in.(${ids.join(",")})` : "", f.kunde_id ? `kunde_id.eq.${f.kunde_id}` : ""].filter(Boolean).join(",");
  const [e, re, kv, alt, meldungen, zusatz, fotoZeilen] = await Promise.all([
    einstellungen(),
    oder ? db().from("rechnungen").select("id, nummer, status, storno_zu, termin_id, rechnungsdatum, leistungsdatum, summe_brutto_cent, positionen, fahrzeug").neq("status", "entwurf").or(oder) : { data: [] },
    oder ? db().from("kostenvoranschlaege").select("id, nummer, status, gueltig_bis, datum, erstellt_am, termin_id, summe_brutto_cent, fahrzeug").neq("status", "entwurf").or(oder).order("erstellt_am", { ascending: false }) : { data: [] },
    f.kunde_id ? fruehereRechnungen(f.kunde_id) : [],
    ids.length ? weich(async () => (await db().from("auftrag_meldungen").select("id, termin_id, text, status, erstellt_am").eq("art", "befund").in("termin_id", ids)).data ?? [], [], "Befunde in der Fahrzeugakte") : [],
    ids.length ? zusatzarbeitenVon(ids) : [],
    ids.length ? db().from("termin_fotos").select("*").in("termin_id", ids).order("erstellt_am", { ascending: false }).limit(FOTOS) : { data: [] },
  ]);

  const rechnungen = ((re.data ?? []) as unknown as AkteRechnung[]).filter((r) => gehoertZu(r, mitId, f.kennzeichen));
  const frueher = alt.filter((a) => (a.fahrzeug_id ? a.fahrzeug_id === id : kennzeichenNorm(a.kennzeichen) !== "" && kennzeichenNorm(a.kennzeichen) === kennzeichenNorm(f.kennzeichen)));
  const verlauf = historie(termine, rechnungen, frueher);

  const statusVon = new Map(termine.map((t) => [t.id, t.status]));
  const maengel: AkteMangel[] = [
    ...zusatz
      .filter((z) => z.status !== "zurueckgezogen")
      .map((z) => {
        const terminStatus = statusVon.get(z.termin_id) ?? "";
        const zurueck = istZurueckgestellt(z, terminStatus);
        return { id: z.id, tag: berlinDatum(new Date(z.erstellt_am)), text: z.titel, stand: mangelStand(z, zurueck, terminStatus), offen: zurueck, terminId: z.termin_id, zusatzId: z.id, cent: Number(z.summe_brutto_cent) };
      }),
    // Was schon als Zusatzarbeit angeboten wurde, steht dort mit Antwort; hier nur der Rest
    ...(meldungen as { id: string; termin_id: string; text: string; status: string; erstellt_am: string }[])
      .filter((m) => !zusatz.some((z) => z.meldung_id === m.id && z.status !== "zurueckgezogen"))
      .map((m) => ({ id: m.id, tag: berlinDatum(new Date(m.erstellt_am)), text: m.text, stand: m.status === "erledigt" ? "erledigt" : "offen", offen: false, terminId: m.termin_id, zusatzId: null, cent: null })),
  ].sort((a, b) => Number(b.offen) - Number(a.offen) || b.tag.localeCompare(a.tag));

  const zeilen = (fotoZeilen.data ?? []) as { id: string; termin_id: string; pfad: string; art?: string; erstellt_am: string }[];
  const signiert = zeilen.length ? ((await db().storage.from("auftragsfotos").createSignedUrls(zeilen.map((x) => x.pfad), 3600)).data ?? []) : [];

  return {
    fahrzeug: f,
    verlauf,
    km: kmVerlauf([
      ...termine.map((t) => ({ tag: t.tag ?? "", km: t.km_stand })),
      ...verlauf.map((x) => ({ tag: x.tag, km: x.km })),
    ]),
    fotos: zeilen
      .map((x, i) => ({ id: x.id, terminId: x.termin_id, art: x.art ?? "arbeit", url: signiert[i]?.signedUrl ?? "", tag: berlinDatum(new Date(x.erstellt_am)) }))
      .filter((x) => x.url)
      .reverse(),
    maengel,
    kvs: ((kv.data ?? []) as unknown as { id: string; nummer: string | null; status: "offen"; gueltig_bis: string | null; datum: string | null; erstellt_am: string; termin_id: string | null; summe_brutto_cent: number; fahrzeug: { kennzeichen?: string } | null }[])
      .filter((k) => gehoertZu(k, mitId, f.kennzeichen))
      .map((k) => ({ id: k.id, nummer: k.nummer ?? "Entwurf", stand: kvStatusText(k), tag: k.datum ?? berlinDatum(new Date(k.erstellt_am)), cent: Number(k.summe_brutto_cent) })),
    kommend: termine.filter((t) => t.status === "ungeplant" || (["angefragt", "bestaetigt"].includes(t.status) && (t.tag ?? "") >= heute)).map(({ id: terminId, beginn, leistung_name, status }) => ({ id: terminId, beginn, leistung_name, status })).reverse(),
    anstehend: anstehend({ hu: f.hu_faellig ?? "", letzterBesuch: verlauf.find((x) => x.tag && x.tag <= heute)?.tag ?? null, serviceMonate: e.automatik.inspektion.monateNach, heute }),
    kostenCent: gesamtkosten(verlauf),
  };
}

/** Zusatzarbeiten mehrerer Termine; ohne die Migration (Tabelle fehlt) leer. */
async function zusatzarbeitenVon(terminIds: string[]): Promise<Zusatzarbeit[]> {
  return weich(
    async () => {
      const { data, error } = await dbRoh().from("zusatzarbeiten").select("*").in("termin_id", terminIds);
      if (error && !["42P01", "PGRST205"].includes(error.code)) throw error;
      return (data ?? []) as Zusatzarbeit[];
    },
    [],
    "Zusatzarbeiten in der Fahrzeugakte",
  );
}

/** Zurückgestelltes aus früheren Besuchen, für den Hinweis am neuen Termin. */
export async function zurueckgestelltAm(fahrzeugId: string, ohneTermin: string): Promise<{ id: string; titel: string }[]> {
  const { data } = await db().from("termine").select("id, status").eq("fahrzeug_id", fahrzeugId).neq("id", ohneTermin);
  const status = new Map((data ?? []).map((t) => [t.id as string, t.status as string]));
  if (!status.size) return [];
  return (await zusatzarbeitenVon([...status.keys()])).filter((z) => istZurueckgestellt(z, status.get(z.termin_id) ?? "")).map((z) => ({ id: z.id, titel: z.titel }));
}

/**
 * Fassung für die Team-App und den Ausdruck ohne Preise: Beträge und Belege werden hier entfernt, nicht erst in der
 * Anzeige, damit sie den Server gar nicht verlassen.
 */
export function ohnePreise(a: Fahrzeugakte): Fahrzeugakte {
  return {
    ...a,
    verlauf: a.verlauf.map((x) => ({ ...x, cent: null, rechnungen: [], arbeiten: x.arbeiten.filter((p) => !p.rabatt).map((p) => ({ ...p, cent: null })) })),
    maengel: a.maengel.map((m) => ({ ...m, cent: null })),
    kvs: [],
    kostenCent: null,
  };
}
