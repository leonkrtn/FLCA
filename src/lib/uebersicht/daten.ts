import "server-only";
import { einstellungen } from "../einstellungen";
import { weich } from "../fehler";
import { kapazitaetAm } from "../geraete/regeln";
import { auslastungZeitraum, type RechnungZeile, umsatz, umsatzAm } from "../kennzahlen/regeln";
import { offeneFehlerAnzahl } from "../fehlerprotokoll";
import { faelligLaden, planGrundlage, ueberbuchteTermine } from "../geraete/daten";
import { offenerBetrag } from "../rechnung/korrektur";
import { darf, type Rolle } from "../rollen";
import { db, dbRoh } from "../supabase/admin";
import { alle } from "../supabase/seiten";
import { auftraegeOhneTerminAnzahl, type GeplanterTermin, TERMIN_FELDER } from "../termine";
import { offeneMeldungen } from "../werkstatt";
import { berlin, berlinDatum, jetztMs, plusMonate, plusTage } from "../zeit";
import type { ZusatzStatus } from "../zusatz/regeln";
import type { AufgabenStand } from "./regeln";

/** Lädt die Kästen des Dashboards. Jeder Teil steht für sich, damit ein Fehler nicht die ganze Startseite nimmt. */

export async function heuteLaden(): Promise<{ termine: GeplanterTermin[]; belegtMin: number; moeglichMin: number; quote: number | null }> {
  const heute = berlinDatum();
  const [{ data }, e, plan] = await Promise.all([
    db().from("termine").select(TERMIN_FELDER).in("status", ["bestaetigt", "erledigt", "angefragt"]).gte("beginn", berlin(heute).toISOString()).lt("beginn", berlin(plusTage(heute, 1)).toISOString()).order("beginn"),
    einstellungen(),
    weich(planGrundlage(), null, "Übersicht: Geräteausfälle"),
  ]);
  const termine = (data ?? []) as GeplanterTermin[];
  // Eine defekte Hebebühne ist heute kein Platz, sonst wirkte die Werkstatt leerer, als sie ist
  const plaetze = plan?.ausfaelle.length ? kapazitaetAm(e.buchung.kapazitaet, plan.geraete, plan.ausfaelle, heute) : e.buchung.kapazitaet;
  const zeilen = termine.map((t) => ({ status: t.status, tag: heute, minuten: Math.max(0, Math.round((Date.parse(t.ende) - Date.parse(t.beginn)) / 60000)) }));
  return { termine, ...auslastungZeitraum(zeilen, heute, plusTage(heute, 1), e.oeffnungszeiten, plaetze) };
}

/** Autos, die fertig in der Werkstatt stehen: fertig gemeldet, aber noch nicht abgeschlossen, egal von welchem Tag. */
export async function abholbereit(): Promise<GeplanterTermin[]> {
  const { data } = await db().from("termine").select(TERMIN_FELDER).eq("status", "bestaetigt").eq("auftrag_status", "fertig").order("beginn").limit(50);
  return (data ?? []) as GeplanterTermin[];
}

export type OffeneRechnung = { id: string; nummer: string; name: string; cent: number; faellig_am: string | null; ueberfaellig: boolean };

export async function geldLaden(): Promise<{ heuteCent: number; monatCent: number; offenCent: number; offen: number; ueberfaellig: OffeneRechnung[] }> {
  const heute = berlinDatum();
  const monat = heute.slice(0, 7);
  const [monatRes, offenRes] = await Promise.all([
    alle<RechnungZeile>((von, bis) =>
      db().from("rechnungen").select("status, storno_zu, rechnungsdatum, faellig_am, summe_netto_cent, summe_brutto_cent, bereits_bezahlt_cent").neq("status", "entwurf").gte("rechnungsdatum", `${monat}-01`).lt("rechnungsdatum", plusMonate(`${monat}-01`, 1)).order("id").range(von, bis),
    ),
    alle<{ id: string; nummer: string; storno_zu: string | null; faellig_am: string | null; summe_brutto_cent: number; bereits_bezahlt_cent: number; empfaenger: { name?: string; firma?: string } | null }>((von, bis) =>
      db().from("rechnungen").select("*").eq("status", "gestellt").order("faellig_am").order("id").range(von, bis),
    ),
  ]);
  // Stornorechnungen und Erstattungen sind keine Forderung an den Kunden
  const offen = offenRes
    .filter((r) => !r.storno_zu && offenerBetrag(r) > 0)
    .map((r) => ({ id: r.id, nummer: r.nummer, name: r.empfaenger?.firma || r.empfaenger?.name || "", cent: offenerBetrag(r), faellig_am: r.faellig_am, ueberfaellig: Boolean(r.faellig_am && r.faellig_am < heute) }));
  return {
    heuteCent: umsatzAm(monatRes, heute),
    monatCent: umsatz(monatRes, monat).nettoCent,
    offenCent: offen.reduce((s, r) => s + r.cent, 0),
    offen: offen.length,
    ueberfaellig: offen.filter((r) => r.ueberfaellig),
  };
}

export type OffenerKv = { id: string; nummer: string; name: string; kennzeichen: string; cent: number; seit: string | null };

/** Kostenvoranschläge beim Kunden, noch gültig und ohne Antwort, älteste zuerst. */
export async function offeneKvs(): Promise<OffenerKv[]> {
  const { data } = await db()
    .from("kostenvoranschlaege")
    .select("id, nummer, empfaenger, fahrzeug, summe_brutto_cent, gesendet_am, abgeschlossen_am, gueltig_bis")
    .eq("status", "offen")
    .is("archiviert_am", null)
    .or(`gueltig_bis.is.null,gueltig_bis.gte.${berlinDatum()}`)
    .order("abgeschlossen_am")
    .limit(200);
  return ((data ?? []) as { id: string; nummer: string | null; empfaenger: { name?: string; firma?: string } | null; fahrzeug: { kennzeichen?: string } | null; summe_brutto_cent: number; gesendet_am: string | null; abgeschlossen_am: string | null }[]).map((k) => ({
    id: k.id,
    nummer: k.nummer ?? "",
    name: k.empfaenger?.firma || k.empfaenger?.name || "",
    kennzeichen: k.fahrzeug?.kennzeichen ?? "",
    cent: Number(k.summe_brutto_cent),
    seit: k.gesendet_am ?? k.abgeschlossen_am,
  }));
}

export type ZusatzKurz = { id: string; titel: string; status: ZusatzStatus; summe_brutto_cent: number; termin: { id: string; kunde: { name: string } | null; fahrzeug: { kennzeichen: string } | null } | null };

/** Zusatzarbeiten, die noch geschickt oder beantwortet werden müssen (nur an laufenden Terminen). Ohne Migration leer. */
export async function zusatzOffen(): Promise<ZusatzKurz[]> {
  const { data, error } = await dbRoh()
    .from("zusatzarbeiten")
    .select("id, titel, status, summe_brutto_cent, termin:termine!inner(id, status, kunde:kunden(name), fahrzeug:fahrzeuge(kennzeichen))")
    .in("status", ["entwurf", "offen"])
    .in("termin.status", ["bestaetigt", "ungeplant"])
    .order("erstellt_am")
    .limit(100);
  if (error && ["42P01", "PGRST205", "PGRST200"].includes(error.code)) return [];
  if (error) throw error;
  return (data ?? []) as unknown as ZusatzKurz[];
}

/** Volle Tage seit einem Zeitpunkt (heute: 0). */
export const tageSeit = (wert: string | null | undefined) => (wert ? Math.max(0, Math.floor((jetztMs() - Date.parse(wert)) / 86400000)) : 0);

export type Abwesend = { id: string; art: string; status: string; profil: { name: string } | null };

/**
 * Alles für die Startseite der Verwaltung, für „Heute“ in der Werkstatt-App und für die Mitteilung am Morgen, damit
 * alle drei dasselbe zählen. Was die Rolle nicht sehen darf, bleibt leer. `anfragen`: so viele Anfragen als Zeilen
 * (gezählt werden immer alle).
 */
export async function uebersichtLaden(rolle: Rolle | null, anfragen = 1) {
  const heute = berlinDatum();
  const mitGeld = darf(rolle, "rechnungen");
  const { module } = await einstellungen();
  const [tag, fertig, geld, kvs, zusatz, anfragenRes, abwRes, meldungen, fehler, wartend, geraete] = await Promise.all([
    heuteLaden(),
    weich(abholbereit(), [], "Übersicht: abholbereite Fahrzeuge"),
    mitGeld ? weich(geldLaden(), null, "Übersicht: Umsatz und offene Rechnungen") : null,
    mitGeld ? weich(offeneKvs(), [], "Übersicht: offene Kostenvoranschläge") : [],
    weich(zusatzOffen(), [], "Übersicht: Zusatzarbeiten"),
    db().from("termine").select(TERMIN_FELDER, { count: "exact" }).eq("status", "angefragt").order("erstellt_am").limit(anfragen),
    db().from("abwesenheiten").select("id, art, von, bis, status, profil:profile!abwesenheiten_profil_id_fkey(name)").lte("von", heute).gte("bis", heute).neq("status", "abgelehnt"),
    weich(offeneMeldungen(), [], "Übersicht: Meldungen aus der Werkstatt"),
    darf(rolle, "einstellungen") ? offeneFehlerAnzahl() : 0,
    weich(auftraegeOhneTerminAnzahl(), 0, "Übersicht: Aufträge ohne Termin zählen"),
    // Geräte: Defekte, überbuchte Termine und was in den nächsten Tagen ansteht
    darf(rolle, "geraete") && module.geraete
      ? weich(
          Promise.all([faelligLaden(false), ueberbuchteTermine()]).then(([f, u]) => ({ f, u })),
          null,
          "Übersicht: Geräte",
        )
      : null,
  ]);
  const zeilen = (anfragenRes.data ?? []) as GeplanterTermin[];
  const stoerungen = geraete && !geraete.f.unmigriert ? geraete.f.stoerungen : [];
  const offeneMeldung = meldungen.filter((m) => m.status === "offen");
  const stand: AufgabenStand = {
    fehler,
    ueberbucht: geraete?.u.length ?? 0,
    defekte: stoerungen.length,
    anfragen: anfragenRes.count ?? zeilen.length,
    anfrageTage: tageSeit(zeilen[0]?.erstellt_am),
    meldungen: offeneMeldung.length,
    meldungenDringend: offeneMeldung.filter((m) => m.dringend).length,
    zusatzEntwurf: zusatz.filter((z) => z.status === "entwurf").length,
    zusatzOffen: zusatz.filter((z) => z.status === "offen").length,
    ueberfaellig: geld?.ueberfaellig.length ?? 0,
    kvs: kvs.length,
    ohneTermin: wartend,
    ohneAbholzeit: fertig.filter((t) => !t.abholung_am).length,
  };
  return {
    stand,
    tag,
    fertig,
    geld,
    kvs,
    zusatz,
    anfragen: zeilen,
    abwesend: (abwRes.data ?? []) as unknown as Abwesend[],
    stoerungen,
    geraeteFaellig: geraete && !geraete.f.unmigriert ? geraete.f.liste.filter((x) => x.stufe !== "spaeter") : [],
    inArbeit: tag.termine.filter((t) => t.status === "bestaetigt" && t.auftrag_status === "in_arbeit").length,
  };
}
