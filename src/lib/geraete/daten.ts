import "server-only";
import { cache } from "react";
import { einstellungen } from "../einstellungen";
import { KONFIGURIERT } from "../env";
import { fehlerMelden } from "../fehler";
import type { Rolle } from "../rollen";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { berlinDatum } from "../zeit";
import { type AfaMethode, type Anlage, type Anschaffungsart } from "./afa";
import {
  type AufgabenArt,
  type Ausfall,
  ausfallVon,
  type DokumentArt,
  type Einheit,
  type Faelligkeit,
  faelligkeiten,
  geraetStatus,
  type GeraetStatus,
  kapazitaetAm,
  type Kostenart,
  type PlanGeraet,
  pruefgerecht,
  rechnungsnummerSchluessel,
  type StoerungsArt,
  ueberbuchte,
  unterweisungOffen,
  type VertragsTyp,
} from "./regeln";

/**
 * Laden für die Geräteverwaltung. Fehlen die Tabellen noch (Migration nicht ausgeführt), liefern die Seiten
 * `unmigriert` und die Planung rechnet wie ohne Geräte, statt die Website umzuwerfen.
 */

const TABELLE_FEHLT = ["42P01", "PGRST205"];
const fehlt = (e: { code?: string } | null) => Boolean(e && TABELLE_FEHLT.includes(e.code ?? ""));

export type Kategorie = { id: string; name: string; nutzungsdauer_jahre: number; anlagenkonto: string; sortierung: number };
export type Standort = { id: string; name: string; sortierung: number };
export type Vorlage = { id: string; art: AufgabenArt; name: string; beschreibung: string; intervall_wert: number; intervall_einheit: Einheit; kategorie_ids: string[]; sortierung: number };

export type Geraet = {
  id: string;
  inventarnummer: string;
  name: string;
  kategorie_id: string | null;
  hersteller: string;
  modell: string;
  seriennummer: string;
  baujahr: number | null;
  standort_id: string | null;
  zustaendig_id: string | null;
  parent_id: string | null;
  beschreibung: string;
  foto_pfad: string | null;
  typenschild_pfad: string | null;
  qr_etikett: boolean;
  ist_arbeitsplatz: boolean;
  leistung_ids: string[];
  anschaffungsart: Anschaffungsart;
  lieferant_id: string | null;
  anschaffung_am: string | null;
  inbetriebnahme_am: string | null;
  ek_netto_cent: number | null;
  nebenkosten_netto_cent: number;
  afa_methode: AfaMethode;
  nutzungsdauer_monate: number | null;
  finanz_partner_id: string | null;
  vertragsnummer: string;
  rate_cent: number | null;
  rate_intervall: "monat" | "quartal" | "jahr";
  anzahlung_cent: number | null;
  restwert_cent: number | null;
  zinssatz: number | null;
  laufzeit_beginn: string | null;
  laufzeit_ende: string | null;
  kuendigungsfrist_wert: number | null;
  kuendigungsfrist_einheit: "tag" | "woche" | "monat";
  software_version: string;
  software_stand_am: string | null;
  update_intervall_wert: number | null;
  update_intervall_einheit: Einheit;
  unterweisung_monate: number | null;
  abgang_am: string | null;
  abgang_art: "verkauf" | "verschrottung" | "diebstahl" | "rueckgabe" | "sonstiges" | null;
  abgang_erloes_netto_cent: number | null;
  abgang_notiz: string;
  erstellt_am: string;
  aktualisiert_am: string;
};

export type Aufgabe = {
  id: string;
  geraet_id: string;
  vorlage_id: string | null;
  art: AufgabenArt;
  name: string;
  beschreibung: string;
  intervall_wert: number;
  intervall_einheit: Einheit;
  naechste_am: string;
  letzte_am: string | null;
  partner_id: string | null;
  zustaendig_id: string | null;
  aktiv: boolean;
};

export type Stoerung = {
  id: string;
  geraet_id: string;
  art: StoerungsArt;
  beschreibung: string;
  foto_pfade: string[];
  gemeldet_am: string;
  gemeldet_von: string | null;
  voraussichtlich_bis: string | null;
  partner_id: string | null;
  behoben_am: string | null;
  behoben_von: string | null;
  behebung: string;
};

export type Vertrag = {
  id: string;
  typ: VertragsTyp;
  bezeichnung: string;
  geraet_ids: string[];
  partner_id: string | null;
  vertragsnummer: string;
  beginn: string | null;
  ende: string | null;
  automatische_verlaengerung: boolean;
  verlaengerung_monate: number;
  kuendigungsfrist_wert: number | null;
  kuendigungsfrist_einheit: "tag" | "woche" | "monat";
  gekuendigt_am: string | null;
  kosten_cent: number | null;
  kosten_intervall: "einmalig" | "monat" | "quartal" | "jahr";
  lizenzschluessel: string;
  leistungsumfang: string;
  reaktionszeit: string;
  hotline: string;
  selbstbeteiligung_cent: number | null;
  notiz: string;
  erinnern: boolean;
};

export type Ausgabe = { id: string; geraet_id: string; profil_id: string | null; profil_name: string; ausgegeben_am: string; zurueck_am: string | null; notiz: string };
export type Unterweisung = { id: string; geraet_id: string; profil_id: string | null; profil_name: string; bestaetigt_am: string; gueltig_bis: string | null; unterwiesen_von: string | null; notiz: string };
export type Eintrag = {
  id: string;
  geraet_id: string;
  typ: "pruefung" | "wartung" | "kalibrierung" | "pflege" | "reparatur" | "update" | "umzug" | "notiz";
  datum: string;
  titel: string;
  text: string;
  ergebnis: "bestanden" | "maengel" | "nicht_bestanden" | null;
  aufgabe_id: string | null;
  partner_id: string | null;
  person_id: string | null;
  version: string;
  erstellt_am: string;
};
export type Dokument = {
  id: string;
  geraet_id: string | null;
  vertrag_id: string | null;
  eintrag_id: string | null;
  partner_id: string | null;
  art: DokumentArt;
  name: string;
  pfad: string;
  mime: string;
  groesse: number;
  fuer_team: boolean;
  erstellt_am: string;
};
export type Partner = {
  id: string;
  nummer: number;
  name: string;
  rollen: string[];
  strasse: string;
  plz: string;
  ort: string;
  telefon: string;
  hotline: string;
  email: string;
  website: string;
  mail_domain: string;
  kundennummer: string;
  ust_id: string;
  iban: string;
  kreditor_nr: string;
  notiz: string;
  aktiv: boolean;
};
export type Kontakt = { id: string; partner_id: string; name: string; funktion: string; telefon: string; email: string; notiz: string; sortierung: number };
export type ErPositionZeile = { id: string; rechnung_id: string; bezeichnung: string; netto_cent: number; mwst_satz: number; kostenart: Kostenart; geraet_id: string | null; konto: string; sortierung: number };
export type Eingangsrechnung = {
  id: string;
  nummer: number;
  partner_id: string | null;
  rechnungsnummer: string;
  rechnungsdatum: string;
  faellig_am: string | null;
  pdf_pfad: string | null;
  summe_netto_cent: number;
  summe_steuer_cent: number;
  summe_brutto_cent: number;
  bezahlt_am: string | null;
  zahlungsart: "bank" | "bar" | "lastschrift" | "karte";
  notiz: string;
  mail_id: string | null;
  erstellt_am: string;
};

export const erNummer = (n: number) => `ER-${String(n).padStart(4, "0")}`;

export type ErGleicheNummer = { id: string; nummer: string; rechnungsdatum: string; partner: string | null };

/**
 * Eingangsrechnungen eines Jahres (nach Rechnungsdatum) mit derselben Rechnungsnummer wie `nummer`, ohne die
 * gerade bearbeitete. Verglichen wird über `rechnungsnummerSchluessel`, also nicht mit `eq` in der Datenbank:
 * „RE 42“ und „re-42“ sollen sich finden. Ein Jahr Eingangsrechnungen einer Werkstatt ist dafür klein genug.
 */
export async function erGleicheNummer(nummer: string, jahr: number, ohneId: string | null): Promise<ErGleicheNummer[]> {
  const schluessel = rechnungsnummerSchluessel(nummer);
  if (!schluessel || !Number.isInteger(jahr) || jahr < 1900 || jahr > 2999) return [];
  let q = db()
    .from("eingangsrechnungen")
    .select("id, nummer, rechnungsnummer, rechnungsdatum, partner:partner(name)")
    .gte("rechnungsdatum", `${jahr}-01-01`)
    .lte("rechnungsdatum", `${jahr}-12-31`)
    .neq("rechnungsnummer", "")
    .order("rechnungsdatum")
    .limit(5000);
  if (ohneId) q = q.neq("id", ohneId);
  const { data } = await q;
  return ((data ?? []) as unknown as { id: string; nummer: number; rechnungsnummer: string; rechnungsdatum: string; partner: { name: string } | null }[])
    .filter((r) => rechnungsnummerSchluessel(r.rechnungsnummer) === schluessel)
    .map((r) => ({ id: r.id, nummer: erNummer(r.nummer), rechnungsdatum: r.rechnungsdatum, partner: r.partner?.name ?? null }));
}

export type Person = { id: string; name: string; rolle: Rolle | null; aktiv: boolean };

/** Aktive Personen mit Rolle (für Auswahlfelder), nach Name. */
export async function personen(): Promise<Person[]> {
  const { data } = await db().from("profile").select("id, name, email, rolle, aktiv").eq("aktiv", true).not("rolle", "is", null).order("name");
  return (data ?? []).map((p) => ({ id: p.id as string, name: (p.name as string) || (p.email as string), rolle: p.rolle as Rolle, aktiv: true }));
}

/** Namen zu Personen-IDs, auch von deaktivierten (für Verlauf und Nachweise). */
export async function personenNamen(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const liste = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!liste.length) return new Map();
  const { data } = await db().from("profile").select("id, name, email").in("id", liste);
  return new Map((data ?? []).map((p) => [p.id as string, (p.name as string) || (p.email as string)]));
}

/** Kategorien, Standorte, Vorlagen. `unmigriert`, solange die Migration fehlt. */
export const einrichtung = cache(async (): Promise<{ kategorien: Kategorie[]; standorte: Standort[]; vorlagen: Vorlage[]; unmigriert: boolean }> => {
  const [k, s, v] = await Promise.all([
    dbRoh().from("geraet_kategorien").select("*").order("sortierung").order("name"),
    dbRoh().from("geraet_standorte").select("*").order("sortierung").order("name"),
    dbRoh().from("geraet_vorlagen").select("*").order("sortierung").order("name"),
  ]);
  const fehler = k.error ?? s.error ?? v.error;
  if (fehlt(fehler)) return { kategorien: [], standorte: [], vorlagen: [], unmigriert: true };
  if (fehler) throw new DbFehler(fehler, { tabelle: "geraet_kategorien" });
  return { kategorien: (k.data ?? []) as Kategorie[], standorte: (s.data ?? []) as Standort[], vorlagen: (v.data ?? []) as Vorlage[], unmigriert: false };
});

/** Anlage für die AfA aus Gerät und Kategorie: Nutzungsdauer aus dem Gerät, sonst aus der Kategorie. */
export function anlageVon(g: Geraet, kategorie?: Kategorie | null): Anlage & { erloesCent: number | null } {
  return {
    akCent: (g.ek_netto_cent ?? 0) + (g.nebenkosten_netto_cent ?? 0),
    anschaffungAm: g.anschaffung_am,
    anschaffungsart: g.anschaffungsart,
    methode: g.afa_methode,
    nutzungsdauerMonate: g.nutzungsdauer_monate ?? (kategorie ? kategorie.nutzungsdauer_jahre * 12 : 120),
    abgangAm: g.abgang_am,
    erloesCent: g.abgang_erloes_netto_cent,
  };
}

export type ListenGeraet = Geraet & {
  status: GeraetStatus;
  pruefgerecht: boolean;
  /** Wer es gerade hat */
  bei: string | null;
  naechste: { datum: string; titel: string } | null;
};

/** Alle Geräte mit abgeleitetem Status, Prüfstand, Ausgabe und nächster Fälligkeit. */
export async function geraeteListe(): Promise<{ geraete: ListenGeraet[]; unmigriert: boolean }> {
  const heute = berlinDatum();
  const [g, a, s, au] = await Promise.all([
    dbRoh().from("geraete").select("*").order("name"),
    dbRoh().from("geraet_aufgaben").select("id, geraet_id, art, name, naechste_am, aktiv").eq("aktiv", true),
    dbRoh().from("geraet_stoerungen").select("geraet_id, art").is("behoben_am", null),
    dbRoh().from("geraet_ausgaben").select("geraet_id, profil_name").is("zurueck_am", null),
  ]);
  const fehler = g.error ?? a.error ?? s.error ?? au.error;
  if (fehlt(fehler)) return { geraete: [], unmigriert: true };
  if (fehler) throw new DbFehler(fehler, { tabelle: "geraete" });
  const aufgaben = (a.data ?? []) as Pick<Aufgabe, "id" | "geraet_id" | "art" | "name" | "naechste_am" | "aktiv">[];
  const stoerungen = (s.data ?? []) as { geraet_id: string; art: StoerungsArt }[];
  const ausgaben = new Map((au.data ?? []).map((x) => [x.geraet_id as string, x.profil_name as string]));
  const geraete = ((g.data ?? []) as Geraet[]).map((x) => {
    const eigene = aufgaben.filter((y) => y.geraet_id === x.id);
    const naechste = eigene.filter((y) => y.art !== "pflege").sort((p, q) => p.naechste_am.localeCompare(q.naechste_am))[0];
    return {
      ...x,
      status: geraetStatus(x, stoerungen.filter((y) => y.geraet_id === x.id)),
      pruefgerecht: pruefgerecht(eigene, heute),
      bei: ausgaben.get(x.id) ?? null,
      naechste: naechste ? { datum: naechste.naechste_am, titel: naechste.name } : null,
    };
  });
  return { geraete, unmigriert: false };
}

/** Ein Gerät per ID; null, wenn es fehlt oder die ID keine ist. */
export async function geraetPerId(id: string): Promise<Geraet | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await dbRoh().from("geraete").select("*").eq("id", id).maybeSingle();
  if (fehlt(error)) return null;
  if (error) throw new DbFehler(error, { tabelle: "geraete" });
  return data as Geraet | null;
}

/** Gerät zur Inventarnummer (QR-Code), Schreibweise egal. */
export async function geraetPerNummer(nummer: string): Promise<{ id: string } | null> {
  const { data, error } = await dbRoh().from("geraete").select("id").ilike("inventarnummer", nummer.replace(/[%_]/g, "")).maybeSingle();
  if (fehlt(error)) return null;
  if (error) throw new DbFehler(error, { tabelle: "geraete" });
  return data as { id: string } | null;
}

export type Akte = {
  geraet: Geraet;
  kategorie: Kategorie | null;
  standort: Standort | null;
  eltern: Pick<Geraet, "id" | "name" | "inventarnummer"> | null;
  kinder: Pick<Geraet, "id" | "name" | "inventarnummer" | "abgang_am">[];
  aufgaben: Aufgabe[];
  stoerungen: Stoerung[];
  vertraege: Vertrag[];
  ausgaben: Ausgabe[];
  unterweisungen: Unterweisung[];
  eintraege: Eintrag[];
  dokumente: Dokument[];
  positionen: (ErPositionZeile & { rechnung: Pick<Eingangsrechnung, "id" | "nummer" | "rechnungsnummer" | "rechnungsdatum" | "partner_id"> })[];
  partner: Map<string, Pick<Partner, "id" | "name" | "telefon" | "hotline" | "email">>;
  namen: Map<string, string>;
  status: GeraetStatus;
};

/** Die ganze Geräteakte. */
export async function akteLaden(id: string): Promise<Akte | null> {
  const geraet = await geraetPerId(id);
  if (!geraet) return null;
  const [{ kategorien, standorte }, eltern, kinder, aufgaben, stoerungen, vertraege, ausgaben, unterweisungen, eintraege, dokumente, positionen] = await Promise.all([
    einrichtung(),
    geraet.parent_id ? db().from("geraete").select("id, name, inventarnummer").eq("id", geraet.parent_id).maybeSingle() : Promise.resolve({ data: null }),
    db().from("geraete").select("id, name, inventarnummer, abgang_am").eq("parent_id", id).order("name"),
    db().from("geraet_aufgaben").select("*").eq("geraet_id", id).order("naechste_am"),
    db().from("geraet_stoerungen").select("*").eq("geraet_id", id).order("gemeldet_am", { ascending: false }),
    db().from("geraet_vertraege").select("*").contains("geraet_ids", [id]).order("ende", { nullsFirst: false }),
    db().from("geraet_ausgaben").select("*").eq("geraet_id", id).order("ausgegeben_am", { ascending: false }),
    db().from("geraet_unterweisungen").select("*").eq("geraet_id", id).order("bestaetigt_am", { ascending: false }),
    db().from("geraet_eintraege").select("*").eq("geraet_id", id).order("datum", { ascending: false }).order("erstellt_am", { ascending: false }),
    db().from("geraet_dokumente").select("*").eq("geraet_id", id).order("erstellt_am", { ascending: false }),
    db().from("eingangsrechnung_positionen").select("*, rechnung:eingangsrechnungen(id, nummer, rechnungsnummer, rechnungsdatum, partner_id)").eq("geraet_id", id),
  ]);
  const st = (stoerungen.data ?? []) as Stoerung[];
  const vt = (vertraege.data ?? []) as Vertrag[];
  const pos = (positionen.data ?? []) as Akte["positionen"];
  const at = (aufgaben.data ?? []) as Aufgabe[];
  const et = (eintraege.data ?? []) as Eintrag[];
  const partnerIds = [geraet.lieferant_id, geraet.finanz_partner_id, ...st.map((s) => s.partner_id), ...vt.map((v) => v.partner_id), ...pos.map((p) => p.rechnung?.partner_id), ...at.map((a) => a.partner_id), ...et.map((e) => e.partner_id)].filter(
    (x): x is string => Boolean(x),
  );
  const [partner, namen] = await Promise.all([
    partnerIds.length ? db().from("partner").select("id, name, telefon, hotline, email").in("id", [...new Set(partnerIds)]) : Promise.resolve({ data: [] }),
    personenNamen([geraet.zustaendig_id, ...st.flatMap((s) => [s.gemeldet_von, s.behoben_von]), ...at.map((a) => a.zustaendig_id), ...et.map((e) => e.person_id), ...((unterweisungen.data ?? []) as Unterweisung[]).map((u) => u.unterwiesen_von)]),
  ]);
  return {
    geraet,
    kategorie: kategorien.find((k) => k.id === geraet.kategorie_id) ?? null,
    standort: standorte.find((s) => s.id === geraet.standort_id) ?? null,
    eltern: (eltern.data as Akte["eltern"]) ?? null,
    kinder: (kinder.data ?? []) as Akte["kinder"],
    aufgaben: at,
    stoerungen: st,
    vertraege: vt,
    ausgaben: (ausgaben.data ?? []) as Ausgabe[],
    unterweisungen: (unterweisungen.data ?? []) as Unterweisung[],
    eintraege: et,
    dokumente: (dokumente.data ?? []) as Dokument[],
    positionen: pos,
    partner: new Map(((partner.data ?? []) as Pick<Partner, "id" | "name" | "telefon" | "hotline" | "email">[]).map((p) => [p.id, p])),
    namen,
    status: geraetStatus(geraet, st.filter((s) => !s.behoben_am)),
  };
}

/** Kurzlebige Links (1 Stunde) für Dateien im privaten Speicher „geraete“. */
export async function signiert(pfade: (string | null | undefined)[]): Promise<Map<string, string>> {
  const liste = [...new Set(pfade.filter((p): p is string => Boolean(p)))];
  if (!liste.length) return new Map();
  const { data } = await db().storage.from("geraete").createSignedUrls(liste, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl as string]));
}

export async function partnerAuswahl(): Promise<Pick<Partner, "id" | "name" | "rollen" | "aktiv">[]> {
  const { data, error } = await dbRoh().from("partner").select("id, name, rollen, aktiv").order("name");
  if (fehlt(error)) return [];
  if (error) throw new DbFehler(error, { tabelle: "partner" });
  return (data ?? []) as Pick<Partner, "id" | "name" | "rollen" | "aktiv">[];
}

// ---------------------------------------------------------------------------
// Planung: Ausfälle von Arbeitsplätzen und Geräten für Leistungen
// ---------------------------------------------------------------------------

export type PlanGrundlage = { geraete: PlanGeraet[]; ausfaelle: Ausfall[] };
const LEER: PlanGrundlage = { geraete: [], ausfaelle: [] };

/**
 * Geräte, die für die Planung zählen, und ihre Ausfälle (je Anfrage einmal). Ohne Modul, ohne Migration oder bei
 * einem Fehler rechnet die Planung wie ohne Geräte: Die Terminbuchung der Website darf daran nie scheitern.
 */
export const planGrundlage = cache(async (): Promise<PlanGrundlage> => {
  if (!KONFIGURIERT.supabaseAdmin) return LEER;
  const e = await einstellungen();
  if (!e.module.geraete) return LEER;
  const [g, s] = await Promise.all([
    dbRoh().from("geraete").select("id, ist_arbeitsplatz, leistung_ids, abgang_am"),
    // Behobene Defekte treffen nur Tage vor der Behebung, also keine, für die noch geplant wird
    dbRoh().from("geraet_stoerungen").select("geraet_id, art, gemeldet_am, behoben_am, voraussichtlich_bis").eq("art", "defekt").is("behoben_am", null),
  ]);
  const fehler = g.error ?? s.error;
  if (fehlt(fehler)) return LEER;
  if (fehler) {
    await fehlerMelden(new DbFehler(fehler, { tabelle: "geraete" }), "Geräte für die Terminplanung");
    return LEER;
  }
  const heute = berlinDatum();
  const ausfaelle = (s.data ?? [])
    .map((x) =>
      ausfallVon(
        {
          geraet_id: x.geraet_id as string,
          art: x.art as StoerungsArt,
          gemeldet_tag: berlinDatum(new Date(x.gemeldet_am as string)),
          behoben_tag: x.behoben_am ? berlinDatum(new Date(x.behoben_am as string)) : null,
          voraussichtlich_bis: (x.voraussichtlich_bis as string | null) ?? null,
        },
        heute,
      ),
    )
    .filter((a): a is Ausfall => Boolean(a));
  return { geraete: (g.data ?? []) as PlanGeraet[], ausfaelle };
});

// ---------------------------------------------------------------------------
// Fälligkeiten
// ---------------------------------------------------------------------------

export type Faellig = {
  liste: Faelligkeit[];
  stoerungen: (Stoerung & { geraet: Pick<Geraet, "id" | "name" | "inventarnummer" | "zustaendig_id"> })[];
  unmigriert: boolean;
};

/**
 * Was ansteht: Prüfungen, Wartung, Kündigungsfristen, Vertragsenden, Leasing, Updates, Unterweisungen (falls an)
 * und offene Störungen.
 */
export async function faelligLaden(mitPflege = true): Promise<Faellig> {
  const heute = berlinDatum();
  const e = await einstellungen();
  const [g, a, v, s] = await Promise.all([
    dbRoh().from("geraete").select("id, name, inventarnummer, abgang_am, anschaffungsart, laufzeit_ende, kuendigungsfrist_wert, kuendigungsfrist_einheit, software_stand_am, update_intervall_wert, update_intervall_einheit, unterweisung_monate, zustaendig_id"),
    dbRoh().from("geraet_aufgaben").select("id, geraet_id, art, name, naechste_am, aktiv").eq("aktiv", true),
    dbRoh().from("geraet_vertraege").select("*").eq("erinnern", true),
    dbRoh().from("geraet_stoerungen").select("*").is("behoben_am", null).order("gemeldet_am", { ascending: false }),
  ]);
  const fehler = g.error ?? a.error ?? v.error ?? s.error;
  if (fehlt(fehler)) return { liste: [], stoerungen: [], unmigriert: true };
  if (fehler) throw new DbFehler(fehler, { tabelle: "geraete" });
  const geraete = (g.data ?? []) as (Geraet & { zustaendig_id: string | null })[];
  const unterweisungen = e.geraete.unterweisung ? await offeneUnterweisungen(geraete.filter((x) => x.unterweisung_monate && !x.abgang_am)) : [];
  const liste = faelligkeiten({ geraete, aufgaben: (a.data ?? []) as Aufgabe[], vertraege: (v.data ?? []) as Vertrag[], unterweisungen }, heute, e.geraete.vorlaufTage, mitPflege);
  const nach = new Map(geraete.map((x) => [x.id, x]));
  const stoerungen = ((s.data ?? []) as Stoerung[])
    .filter((x) => nach.has(x.geraet_id) && !nach.get(x.geraet_id)!.abgang_am)
    .map((x) => ({ ...x, geraet: nach.get(x.geraet_id)! }));
  return { liste, stoerungen, unmigriert: false };
}

/**
 * Unterweisungen, die fehlen oder abgelaufen sind: je Gerät mit Unterweisungspflicht und je Person, die in der
 * Werkstatt arbeitet (Rolle Mitarbeiter) oder das Gerät gerade hat. Datum = Ablauf, ohne Nachweis heute.
 */
async function offeneUnterweisungen(geraete: Pick<Geraet, "id" | "unterweisung_monate">[]): Promise<{ geraetId: string; personName: string; datum: string | null; profilId: string }[]> {
  if (!geraete.length) return [];
  const heute = berlinDatum();
  const [{ data: p }, { data: u }] = await Promise.all([
    db().from("profile").select("id, name, email").eq("aktiv", true).eq("rolle", "mitarbeiter"),
    db().from("geraet_unterweisungen").select("geraet_id, profil_id, gueltig_bis, bestaetigt_am").in("geraet_id", geraete.map((g) => g.id)).order("bestaetigt_am", { ascending: false }),
  ]);
  const ergebnis: { geraetId: string; personName: string; datum: string | null; profilId: string }[] = [];
  for (const g of geraete) {
    for (const person of p ?? []) {
      const letzte = (u ?? []).find((x) => x.geraet_id === g.id && x.profil_id === person.id) as { gueltig_bis: string | null } | undefined;
      if (unterweisungOffen(letzte, heute)) ergebnis.push({ geraetId: g.id, personName: (person.name as string) || (person.email as string), datum: letzte?.gueltig_bis ?? null, profilId: person.id as string });
    }
  }
  return ergebnis;
}

/** Zähler fürs Menü: Überfälliges und Defekte (bald Fälliges steht unter „Fällig“, zählt aber nicht). */
export async function geraeteZaehler(): Promise<number> {
  const f = await faelligLaden(true);
  return f.liste.filter((x) => x.stufe === "ueberfaellig").length + f.stoerungen.filter((s) => s.art === "defekt").length;
}

/** Termine, die durch defekte Arbeitsplätze überbucht sind (heute bis zur längsten Vorausbuchung). */
export async function ueberbuchteTermine(): Promise<{ id: string; nummer: number; beginn: string; leistung_name: string; kennzeichen: string | null }[]> {
  const { ausfaelle, geraete } = await planGrundlage();
  if (!ausfaelle.some((a) => geraete.find((g) => g.id === a.geraetId)?.ist_arbeitsplatz)) return [];
  const e = await einstellungen();
  const heute = berlinDatum();
  const { data } = await db()
    .from("termine")
    .select("id, nummer, beginn, belegt_bis, status, halten_bis, leistung_name, fahrzeug:fahrzeuge(kennzeichen)")
    .in("status", ["angefragt", "bestaetigt"])
    .gte("belegt_bis", new Date().toISOString())
    .lt("beginn", new Date(Date.now() + (e.buchung.maxTage + 1) * 86_400_000).toISOString());
  const jetzt = Date.now();
  const termine = ((data ?? []) as unknown as { id: string; nummer: number; beginn: string; belegt_bis: string; status: string; halten_bis: string | null; leistung_name: string; fahrzeug: { kennzeichen: string } | null }[]).filter(
    (t) => t.beginn && (t.status === "bestaetigt" || !t.halten_bis || new Date(t.halten_bis).getTime() > jetzt),
  );
  const zeilen = termine.map((t) => ({ id: t.id, beginn: new Date(t.beginn).getTime(), bis: new Date(t.belegt_bis).getTime(), tag: berlinDatum(new Date(t.beginn)) }));
  const ids = ueberbuchte(zeilen, (tag) => (tag < heute ? e.buchung.kapazitaet : kapazitaetAm(e.buchung.kapazitaet, geraete, ausfaelle, tag)));
  // Nur Termine an Tagen mit Ausfall: Was schon vorher überbucht war (bewusst „trotzdem“ gebucht), meldet das nicht.
  const mitAusfall = (tag: string) => kapazitaetAm(e.buchung.kapazitaet, geraete, ausfaelle, tag) < e.buchung.kapazitaet;
  return termine
    .filter((t) => ids.has(t.id) && mitAusfall(berlinDatum(new Date(t.beginn))))
    .sort((a, b) => a.beginn.localeCompare(b.beginn))
    .map((t) => ({ id: t.id, nummer: t.nummer, beginn: t.beginn, leistung_name: t.leistung_name, kennzeichen: t.fahrzeug?.kennzeichen ?? null }));
}

// ---------------------------------------------------------------------------
// Team-App
// ---------------------------------------------------------------------------

/** Pflegeaufgaben, die heute oder früher fällig sind und die diese Person machen soll (oder jeder). */
export async function pflegeFuer(profilId: string): Promise<(Aufgabe & { geraet: Pick<Geraet, "id" | "name" | "inventarnummer"> })[]> {
  const heute = berlinDatum();
  const { data, error } = await dbRoh()
    .from("geraet_aufgaben")
    .select("*, geraet:geraete(id, name, inventarnummer, zustaendig_id, abgang_am)")
    .eq("art", "pflege")
    .eq("aktiv", true)
    .lte("naechste_am", heute)
    .order("naechste_am");
  if (fehlt(error)) return [];
  if (error) throw new DbFehler(error, { tabelle: "geraet_aufgaben" });
  type Z = Aufgabe & { geraet: Pick<Geraet, "id" | "name" | "inventarnummer" | "zustaendig_id" | "abgang_am"> | null };
  return ((data ?? []) as Z[])
    .filter((a) => a.geraet && !a.geraet.abgang_am)
    .filter((a) => {
      const wer = a.zustaendig_id ?? a.geraet!.zustaendig_id;
      return !wer || wer === profilId;
    }) as (Aufgabe & { geraet: Pick<Geraet, "id" | "name" | "inventarnummer"> })[];
}

/** Geräte, an denen diese Person (noch einmal) unterwiesen werden muss. */
export async function unterweisungenFuer(profilId: string): Promise<{ geraet: Pick<Geraet, "id" | "name" | "inventarnummer">; gueltigBis: string | null }[]> {
  const e = await einstellungen();
  if (!e.geraete.unterweisung) return [];
  const heute = berlinDatum();
  const { data: g, error } = await dbRoh().from("geraete").select("id, name, inventarnummer").not("unterweisung_monate", "is", null).is("abgang_am", null);
  if (fehlt(error)) return [];
  if (error) throw new DbFehler(error, { tabelle: "geraete" });
  if (!g?.length) return [];
  const { data: u } = await db().from("geraet_unterweisungen").select("geraet_id, gueltig_bis, bestaetigt_am").eq("profil_id", profilId).order("bestaetigt_am", { ascending: false });
  return (g as Pick<Geraet, "id" | "name" | "inventarnummer">[])
    .map((x) => ({ geraet: x, letzte: (u ?? []).find((y) => y.geraet_id === x.id) as { gueltig_bis: string | null } | undefined }))
    .filter((x) => unterweisungOffen(x.letzte, heute))
    .map((x) => ({ geraet: x.geraet, gueltigBis: x.letzte?.gueltig_bis ?? null }));
}

/** Geräte, die eine Person gerade hat (Personenseite, Löschen). */
export async function ausgegebenAn(profilId: string): Promise<Pick<Geraet, "id" | "name" | "inventarnummer">[]> {
  const { data, error } = await dbRoh().from("geraet_ausgaben").select("geraet:geraete(id, name, inventarnummer)").eq("profil_id", profilId).is("zurueck_am", null);
  if (fehlt(error)) return [];
  if (error) throw new DbFehler(error, { tabelle: "geraet_ausgaben" });
  return ((data ?? []) as unknown as { geraet: Pick<Geraet, "id" | "name" | "inventarnummer"> | null }[]).map((x) => x.geraet).filter((x): x is Pick<Geraet, "id" | "name" | "inventarnummer"> => Boolean(x));
}

/** Wer Erinnerungen und Meldungen zu einem Gerät bekommt: zuständige Person und Büro, ohne Zuständigen Inhaber und Büro. */
export async function empfaenger(zustaendigId: string | null): Promise<{ rollen: Rolle[]; profile: string[] }> {
  if (zustaendigId) {
    const { data } = await db().from("profile").select("id").eq("id", zustaendigId).eq("aktiv", true).maybeSingle();
    if (data) return { rollen: ["buero"], profile: [zustaendigId] };
  }
  return { rollen: ["inhaber", "buero"], profile: [] };
}

/** Kosten eines Geräts je Jahr aus Eingangsrechnungen (netto) und laufenden Verträgen. */
export function kostenJeJahr(positionen: Akte["positionen"]): { jahr: string; netto: number }[] {
  const m = new Map<string, number>();
  for (const p of positionen) {
    const j = p.rechnung?.rechnungsdatum?.slice(0, 4) ?? "–";
    m.set(j, (m.get(j) ?? 0) + Number(p.netto_cent));
  }
  return [...m].sort(([a], [b]) => b.localeCompare(a)).map(([jahr, netto]) => ({ jahr, netto }));
}

/** Eingangsrechnungen mit überschrittenem Zahlungsziel (Zähler im Menü); ohne Migration 0. */
export async function eingangUeberfaellig(): Promise<number> {
  const { count, error } = await dbRoh().from("eingangsrechnungen").select("id", { count: "exact", head: true }).is("bezahlt_am", null).gt("summe_brutto_cent", 0).lt("faellig_am", berlinDatum());
  if (fehlt(error)) return 0;
  if (error) throw new DbFehler(error, { tabelle: "eingangsrechnungen" });
  return count ?? 0;
}
