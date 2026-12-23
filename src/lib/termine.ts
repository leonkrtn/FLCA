import "server-only";
import { after } from "next/server";
import { einstellungen, type Einstellungen } from "./einstellungen";
import { ENV } from "./env";
import { fehlerMelden, weich } from "./fehler";
import { vollstaendig } from "./fahrzeug-daten";
import { scheinAblegen } from "./fahrzeugschein";
import { melden, verlauf } from "./ereignisse";
import { datumLangText, euro, kennzeichen as kennzeichenFormat, zeit } from "./format";
import { ics } from "./ics";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "./email/texte";
import { type Baustein, mail } from "./email/vorlagen";
import { mailer } from "./services/email";
import { pushSenden } from "./services/push";
import { belegungenAm, belegungenMitPerson, leistungNamen, planPersonen, planungAktiv } from "./mitarbeiter";
import { arbeitsfenster, schnitt, besteFreiePerson, freieSlotsMitPersonen, konflikte, type PersonSlot, type PlanPerson, type Umverteilung, umverteilungVorschlagen } from "./planung";
import { arbeitsende, dauerOhnePausen, type Belegung, freieSlots, type Slot } from "./slots";
import { db, DbFehler, dbRoh, pruefe } from "./supabase/admin";
import { berlin, berlinDatum, berlinUhrzeit, minuten, plusTage, istDatum, uhrzeit as uhrzeitAus, wochentag } from "./zeit";
import { abweichend } from "./anfrage-kontakt";
import { tagWort } from "./kundenmails/regeln";
import { markeModellTrennen } from "./rechnung/aehnlich";
import type { AuftragFelder } from "./auftrag-regeln";
import { angebotsPreiseFesthalten } from "./angebote/daten";
import { planGrundlage } from "./geraete/daten";
import { gesperrteLeistungen, kapazitaetAm as kapazitaetAmTag } from "./geraete/regeln";
import type { AngebotsPreis, GebuchterAngebotsPreis } from "./angebote/preise";

export type Leistung = {
  id: string;
  slug: string;
  name: string;
  kurz: string;
  beschreibung: string;
  kategorie: string;
  preis_cent: number | null;
  preis_ab: boolean;
  dauer_min: number;
  online_anfragbar: boolean;
  sichtbar: boolean;
  sortierung: number;
  bild_pfad: string | null;
  /** Felder für Rechnungen (seit der Migration „angebot“; in den Startdaten nicht vorhanden). */
  nummer?: string;
  einheit?: string;
  mwst_satz?: number;
  /** „leistung“ = Arbeit mit Dauer (Website, Termine); „position“ = Teil, Material, Zuschlag (nur Rechnung). */
  art?: "leistung" | "position";
  aktiv?: boolean;
  /** Weitere Namen, unter denen die Spracheingabe den Eintrag erkennt (seit der Migration „sprachnamen“). */
  sprachnamen?: string[];
  /** Vorlage für Ablaufpläne: Arbeitsschritte zum Abhaken (seit der Migration „ablaufplaene“). */
  ablauf_schritte?: string[];
  /** Anzahlung bei Online-Terminen: null = Standard aus den Einstellungen, 0 = keine (seit der Migration „kundenkonto“). */
  anzahlung_cent?: number | null;
  /** Nur für die Anzeige (Website): laufendes Angebot. preis_cent ist dann schon der Angebotspreis. */
  angebot?: AngebotsPreis | null;
};

/** Was als Termin eingetragen werden kann: Leistungen, keine Teile, nichts Ausgeblendetes. */
export const istTerminLeistung = (l: Pick<Leistung, "art" | "aktiv">) => (l.art ?? "leistung") === "leistung" && l.aktiv !== false;

export type Termin = {
  id: string;
  nummer: number;
  /** „ungeplant“: Werkstattauftrag, der noch auf seinen Termin wartet (seit der Migration „auftrag_ohne_termin“). */
  status: "ungeplant" | "angefragt" | "bestaetigt" | "abgelehnt" | "storniert" | "erledigt" | "nicht_erschienen";
  /** Leer nur bei einem Auftrag ohne Termin (Stand „ungeplant“ oder als solcher abgesagt). */
  beginn: string | null;
  ende: string | null;
  belegt_bis: string | null;
  leistung_id: string | null;
  /** Alle Leistungen des Termins (seit der Migration „mehrere_leistungen“, vorher fehlt das Feld). */
  leistung_ids?: string[];
  /** Namen aller Leistungen, mit Komma getrennt (bei frei eingetragener Arbeit auch deren Text). */
  leistung_name: string;
  notiz_kunde: string;
  notiz_intern: string;
  quelle: string;
  token: string;
  halten_bis: string | null;
  zugewiesen_an: string | null;
  auftrag_status: "offen" | "in_arbeit" | "fertig";
  km_stand: number | null;
  absage_grund: string;
  /** Am Tag der Anfrage geltende Angebotspreise je Leistung (seit der Migration „angebote“). */
  angebot_preise?: Record<string, GebuchterAngebotsPreis>;
  erstellt_am: string;
  /** Seit der Migration „gegenvorschlag“: War die Wunschzeit frei, ursprüngliche Wunschzeit, offener Vorschlag */
  wunschzeit_frei?: boolean;
  wunsch_beginn?: string | null;
  vorschlag_am?: string | null;
  vorschlag_nachricht?: string;
  /** Seit der Migration „abholung“: ab wann der Kunde sein fertiges Auto abholen kann (vom Büro geschickt). */
  abholung_am?: string | null;
  kunde: { id: string; name: string; email: string; telefon: string; firma: string } | null;
  fahrzeug: { id: string; kennzeichen: string; marke_modell: string } | null;
  mitarbeiter: { id: string; name: string } | null;
} & AuftragFelder;

// Der Fremdschlüssel ist ausgeschrieben, weil termine mehrfach auf profile zeigt (zugewiesen_an, auftrag_erteilt_von).
// Ohne ihn kann PostgREST die Verbindung nicht zuordnen und jede Abfrage schlägt fehl.
export const TERMIN_FELDER =
  "*, kunde:kunden(id, name, email, telefon, firma), fahrzeug:fahrzeuge(id, kennzeichen, marke_modell), mitarbeiter:profile!termine_zugewiesen_an_fkey(id, name)";

/** Termin mit Uhrzeit. Kalender, Mails und Planung kennen nur solche; wer nach Zeiträumen fragt, bekommt nur solche. */
export type GeplanterTermin = Termin & { beginn: string; ende: string; belegt_bis: string };

export const istGeplant = <T extends Pick<Termin, "beginn" | "ende" | "belegt_bis">>(t: T): t is T & { beginn: string; ende: string; belegt_bis: string } =>
  t.beginn !== null && t.ende !== null && t.belegt_bis !== null;

/** Für Abläufe, die eine Uhrzeit brauchen (bestätigen, verschieben, Mails): ohne Zeit eine Meldung statt eines Absturzes. */
export function geplant(t: Termin): GeplanterTermin {
  if (!istGeplant(t)) throw new TerminFehler("Dieser Auftrag hat noch keinen Termin. Bitte zuerst einplanen.");
  return t;
}

export const STATUS_TEXT: Record<Termin["status"], string> = {
  ungeplant: "Ohne Termin",
  angefragt: "Angefragt",
  bestaetigt: "Bestätigt",
  abgelehnt: "Abgelehnt",
  storniert: "Storniert",
  erledigt: "Erledigt",
  nicht_erschienen: "Nicht erschienen",
};

export class TerminFehler extends Error {}

/**
 * Die gewählte Person passt nicht (arbeitet nicht, ist abwesend, darf die Leistung nicht, hat schon etwas).
 * In der Verwaltung nur eine Warnung: Mit „trotzdem“ wird gespeichert.
 */
export class PlanungsWarnung extends TerminFehler {
  constructor(readonly gruende: string[]) {
    super(gruende.join(" "));
  }
}

/** Fehlermeldungen der Datenbankfunktionen in Sätze für Menschen übersetzen. */
function dbFehler(error: unknown, intern = false): never {
  const text = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  // In der Verwaltung ist „voll“ nur eine Warnung, die sich mit „Trotzdem speichern“ übergehen lässt.
  if (intern && text.includes("SLOT_BELEGT")) throw new PlanungsWarnung(["Zu der Zeit ist die Werkstatt voll (alle Arbeitsplätze belegt)."]);
  if (text.includes("PERSON_BELEGT")) throw new PlanungsWarnung(["Der Mitarbeiter hat zu der Zeit schon einen anderen Termin."]);
  if (text.includes("SLOT_BELEGT")) throw new TerminFehler("Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.");
  if (text.includes("FALSCHER_STATUS")) throw new TerminFehler("Der Termin wurde in der Zwischenzeit schon bearbeitet.");
  if (text.includes("SCHON_VERGEBEN")) throw new TerminFehler("Den hat gerade jemand anderes genommen.");
  if (text.includes("NICHT_GEFUNDEN")) throw new TerminFehler("Termin nicht gefunden.");
  // Alles andere ist ein Fehler im System, kein Planungsproblem: mit Ursache und Abhilfe weiterreichen.
  throw error instanceof Error ? error : new DbFehler(error as { message: string; code?: string });
}

export async function leistungen(nurSichtbar = true): Promise<Leistung[]> {
  let q = db().from("leistungen").select("*").order("sortierung");
  if (nurSichtbar) q = q.eq("sichtbar", true);
  return pruefe<Leistung[]>(await q);
}

/** Höchstens so viele Leistungen pro Termin; mehr passt ohnehin nicht in einen Werkstatttag. */
export const MAX_LEISTUNGEN = 8;

/** Leistungen eines Termins in der Reihenfolge der Preisliste, doppelte und unbekannte fallen weg. */
export async function terminLeistungen(ids: string[], nurOnline = false): Promise<Leistung[]> {
  const eindeutig = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/.test(id)))].slice(0, MAX_LEISTUNGEN);
  if (!eindeutig.length) return [];
  let q = db().from("leistungen").select("*").in("id", eindeutig).order("sortierung");
  if (nurOnline) q = q.eq("sichtbar", true).eq("online_anfragbar", true);
  return pruefe<Leistung[]>(await q).filter(istTerminLeistung);
}

/** Gesamtdauer: Die Arbeiten laufen nacheinander am selben Auto. */
export const gesamtDauer = (l: Pick<Leistung, "dauer_min">[]) => l.reduce((s, x) => s + x.dauer_min, 0);

export async function terminLaden(id: string): Promise<Termin | null> {
  // Fehler weiterreichen statt null: Sonst sieht eine kaputte Abfrage aus wie „Termin nicht gefunden“.
  return pruefe<Termin | null>(await db().from("termine").select(TERMIN_FELDER).eq("id", id).maybeSingle());
}

// Ohne Termin heißt: keine Zeit und nicht abgesagt. Gefragt wird nach der leeren Zeit statt nach dem Stand
// „ungeplant“, damit Listen und Zähler auch vor der Migration „auftrag_ohne_termin“ laufen (dann: keine).

/** Werkstattaufträge, die auf ihren Termin warten, die ältesten zuerst. */
export async function auftraegeOhneTermin(): Promise<Termin[]> {
  const q = db().from("termine").select(TERMIN_FELDER).is("beginn", null).neq("status", "storniert");
  return pruefe<Termin[]>(await q.order("auftrag_angelegt_am", { ascending: true }).limit(200));
}

export async function auftraegeOhneTerminAnzahl(): Promise<number> {
  const { count } = await db().from("termine").select("id", { count: "exact", head: true }).is("beginn", null).neq("status", "storniert");
  return count ?? 0;
}

export async function terminPerToken(token: string): Promise<Termin | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return pruefe<Termin | null>(await db().from("termine").select(TERMIN_FELDER).eq("token", token).maybeSingle());
}

// ---------------------------------------------------------------------------
// Freie Termine
// ---------------------------------------------------------------------------

/** Belegte Zeiten: bestätigte Termine und Anfragen, deren Haltezeit noch läuft (wie belegung_max in der Datenbank). */
async function belegungen(von: Date, bis: Date): Promise<(Belegung & { id: string })[]> {
  const termine = await db()
    .from("termine")
    .select("id, beginn, belegt_bis, status, halten_bis")
    .in("status", ["angefragt", "bestaetigt"])
    .lt("beginn", bis.toISOString())
    .gt("belegt_bis", von.toISOString());
  const jetzt = Date.now();
  return pruefe<{ id: string; beginn: string; belegt_bis: string; status: string; halten_bis: string | null }[]>(termine)
    .filter((t) => t.status === "bestaetigt" || !t.halten_bis || new Date(t.halten_bis).getTime() > jetzt)
    .map((t) => ({ id: t.id, beginn: new Date(t.beginn).getTime(), bis: new Date(t.belegt_bis).getTime(), gewicht: 1 }));
}

/**
 * Arbeitsplätze an einem Tag: „Fahrzeuge gleichzeitig“ minus Hebebühnen, die in der Geräteverwaltung als defekt
 * gemeldet sind. Anzeige freier Zeiten und Prüfung in der Datenbank rechnen mit derselben Zahl.
 */
async function platzAm(basis: number, zeitpunkt: Date | string | null | undefined): Promise<number> {
  if (!zeitpunkt) return basis;
  const { geraete, ausfaelle } = await planGrundlage();
  return ausfaelle.length ? kapazitaetAmTag(basis, geraete, ausfaelle, berlinDatum(new Date(zeitpunkt))) : basis;
}

/** Namen der Leistungen, die an diesem Tag nicht gehen, weil alle Geräte dafür defekt sind (leer = alles geht). */
async function gesperrtAm(ids: string[] | undefined, tag: string): Promise<string[]> {
  if (!ids?.length) return [];
  const { geraete, ausfaelle } = await planGrundlage();
  if (!ausfaelle.length) return [];
  const weg = gesperrteLeistungen(geraete, ausfaelle, tag);
  const treffer = ids.filter((id) => weg.has(id));
  if (!treffer.length) return [];
  const namen = await leistungNamen(treffer);
  return treffer.map((id) => namen[id] ?? "eine Leistung");
}

/**
 * Ein Tag für die Terminwahl. `slots`: frei (sofort zu halten). `anfragbar`: alle anderen Startzeiten in der
 * Öffnungszeit, zu denen die Arbeit am selben Tag fertig würde; die sind belegt, lassen sich aber trotzdem
 * anfragen (der Betrieb sagt zu, lehnt ab oder schlägt eine andere Zeit vor).
 */
export type Tagesangebot = { datum: string; slots: string[]; anfragbar: string[] };

/** Was für freie Zeiten zählt: Dauer und (für die Mitarbeiterplanung) welche Leistungen. */
export type Bedarf = { dauer_min: number; ids?: string[] };

const fensterAm = (e: Einstellungen, datum: string) => e.oeffnungszeiten[String(wochentag(datum)) as keyof Einstellungen["oeffnungszeiten"]] ?? [];

/**
 * Freie Startzeiten eines Datumsbereichs. Wird jemand eingeplant, muss zusätzlich ein passender Mitarbeiter
 * frei sein (planung.ts); sonst zählen wie früher nur Öffnungszeiten und Arbeitsplätze.
 */
async function slotsImBereich(bedarf: Bedarf, start: string, bisDatum: string, e: Einstellungen, ausser?: string): Promise<Map<string, PersonSlot[]>> {
  const { buchung } = e;
  const fruehestens = new Date(Date.now() + buchung.vorlaufStd * 3600000);
  const ergebnis = new Map<string, PersonSlot[]>();
  const mitPersonen = await planungAktiv();
  // Geräte einmal für den ganzen Bereich laden (Ausfälle von Arbeitsplätzen und Geräten für Leistungen)
  const [geladen, personen, geraete] = await Promise.all([
    mitPersonen ? belegungenMitPerson(berlin(start), berlin(bisDatum)) : belegungen(berlin(start), berlin(bisDatum)),
    mitPersonen ? planPersonen(start, bisDatum) : Promise.resolve([]),
    planGrundlage(),
  ]);
  // Ein Termin, der umgeplant wird, belegt seine eigene Zeit nicht
  const alle = ausser ? geladen.filter((b) => b.id !== ausser) : geladen;
  for (let d = start; d < bisDatum; d = plusTage(d, 1)) {
    const fenster = fensterAm(e, d);
    if (!fenster.length) {
      ergebnis.set(d, []);
      continue;
    }
    // Ist ein Gerät für eine der Leistungen an dem Tag defekt (alle dafür), gibt es keine Zeit
    if (bedarf.ids?.length && geraete.ausfaelle.length && bedarf.ids.some((l) => gesperrteLeistungen(geraete.geraete, geraete.ausfaelle, d).has(l))) {
      ergebnis.set(d, []);
      continue;
    }
    const kapazitaet = geraete.ausfaelle.length ? kapazitaetAmTag(buchung.kapazitaet, geraete.geraete, geraete.ausfaelle, d) : buchung.kapazitaet;
    const basis = { dauerMin: bedarf.dauer_min, pufferMin: buchung.pufferMin, rasterMin: buchung.rasterMin, kapazitaet, fruehestens };
    ergebnis.set(
      d,
      mitPersonen
        ? freieSlotsMitPersonen({ ...basis, datum: d, oeffnung: fenster, personen, leistungIds: bedarf.ids ?? [], belegungen: alle as Awaited<ReturnType<typeof belegungenMitPerson>> })
        : freieSlots({ ...basis, datum: d, fenster, belegungen: alle }).map((s) => ({ ...s, kandidaten: [] })),
    );
  }
  return ergebnis;
}

/** Freie Startzeiten für eine oder mehrere Leistungen in einem Datumsbereich. */
export async function freieTermine(bedarf: Bedarf, vonDatum: string, tage: number, e?: Einstellungen, ausser?: string): Promise<Tagesangebot[]> {
  const einst = e ?? (await einstellungen());
  const heute = berlinDatum();
  const letzter = plusTage(heute, einst.buchung.maxTage);
  const start = vonDatum < heute ? heute : vonDatum;
  const ende = plusTage(start, tage);
  const bisDatum = ende > letzter ? plusTage(letzter, 1) : ende;
  if (start > letzter) return [];
  const [slots, geraete] = await Promise.all([slotsImBereich(bedarf, start, bisDatum, einst, ausser), planGrundlage()]);
  return [...slots].map(([datum, liste]) => {
    const frei = liste.map((s) => zeit(s.beginn));
    // Gerät defekt: an dem Tag auch keine Anfrage zur belegten Zeit
    const gesperrt = Boolean(bedarf.ids?.length && geraete.ausfaelle.length && bedarf.ids.some((l) => gesperrteLeistungen(geraete.geraete, geraete.ausfaelle, datum).has(l)));
    return { datum, slots: frei, anfragbar: gesperrt ? [] : moeglicheZeiten(bedarf, datum, einst).filter((z) => !frei.includes(z)) };
  });
}

/** Alle Startzeiten im Raster der Öffnungszeit, zu denen die Arbeit am selben Tag fertig würde (ohne Belegung). */
function moeglicheZeiten(bedarf: Bedarf, datum: string, e: Einstellungen): string[] {
  const fenster = fensterAm(e, datum);
  const fruehestens = Date.now() + e.buchung.vorlaufStd * 3600000;
  const zeiten: string[] = [];
  for (const [von, bis] of fenster) {
    for (let start = minuten(von); start < minuten(bis); start += e.buchung.rasterMin) {
      if (arbeitsende(fenster, start, bedarf.dauer_min) === null) continue;
      if (berlin(datum, uhrzeitAus(start)).getTime() < fruehestens) continue;
      zeiten.push(uhrzeitAus(start));
    }
  }
  return zeiten;
}

/** Zeitraum einer Anfrage zu einer belegten Zeit: wie ein freier Slot, Pausen der Öffnungszeit übersprungen. */
function zeitraumInOeffnung(bedarf: Bedarf, datum: string, uhr: string, e: Einstellungen): Slot | null {
  if (!moeglicheZeiten(bedarf, datum, e).includes(uhr)) return null;
  const endeMin = arbeitsende(fensterAm(e, datum), minuten(uhr), bedarf.dauer_min)!;
  const ende = berlin(datum, uhrzeitAus(endeMin));
  return { beginn: berlin(datum, uhr), ende, bis: new Date(ende.getTime() + e.buchung.pufferMin * 60000) };
}

/** Zeitraum für einen frei gewählten Termin (Admin), auch außerhalb des Rasters. */
function zeitraum(datum: string, uhrzeit: string, dauerMin: number, e: Einstellungen, fenster = fensterAm(e, datum)): Slot {
  const beginn = berlin(datum, uhrzeit);
  const endeMin = arbeitsende(fenster, minuten(uhrzeit), dauerMin);
  const ende = endeMin === null ? new Date(beginn.getTime() + dauerMin * 60000) : berlin(datum, uhrzeitAus(endeMin));
  return { beginn, ende, bis: new Date(ende.getTime() + e.buchung.pufferMin * 60000) };
}

// ---------------------------------------------------------------------------
// Kunden und Fahrzeuge
// ---------------------------------------------------------------------------

/** Für ilike ohne Platzhalter: % und _ sind in einer E-Mail-Adresse erlaubte Zeichen, keine Muster. */
const genau = (s: string) => s.replace(/[\\%_]/g, (z) => `\\${z}`);

/**
 * Kunde in der Kartei über E-Mail oder Telefon finden (und mit den neuen Angaben aktualisieren), sonst neu
 * anlegen. Kunden außerhalb der Kartei (`in_kartei = false`, nur für einen Auftrag) zählen nicht als Treffer.
 * Nur für Angaben, die das Büro eingetragen hat; von der Website kommt der Kunde über `kundeAusAnfrage`.
 */
export async function kundeFindenOderAnlegen(k: { name: string; email: string; telefon: string; firma?: string }): Promise<string> {
  const email = k.email.trim().toLowerCase();
  const telefon = k.telefon.trim();
  let gefunden: { id: string } | null = null;
  if (email) {
    const { data } = await db().from("kunden").select("id").eq("in_kartei", true).ilike("email", genau(email)).limit(1).maybeSingle();
    gefunden = data;
  }
  if (!gefunden && telefon) {
    const { data } = await db().from("kunden").select("id").eq("in_kartei", true).eq("telefon", telefon).limit(1).maybeSingle();
    gefunden = data;
  }
  if (gefunden) {
    await db()
      .from("kunden")
      .update({ name: k.name, ...(email && { email }), ...(telefon && { telefon }) })
      .eq("id", gefunden.id);
    return gefunden.id;
  }
  const neu = pruefe(
    await db().from("kunden").insert({ name: k.name, email, telefon, firma: k.firma ?? "" }).select("id, nummer").single(),
  );
  await melden("kunde.angelegt", { kunde_id: neu.id, nummer: neu.nummer, name: k.name });
  return neu.id;
}

/**
 * Kunde zu einer Anfrage von der Website ohne Anmeldung. Niemand hat geprüft, wer da schreibt: Treffer ist nur
 * dieselbe E-Mail-Adresse, und in der Kartei wird nur Leeres ergänzt. Eine Telefonnummer kennt auch ein Fremder;
 * trüge er damit seine Adresse beim Kunden ein, gehörte ihm dessen Kundenkonto (es hängt an der E-Mail). Was
 * abweicht, steht im `hinweis` für die interne Notiz, und das Büro entscheidet.
 */
async function kundeAusAnfrage(k: { name: string; email: string; telefon: string }): Promise<{ kundeId: string; hinweis: string }> {
  const { data } = await db().from("kunden").select("id, name, telefon").eq("in_kartei", true).ilike("email", genau(k.email)).order("erstellt_am", { ascending: false }).limit(1).maybeSingle();
  if (data) {
    const leer = { ...(!data.name?.trim() && { name: k.name }), ...(!data.telefon?.trim() && k.telefon && { telefon: k.telefon }) };
    if (Object.keys(leer).length) await db().from("kunden").update(leer).eq("id", data.id);
    const anders = abweichend({ name: data.name ?? "", telefon: data.telefon ?? "" }, k);
    return { kundeId: data.id, hinweis: anders ? `In der Anfrage angegeben: ${anders}. Die Kartei ist unverändert.` : "" };
  }
  const { data: gleicheNummer } = k.telefon
    ? await db().from("kunden").select("nummer, name").eq("in_kartei", true).eq("telefon", k.telefon).limit(1).maybeSingle()
    : { data: null };
  const neu = pruefe(await db().from("kunden").insert({ name: k.name, email: k.email, telefon: k.telefon }).select("id, nummer").single());
  await melden("kunde.angelegt", { kunde_id: neu.id, nummer: neu.nummer, name: k.name });
  return { kundeId: neu.id, hinweis: gleicheNummer ? `Dieselbe Telefonnummer hat Kunde ${gleicheNummer.nummer} (${gleicheNummer.name}), aber mit anderer E-Mail-Adresse.` : "" };
}

/**
 * Fahrzeug zu einer Anfrage von der Website. Ein Kennzeichen steht auf der Straße: Gehört das Auto in der Kartei
 * jemand anderem, wird es nur verknüpft und bleibt mit FIN und Schein bei seinem Halter (wie `kontoFahrzeugAnlegen`).
 */
async function fahrzeugAusAnfrage(kennzeichen: string, kundeId: string, markeModell = ""): Promise<{ fahrzeugId: string | null; hinweis: string }> {
  const fahrzeugId = await fahrzeugFindenOderAnlegen(kennzeichen, kundeId, markeModell, "ohne_halter");
  const { data } = fahrzeugId ? await db().from("fahrzeuge").select("kennzeichen, halter:kunden(id, nummer, name)").eq("id", fahrzeugId).maybeSingle() : { data: null };
  const halter = data?.halter as unknown as { id: string; nummer: number; name: string } | null | undefined;
  return { fahrzeugId, hinweis: halter && halter.id !== kundeId ? `${data!.kennzeichen} gehört in der Kartei Kunde ${halter.nummer} (${halter.name}) und bleibt dort.` : "" };
}

/**
 * Angaben nur für diesen Auftrag (Frage „Als Kunde übernehmen?“ mit Nein beantwortet): eine Kundenzeile außerhalb
 * der Kartei, damit Termin, Mails und Rechnung Name, Telefon und E-Mail haben. Sie erscheint nicht unter Kunden
 * und in keiner Suche; auf ihrer Seite lässt sie sich später doch übernehmen (`kundeInKartei`).
 */
export async function kundeNurFuerAuftrag(k: { name: string; email: string; telefon: string; firma?: string }): Promise<string> {
  return pruefe(
    await db()
      .from("kunden")
      .insert({ name: k.name, email: k.email.trim().toLowerCase(), telefon: k.telefon.trim(), firma: k.firma ?? "", in_kartei: false })
      .select("id")
      .single(),
  ).id;
}

/**
 * Kunde, der im Formular aus der Kartei gewählt wurde: Der Termin hängt genau an ihm. Was dort eingetragen
 * ist (Name, Telefon, E-Mail), übernimmt die Kartei; leere Felder löschen nichts.
 */
export async function gewaehlterKunde(id: string, k: { name: string; email: string; telefon: string }): Promise<string> {
  const { data } = await db().from("kunden").select("id").eq("id", id).maybeSingle();
  if (!data) throw new TerminFehler("Der gewählte Kunde ist nicht mehr in der Kartei. Bitte neu wählen.");
  const email = k.email.trim().toLowerCase();
  const telefon = k.telefon.trim();
  const aenderung = { ...(k.name.trim() && { name: k.name.trim() }), ...(email && { email }), ...(telefon && { telefon }) };
  if (Object.keys(aenderung).length) await db().from("kunden").update(aenderung).eq("id", id);
  return id;
}

/** Gewähltes Fahrzeug, wenn es zu diesem Kunden gehört; sonst über das Kennzeichen wie bisher. */
async function gewaehltesFahrzeug(fahrzeugId: string | null | undefined, kennzeichen: string, kundeId: string, markeModell = "", umhaengen = true): Promise<string | null> {
  if (fahrzeugId) {
    const { data } = await db().from("fahrzeuge").select("id").eq("id", fahrzeugId).eq("kunde_id", kundeId).maybeSingle();
    if (data) return data.id;
  }
  return fahrzeugFindenOderAnlegen(kennzeichen, kundeId, markeModell, umhaengen);
}

/**
 * Fahrzeug über das Kennzeichen finden (und dem Kunden zuordnen) oder anlegen. `umhaengen: false` (Kunde nur für
 * einen Auftrag): Ein bekanntes Auto bleibt bei seinem Halter in der Kartei und wird nur verknüpft. „ohne_halter“
 * (nicht vom Büro am Kunden eingetragen): umgehängt wird nur ein Auto, das noch niemandem gehört.
 */
export async function fahrzeugFindenOderAnlegen(kennzeichen: string, kundeId: string, markeModell = "", umhaengen: boolean | "ohne_halter" = true): Promise<string | null> {
  const kz = kennzeichenFormat(kennzeichen);
  if (!kz) return null;
  const norm = kz.replace(/[^A-ZÄÖÜ0-9]/g, "");
  const { data } = await db().from("fahrzeuge").select("id, marke_modell, kunde_id").eq("kennzeichen_norm", norm).maybeSingle();
  if (data && (!umhaengen || (umhaengen === "ohne_halter" && data.kunde_id && data.kunde_id !== kundeId))) return data.id;
  if (data) {
    await db()
      .from("fahrzeuge")
      .update({ kunde_id: kundeId, kennzeichen: kz, ...(markeModell && !data.marke_modell && { marke_modell: markeModell, ...markeModellTrennen(markeModell) }) })
      .eq("id", data.id);
    return data.id;
  }
  // Die Website hat nur ein Feld „Marke/Modell“; getrennt wird geschätzt und ist im Beleg änderbar.
  return pruefe(await db().from("fahrzeuge").insert({ kennzeichen: kz, kunde_id: kundeId, marke_modell: markeModell, ...markeModellTrennen(markeModell) }).select("id").single()).id;
}

// ---------------------------------------------------------------------------
// Mails rund um den Termin
// ---------------------------------------------------------------------------

/** So lange stehen Abgabe und Abholung im Kalender des Kunden. */
const KALENDER_MIN = 15;

export function terminLink(t: Pick<Termin, "token">) {
  return `${ENV.siteUrl}/t/${t.token}`;
}

function terminFakten(t: GeplanterTermin, firma: Einstellungen["firma"]): [string, string][] {
  return [
    [(t.leistung_ids?.length ?? 0) > 1 ? "Leistungen" : "Leistung", t.leistung_name],
    ["Wann", `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr`],
    ...(t.fahrzeug ? ([["Fahrzeug", [t.fahrzeug.kennzeichen, t.fahrzeug.marke_modell].filter(Boolean).join(", ")]] as [string, string][]) : []),
    ["Wo", `${firma.strasse}, ${firma.plz} ${firma.ort}`],
  ];
}

/** Absatz zur Anzahlung in der Bestätigung, Texte aus Einstellungen → Automatische Mails („Anzahlung“). */
function anzahlungBausteine(e: Einstellungen, t: GeplanterTermin, z: { token: string; anzahlung_cent: number; faellig_bis: string | null }): Baustein[] {
  const m = mailTexte(e, "termin_anzahlung", {
    name: t.kunde?.name ?? "",
    leistung: t.leistung_name,
    datum: datumLangText(t.beginn),
    uhrzeit: zeit(t.beginn),
    fahrzeug: fahrzeugAngabe(t.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(t.fahrzeug),
    betrag: euro(z.anzahlung_cent),
    zahlbar_bis: z.faellig_bis ? `${datumLangText(z.faellig_bis)}, ${zeit(z.faellig_bis)} Uhr` : "zum Termin",
    frist: String(e.anzahlung.erstattungFristStd),
  });
  return [
    ...(m.text.trim() ? [{ art: "absatz" as const, text: m.text.trim() }] : []),
    { art: "link" as const, text: "Sie können [die Anzahlung hier sicher online bezahlen].", url: `${ENV.siteUrl}/z/${z.token}` },
    ...(m.schluss?.trim() ? [{ art: "absatz" as const, text: m.schluss.trim() }] : []),
  ];
}

async function kundenMail(
  t: GeplanterTermin,
  art: "eingang" | "eingang_eng" | "gegenvorschlag" | "bestaetigt" | "abgelehnt" | "zeit_abgelehnt" | "storniert" | "zeit_abgesagt" | "verschoben" | "erinnerung" | "abholung",
  /** Nur bei „bestaetigt“: verlangte Anzahlung mit Zahlungslink */
  zahlung?: { token: string; anzahlung_cent: number; faellig_bis: string | null } | null,
  schluessel?: string,
) {
  if (!t.kunde?.email) return;
  const e = await einstellungen();
  // Abschaltbar unter Einstellungen → Automatische Mails; der Rest gehört zum Ablauf und geht immer raus.
  if ((art === "eingang" || art === "eingang_eng") && !e.automatik.eingang.aktiv) return;
  const { firma, buchung } = e;
  const link = terminLink(t);
  // Texte aus Einstellungen → Automatische Mails, Termin und Fahrzeug stehen im Fließtext. Links und der Grund einer
  // Absage kommen immer dazu.
  const m = mailTexte(e, `termin_${art}`, {
    name: t.kunde.name,
    leistung: t.leistung_name,
    datum: datumLangText(t.beginn),
    uhrzeit: zeit(t.beginn),
    fahrzeug: fahrzeugAngabe(t.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(t.fahrzeug),
    wunschzeit: t.wunsch_beginn ? `am ${datumLangText(t.wunsch_beginn)} um ${zeit(t.wunsch_beginn)} Uhr` : "zu Ihrer Wunschzeit",
    frei_bis: t.halten_bis ? `bis ${datumLangText(t.halten_bis)}, ${zeit(t.halten_bis)} Uhr,` : "",
    frist: String(buchung.stornoFristStd),
    abholung: t.abholung_am ? `am ${datumLangText(t.abholung_am)} ab ${zeit(t.abholung_am)} Uhr` : "",
    tag: tagWort(berlinDatum(), berlinDatum(new Date(t.beginn)), datumLangText(t.beginn)),
  });
  const absatz = (text: string | null | undefined) => (text?.trim() ? [{ art: "absatz" as const, text: text.trim() }] : []);
  const bausteine: Baustein[] = {
    eingang: [...absatz(m.text), { art: "link" as const, text: "Sie können [Ihre Anfrage jederzeit online ansehen].", url: link }],
    eingang_eng: [...absatz(m.text), { art: "link" as const, text: "Sie können [Ihre Anfrage jederzeit online ansehen].", url: link }],
    gegenvorschlag: [
      ...absatz(m.text),
      ...absatz(t.vorschlag_nachricht),
      { art: "link" as const, text: "Sie können [den Vorschlag mit einem Klick annehmen oder ablehnen].", url: link },
      ...absatz(m.schluss),
    ],
    bestaetigt: [
      ...absatz(m.text),
      ...(zahlung ? anzahlungBausteine(e, t, zahlung) : []),
      { art: "link" as const, text: "Sie können [Ihren Termin online ansehen oder absagen].", url: link },
      // Festpreise gelten für den üblichen Zustand (AGB § 4 Abs. 4); der Hinweis steht auch bei der Buchung
      ...(t.quelle === "website" ? absatz(buchung.mehrkostenHinweis) : []),
      ...absatz(m.schluss),
    ],
    verschoben: [...absatz(m.text), { art: "link" as const, text: "Sie können [Ihren Termin online ansehen].", url: link }],
    abgelehnt: [...absatz(m.text), ...absatz(t.absage_grund), { art: "link" as const, text: "Gerne können Sie sich [einen anderen Termin aussuchen].", url: `${ENV.siteUrl}/termin` }, ...absatz(m.schluss)],
    // Die Zeit klappt nicht, der erteilte Auftrag bleibt: kein Link zu einer neuen Anfrage, das Büro meldet sich.
    zeit_abgelehnt: [...absatz(m.text), ...absatz(t.absage_grund), ...absatz(m.schluss)],
    zeit_abgesagt: [...absatz(m.text), ...absatz(m.schluss)],
    storniert: [...absatz(m.text), { art: "link" as const, text: "Einen neuen Termin können Sie jederzeit [online anfragen].", url: `${ENV.siteUrl}/termin` }],
    erinnerung: [...absatz(m.text), { art: "link" as const, text: "Falls etwas dazwischenkommt, können Sie [den Termin online absagen].", url: link }],
    abholung: [...absatz(m.text), { art: "link" as const, text: "Sie können [Ihren Auftrag online ansehen].", url: link }, ...absatz(m.schluss)],
  }[art];

  const { text, html } = await mail(firma, { bausteine });
  const mitKalender = art === "bestaetigt" || art === "verschoben" || art === "storniert" || art === "zeit_abgesagt" || art === "abholung";
  // Im Kalender des Kunden stehen nur Abgabe und (später) Abholung, nie die Arbeitszeit: Er holt das Auto, wenn
  // wir uns melden, nicht zum geplanten Ende. Die Abholung ist ein eigener Eintrag (eigene UID).
  const abholung = art === "abholung" && t.abholung_am ? new Date(t.abholung_am) : null;
  const kalBeginn = abholung ?? new Date(t.beginn);
  const ergebnis = await mailer().senden({
    schluessel,
    an: t.kunde.email,
    betreff: m.betreff,
    text,
    html,
    antwortAn: firma.email,
    anhaenge: mitKalender
      ? [
          {
            dateiname: abholung ? "abholung.ics" : "termin.ics",
            typ: "text/calendar",
            inhalt: Buffer.from(
              ics({
                uid: abholung ? `${t.id}-abholung` : t.id,
                beginn: kalBeginn,
                ende: new Date(kalBeginn.getTime() + KALENDER_MIN * 60000),
                titel: `${abholung ? "Auto abholen" : "Auto abgeben"}: ${t.leistung_name} bei ${firma.name}`,
                ort: `${firma.name}, ${firma.strasse}, ${firma.plz} ${firma.ort}`,
                beschreibung: `${firma.hinweisAnfahrt}\nTermin ansehen: ${link}\nTelefon: ${firma.telefon}`,
                storniert: art === "storniert" || art === "zeit_abgesagt",
              }),
            ),
          },
        ]
      : undefined,
  });
  // Eine Kundenmail, die nicht rausgeht, gehört ins Fehlerprotokoll (Einstellungen → Fehler), nicht nur ins Log.
  if (!ergebnis.ok && schluessel) throw new Error(ergebnis.fehler);
  if (!ergebnis.ok) await fehlerMelden(new Error(`Mail „${art}“ zu Termin ${t.id} nicht versendet: ${ergebnis.fehler}`), "Terminmail an den Kunden");
}

async function betriebBenachrichtigen(t: GeplanterTermin, art: "neu" | "storniert" | "vorschlag_ja" | "vorschlag_nein") {
  const e = await einstellungen();
  const { firma, benachrichtigung } = e;
  const titel = mailTexte(e, ({ neu: "intern_anfrage", storniert: "intern_absage", vorschlag_ja: "intern_vorschlag_ja", vorschlag_nein: "intern_vorschlag_nein" } as const)[art], {
    leistung: t.leistung_name,
    belegt: t.wunschzeit_frei === false ? "(Wunschzeit belegt)" : "",
    name: t.kunde?.name ?? "",
    datum: datumLangText(t.beginn),
    uhrzeit: zeit(t.beginn),
  }).betreff;
  const text = `${t.kunde?.name ?? "Kunde"} · ${datumLangText(t.beginn)} ${zeit(t.beginn)} Uhr${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`;
  await Promise.all([
    pushSenden({ rollen: ["inhaber", "buero"] }, { titel, text, url: `/app/termine/${t.id}`, tag: `termin-${t.id}`, thema: "anfragen" }),
    (async () => {
      const { text: klartext } = await mail(firma, {
        signatur: false,
        bausteine: [
          {
            art: "fakten",
            zeilen: [
              ...terminFakten(t, firma).slice(0, 3),
              ["Kunde", t.kunde?.name ?? ""],
              ["Telefon", t.kunde?.telefon ?? ""],
              ["E-Mail", t.kunde?.email ?? ""],
              ...(t.notiz_kunde ? ([["Notiz", t.notiz_kunde]] as [string, string][]) : []),
              // Angaben weichen von der Kartei ab (`kundeAusAnfrage`): Telefon und Name oben kommen aus der Kartei
              ...(art === "neu" && t.notiz_intern ? ([["Hinweis", t.notiz_intern]] as [string, string][]) : []),
            ],
          },
          { art: "link", text: art === "neu" ? "Anfrage öffnen" : "Termin öffnen", url: `${ENV.siteUrl}/admin/termine/${t.id}` },
        ],
      });
      const an = benachrichtigung.emails.length ? benachrichtigung.emails : [firma.email];
      await mailer().senden({ an, betreff: titel, text: klartext, antwortAn: t.kunde?.email || undefined });
    })(),
  ]);
}

const ereignisDaten = (t: Termin) => ({
  termin_id: t.id,
  status: t.status,
  beginn: t.beginn,
  ende: t.ende,
  leistung: t.leistung_name,
  leistung_ids: t.leistung_ids ?? (t.leistung_id ? [t.leistung_id] : []),
  kunde: t.kunde ? { id: t.kunde.id, name: t.kunde.name, email: t.kunde.email, telefon: t.kunde.telefon } : null,
  kennzeichen: t.fahrzeug?.kennzeichen ?? null,
  mitarbeiter: t.mitarbeiter ? { id: t.mitarbeiter.id, name: t.mitarbeiter.name } : null,
});

/**
 * Mitarbeiter über ihre Aufträge informieren (Push in der Team-App). Bescheid bekommt nur, wer einen
 * bestätigten Termin hat: Anfragen sind noch nicht sicher und erscheinen dort auch nicht.
 */
async function personBenachrichtigen(profil: string | null | undefined, t: GeplanterTermin, art: "neu" | "geaendert" | "entfaellt") {
  if (!profil) return;
  const titel = { neu: "Neuer Auftrag für dich", geaendert: "Auftrag geändert", entfaellt: "Auftrag entfällt" }[art];
  const text = `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr · ${t.leistung_name}${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`;
  await pushSenden({ profile: [profil] }, { titel, text, url: "/team/woche", tag: `auftrag-${t.id}` });
}

// ---------------------------------------------------------------------------
// Abläufe
// ---------------------------------------------------------------------------

export type AnfrageEingabe = {
  leistungIds: string[];
  datum: string;
  uhrzeit: string;
  name: string;
  email: string;
  telefon: string;
  kennzeichen: string;
  fahrzeug?: string;
  notiz?: string;
  /** Angemeldet im Kundenkonto: der Kunde steht fest, statt über Mail und Telefon gesucht zu werden. */
  kontoKundeId?: string;
  /** Gewähltes Fahrzeug aus dem Kundenkonto (muss dem Kunden gehören). */
  fahrzeugId?: string | null;
  /** Hochgeladener Fahrzeugschein im Eingang (src/lib/fahrzeugschein.ts) */
  scheinPfad?: string;
};

/** Anfrage von der Website: hält den Slot, bis der Betrieb bestätigt (Standard 48 Stunden). */
export async function anfrageStellen(e: AnfrageEingabe): Promise<GeplanterTermin> {
  const einst = await einstellungen();
  if (!einst.buchung.aktiv) throw new TerminFehler("Online-Anfragen sind gerade pausiert. Bitte rufen Sie uns an.");
  const gewaehlt = await terminLeistungen(e.leistungIds, true);
  if (!gewaehlt.length) throw new TerminFehler("Bitte mindestens eine Leistung wählen.");
  if (gewaehlt.length !== new Set(e.leistungIds).size) throw new TerminFehler("Eine der gewählten Leistungen kann nicht online angefragt werden.");
  const { termin, eng } = await anfrageSpeichern(
    {
      bedarf: { dauer_min: gesamtDauer(gewaehlt), ids: gewaehlt.map((l) => l.id) },
      leistungen: gewaehlt,
      leistungName: gewaehlt.map((l) => l.name).join(", "),
      datum: e.datum,
      uhrzeit: e.uhrzeit,
      notiz: e.notiz ?? "",
      kontakt: async () => {
        if (e.kontoKundeId) {
          // Mit Konto: eigenes Fahrzeug direkt, ein neues Kennzeichen kommt zum Kunden des Kontos
          const eigenes = e.fahrzeugId
            ? (await db().from("fahrzeuge").select("id").eq("id", e.fahrzeugId).eq("kunde_id", e.kontoKundeId).maybeSingle()).data?.id
            : null;
          if (eigenes) return { kundeId: e.kontoKundeId, fahrzeugId: eigenes as string };
          return { kundeId: e.kontoKundeId, ...(await fahrzeugAusAnfrage(e.kennzeichen, e.kontoKundeId, e.fahrzeug)) };
        }
        const { kundeId, hinweis } = await kundeAusAnfrage({ name: e.name, email: e.email, telefon: e.telefon });
        const f = await fahrzeugAusAnfrage(e.kennzeichen, kundeId, e.fahrzeug);
        return { kundeId, fahrzeugId: f.fahrzeugId, hinweis: [hinweis, f.hinweis].filter(Boolean).join(" ") };
      },
    },
    einst,
  );
  // Der Schein gehört ans Fahrzeug; hat es schon alle Angaben, wird er gleich wieder gelöscht (scheinAblegen).
  if (e.scheinPfad && termin.fahrzeug?.id) {
    const fz = termin.fahrzeug.id;
    const pfad = e.scheinPfad;
    after(() =>
      weich(
        async () => {
          const { data: f } = await db().from("fahrzeuge").select("fin, hsn, tsn, motorcode, kunde_id, schein_pfad").eq("id", fz).maybeSingle();
          // Einen Schein, der schon da ist, ersetzt nur der angemeldete Halter: Das Kennzeichen kennt jeder
          const darfErsetzen = !f?.schein_pfad || (e.kontoKundeId !== undefined && f.kunde_id === e.kontoKundeId);
          await scheinAblegen(fz, pfad, "anfrage", darfErsetzen && !vollstaendig(f));
        },
        undefined,
        "Fahrzeugschein zur Anfrage ablegen",
      ),
    );
  }
  after(async () => {
    await Promise.all([kundenMail(termin, eng ? "eingang_eng" : "eingang"), betriebBenachrichtigen(termin, "neu"), melden("termin.angefragt", { ...ereignisDaten(termin), wunschzeit_frei: !eng })]);
  });
  return termin;
}

/**
 * Was ein Kostenvoranschlag an Werkstattzeit braucht: die Leistungen aus der Preisliste unter seinen Positionen
 * (mit ihrer Dauer). Stehen nur Teile oder freie Texte drin, gilt eine Stunde.
 */
export async function bedarfAusPositionen(artikelIds: (string | null | undefined)[]): Promise<{ bedarf: Bedarf; leistungen: Leistung[] }> {
  const leistungen = await terminLeistungen(artikelIds.filter((x): x is string => Boolean(x)));
  return { bedarf: { dauer_min: leistungen.length ? gesamtDauer(leistungen) : 60, ids: leistungen.map((l) => l.id) }, leistungen };
}

/** Was ein Termin aus einem Kostenvoranschlag braucht: Kunde, Fahrzeug, Positionen. */
export type KvFuerTermin = {
  nummer: string | null;
  kunde_id: string | null;
  empfaenger: { name: string; email?: string };
  fahrzeug: { kennzeichen?: string; marke?: string; modell?: string } | null;
  positionen: { artikel_id?: string | null }[];
};

/**
 * Kunde und Fahrzeug des Kostenvoranschlags in der Kartei. Ein bekanntes Auto bleibt bei seinem Halter (wie in
 * `kundeAusBeleg`): Wer den Kostenvoranschlag bekommt, muss nicht der Halter sein.
 */
async function kvKontakt(kv: KvFuerTermin): Promise<{ kundeId: string; fahrzeugId: string | null }> {
  const kundeId = kv.kunde_id ?? (await kundeFindenOderAnlegen({ name: kv.empfaenger.name, email: kv.empfaenger.email ?? "", telefon: "" }));
  const markeModell = [kv.fahrzeug?.marke, kv.fahrzeug?.modell].filter(Boolean).join(" ");
  return { kundeId, fahrzeugId: await fahrzeugFindenOderAnlegen(kv.fahrzeug?.kennzeichen ?? "", kundeId, markeModell, "ohne_halter") };
}

const kvArbeiten = (kv: Pick<KvFuerTermin, "nummer">, leistungen: Leistung[]) =>
  leistungen.map((l) => l.name).join(", ") || `Arbeiten laut Kostenvoranschlag ${kv.nummer ?? ""}`.trim();

/**
 * Werkstattauftrag, der noch auf seinen Termin wartet (aus einem angenommenen Kostenvoranschlag ohne Termin):
 * eine Terminzeile ohne Zeit im Stand „ungeplant“. Sie belegt keinen Arbeitsplatz und steht in keinem Kalender,
 * bis sie über `einplanen` (Büro) oder `anfrageAusKv` (Kunde über seinen Link) eine Zeit bekommt. Den Auftrag
 * darauf legt der Aufrufer an (`auftragAusKv`).
 */
export async function ungeplantAnlegen(kv: KvFuerTermin, quelle: "admin" | "website"): Promise<string> {
  const { leistungen: gewaehlt } = await bedarfAusPositionen(kv.positionen.map((p) => p.artikel_id));
  const { kundeId, fahrzeugId } = await kvKontakt(kv);
  const ids = gewaehlt.map((l) => l.id);
  const neu = pruefe(
    await db()
      .from("termine")
      .insert({
        status: "ungeplant",
        beginn: null,
        ende: null,
        belegt_bis: null,
        leistung_id: ids[0] ?? null,
        leistung_ids: ids,
        leistung_name: kvArbeiten(kv, gewaehlt),
        kunde_id: kundeId,
        fahrzeug_id: fahrzeugId,
        notiz_intern: `Zum Kostenvoranschlag ${kv.nummer ?? ""}`.trim(),
        quelle,
      })
      .select("id")
      .single(),
  );
  return neu.id as string;
}

/**
 * Der Kunde hat einen Kostenvoranschlag angenommen und wählt über seinen Link einen Termin: eine Anfrage wie von
 * der Website. Wartet der Auftrag schon ohne Termin (`ungeplantId`), bekommt genau diese Zeile die Zeit, es
 * entsteht kein zweiter Termin. Sonst (Annahme vor der Migration „auftrag_ohne_termin“) eine neue Anfrage, die
 * der Aufrufer über kvMitTerminVerknuepfen zum erteilten Auftrag macht.
 */
export async function anfrageAusKv(kv: KvFuerTermin, datum: string, uhrzeit: string, ungeplantId?: string): Promise<GeplanterTermin> {
  const einst = await einstellungen();
  if (!einst.buchung.aktiv) throw new TerminFehler("Online-Termine sind gerade pausiert. Bitte rufen Sie uns an.");
  const { bedarf, leistungen: gewaehlt } = await bedarfAusPositionen(kv.positionen.map((p) => p.artikel_id));
  const { termin, eng } = await anfrageSpeichern(
    {
      bedarf,
      leistungen: [],
      leistungName: kvArbeiten(kv, gewaehlt),
      datum,
      uhrzeit,
      notiz: `Zum Kostenvoranschlag ${kv.nummer ?? ""}`.trim(),
      kontakt: () => kvKontakt(kv),
      ungeplantId,
    },
    einst,
  );
  if (ungeplantId) await verlauf("termin", termin.id, `Termin vom Kunden angefragt: ${datumLangText(termin.beginn)}, ${zeit(termin.beginn)} Uhr`, null);
  after(async () => {
    await Promise.all([kundenMail(termin, eng ? "eingang_eng" : "eingang"), betriebBenachrichtigen(termin, "neu"), melden("termin.angefragt", { ...ereignisDaten(termin), wunschzeit_frei: !eng })]);
  });
  return termin;
}

/**
 * Speichert eine Anfrage zur gewählten Zeit. Frei: Termin wird gehalten und bekommt einen Mitarbeiter. Belegt,
 * aber in der Öffnungszeit: Anfrage trotzdem möglich, sie hält nichts frei; der Betrieb sagt zu, lehnt ab oder
 * schlägt eine andere Zeit vor. Kunde und Fahrzeug (`kontakt`) entstehen erst, wenn die Zeit passt.
 */
async function anfrageSpeichern(
  a: {
    bedarf: Bedarf;
    /** Leistungen, deren Angebotspreis am Termin festgehalten wird (vom Kostenvoranschlag: keine, dort gilt sein Preis) */
    leistungen: Leistung[];
    leistungName: string;
    datum: string;
    uhrzeit: string;
    notiz: string;
    /** `hinweis`: was dem Büro an den Angaben auffallen soll, kommt in die interne Notiz */
    kontakt: () => Promise<{ kundeId: string; fahrzeugId: string | null; hinweis?: string }>;
    /** Wartender Auftrag ohne Termin: Er bekommt die Zeit, statt dass eine neue Zeile entsteht. */
    ungeplantId?: string;
  },
  einst: Einstellungen,
): Promise<{ termin: GeplanterTermin; eng: boolean }> {
  const { bedarf } = a;
  if (a.datum > plusTage(berlinDatum(), einst.buchung.maxTage)) throw new TerminFehler("So weit im Voraus können wir noch keine Termine vergeben.");
  const gesperrt = await gesperrtAm(bedarf.ids, a.datum);
  if (gesperrt.length) throw new TerminFehler(`${gesperrt.join(", ")} ist an diesem Tag leider nicht möglich, weil ein Gerät ausfällt. Bitte wählen Sie einen anderen Tag.`);
  const frei = (await slotsImBereich(bedarf, a.datum, plusTage(a.datum, 1), einst)).get(a.datum)?.find((s) => zeit(s.beginn) === a.uhrzeit);
  const eng = frei ? null : zeitraumInOeffnung(bedarf, a.datum, a.uhrzeit, einst);
  if (!frei && !eng) throw new TerminFehler("Zu dieser Uhrzeit können wir den Termin nicht annehmen. Bitte wählen Sie eine andere Uhrzeit.");
  const slot = frei ?? { ...eng!, kandidaten: [] };
  // Der wartende Auftrag hat Kunde und Fahrzeug schon.
  const { kundeId, fahrzeugId, hinweis } = a.ungeplantId ? { kundeId: null, fahrzeugId: null, hinweis: "" } : await a.kontakt();
  const ids = bedarf.ids ?? [];

  // Der am wenigsten Ausgelastete zuerst. Hat ihn gerade jemand anders bekommen (gleichzeitige Anfrage), der Nächste.
  // Ist auch der Letzte weg, wird es eine Anfrage zur belegten Zeit statt einer Fehlermeldung.
  const versuche: { profil: string | null; ende: Date; bis: Date; eng?: boolean }[] = frei?.kandidaten.length ? [...frei.kandidaten] : [{ profil: null, ende: slot.ende, bis: slot.bis, eng: !frei }];
  if (frei) versuche.push({ profil: null, ende: slot.ende, bis: slot.bis, eng: true });
  let id: string | null = null;
  let warEng = false;
  for (const k of versuche) {
    // Eine Anfrage zur belegten Zeit hält nichts frei, sonst sperrte sie anderen Kunden die Zeit.
    const halten = new Date(Date.now() + (k.eng ? 0 : einst.buchung.haltenStd * 3600000)).toISOString();
    if (a.ungeplantId) {
      const { error } = await dbRoh().rpc("termin_einplanen", {
        p_id: a.ungeplantId,
        p_beginn: slot.beginn.toISOString(),
        p_ende: k.ende.toISOString(),
        p_bis: k.bis.toISOString(),
        p_person: k.profil,
        p_status: "angefragt",
        p_halten_bis: halten,
        p_kapazitaet: await platzAm(einst.buchung.kapazitaet, slot.beginn),
        p_ueberbuchen: Boolean(k.eng),
      });
      if (!error) {
        id = a.ungeplantId;
        warEng = Boolean(k.eng);
        break;
      }
      if (error.message.includes("FALSCHER_STATUS")) throw new TerminFehler("Zu diesem Auftrag gibt es schon einen Termin.");
      if (!error.message.includes("PERSON_BELEGT") && !error.message.includes("SLOT_BELEGT")) dbFehler(error);
      continue;
    }
    const { data, error } = await dbRoh().rpc("termin_anlegen", {
      p: {
        beginn: slot.beginn.toISOString(),
        ende: k.ende.toISOString(),
        belegt_bis: k.bis.toISOString(),
        leistung_id: ids[0] ?? null,
        leistung_ids: ids,
        leistung_name: a.leistungName,
        kunde_id: kundeId,
        fahrzeug_id: fahrzeugId,
        notiz_kunde: a.notiz,
        notiz_intern: hinweis ?? "",
        quelle: "website",
        halten_bis: halten,
        zugewiesen_an: k.profil,
      },
      p_kapazitaet: await platzAm(einst.buchung.kapazitaet, slot.beginn),
      p_ueberbuchen: Boolean(k.eng),
    });
    if (!error) {
      id = data as string;
      warEng = Boolean(k.eng);
      break;
    }
    if (!error.message.includes("PERSON_BELEGT") && !error.message.includes("SLOT_BELEGT")) dbFehler(error);
  }
  if (!id) throw new TerminFehler("Die Anfrage konnte gerade nicht gespeichert werden. Bitte noch einmal versuchen.");
  if (warEng) await db().from("termine").update({ wunschzeit_frei: false }).eq("id", id);
  await angebotsPreiseFesthalten(id, a.leistungen);
  return { termin: geplant((await terminLaden(id))!), eng: warEng };
}

/** Planungsdaten rund um einen Zeitraum: wer kommt in Frage, was ist schon belegt. */
async function planungFuer(beginn: Date) {
  const datum = berlinDatum(beginn);
  const [personen, alle, aktiv] = await Promise.all([planPersonen(datum, datum, false), belegungenAm(datum), planungAktiv()]);
  return { datum, personen, alle, aktiv };
}

/** Büro trägt eine Leistung ein, deren Gerät an dem Tag defekt ist: Warnung, mit „Trotzdem speichern“ übergehbar. */
async function geraetePruefen(leistungIds: string[], datum: string, trotzdem: boolean) {
  if (trotzdem) return;
  const gesperrt = await gesperrtAm(leistungIds, datum);
  if (gesperrt.length) throw new PlanungsWarnung([`Für ${gesperrt.join(", ")} ist an diesem Tag kein Gerät in Betrieb (Defekt gemeldet).`]);
}

/**
 * Prüft, ob die Person den Termin machen kann, und wirft sonst eine PlanungsWarnung (außer bei `trotzdem`).
 * Wer nicht in der Planung steht (deaktiviert), wird nicht geprüft.
 */
async function personPruefen(profil: string | null, t: { beginn: Date; ende: Date; bis: Date; leistungIds: string[]; id?: string }, trotzdem: boolean) {
  if (!profil || trotzdem) return;
  const { personen, alle } = await planungFuer(t.beginn);
  const person = personen.find((p) => p.id === profil);
  if (!person) return;
  const gruende = konflikte(person, t, alle, await leistungNamen(t.leistungIds));
  if (gruende.length) throw new PlanungsWarnung(gruende);
}

/** Wer frei ist und passt (nur wer eingeplant wird). null, wenn niemand oder die Planung aus ist. */
async function automatischePerson(t: { beginn: Date; ende: Date; bis: Date; leistungIds: string[]; id?: string }, ausser: string[] = []): Promise<string | null> {
  const datum = berlinDatum(t.beginn);
  if (!(await planungAktiv())) return null;
  const [personen, alle] = await Promise.all([planPersonen(datum, datum), belegungenAm(datum)]);
  return besteFreiePerson(personen, t, alle, ausser)?.id ?? null;
}

/**
 * Kam ein Termin beim ersten Versuch doch an, obwohl das Handy keine Antwort bekam? Dann legt der zweite Versuch
 * keinen doppelten an. Nur derselbe Name zur selben Zeit, eben erst eingetragen.
 */
export async function ebenEingetragen(e: { datum: string; uhrzeit: string; name: string }): Promise<string | null> {
  const { data } = await db()
    .from("termine")
    .select("id, kunden!inner(name)")
    .eq("beginn", berlin(e.datum, e.uhrzeit).toISOString())
    .eq("status", "bestaetigt")
    .eq("quelle", "admin")
    .eq("kunden.name", e.name)
    .gte("erstellt_am", new Date(Date.now() - 30 * 60000).toISOString())
    .limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

/**
 * Termin direkt eintragen (Telefonkunde). Ist sofort bestätigt. Neben Leistungen aus der Preisliste kann eine
 * frei beschriebene Arbeit dazukommen; die Dauer ist dann von Hand anzugeben, sonst gilt die Summe.
 * `mitarbeiter`: eine Person, null = niemand, „auto“ = wer frei ist und passt.
 */
export async function terminEintragen(
  e: AnfrageEingabe & {
    leistungName?: string;
    dauerMin?: number;
    ueberbuchen?: boolean;
    mitarbeiter?: string | null | "auto";
    /** Aus der Kartei gewählt: Der Termin hängt direkt an diesem Kunden (und Fahrzeug) */
    kundeId?: string | null;
    fahrzeugId?: string | null;
    /** Ohne gewählten Kunden: false = Antwort „Nein“ auf „Als Kunde übernehmen?“, die Angaben gelten nur für diesen Termin */
    kartei?: boolean;
  },
  vonBenutzer: string,
): Promise<GeplanterTermin> {
  const einst = await einstellungen();
  const gewaehlt = await terminLeistungen(e.leistungIds);
  const frei = e.leistungName?.trim() ?? "";
  const dauer = e.dauerMin ?? (gewaehlt.length ? gesamtDauer(gewaehlt) : 60);
  const slot = zeitraum(e.datum, e.uhrzeit, dauer, einst);
  const plan = { ...slot, leistungIds: gewaehlt.map((l) => l.id) };
  const mitarbeiter = e.mitarbeiter === "auto" || e.mitarbeiter === undefined ? await automatischePerson(plan) : e.mitarbeiter;
  // Vor Kunde und Fahrzeug: Passt die Person nicht, soll noch nichts angelegt sein.
  if (e.mitarbeiter !== "auto") await personPruefen(mitarbeiter, plan, Boolean(e.ueberbuchen));
  await geraetePruefen(plan.leistungIds, e.datum, Boolean(e.ueberbuchen));
  const kontakt = { name: e.name, email: e.email, telefon: e.telefon };
  const nurAuftrag = !e.kundeId && e.kartei === false;
  const kundeId = e.kundeId ? await gewaehlterKunde(e.kundeId, kontakt) : nurAuftrag ? await kundeNurFuerAuftrag(kontakt) : await kundeFindenOderAnlegen(kontakt);
  const fahrzeugId = await gewaehltesFahrzeug(e.fahrzeugId, e.kennzeichen, kundeId, e.fahrzeug, !nurAuftrag);

  const { data: id, error } = await dbRoh().rpc("termin_anlegen", {
    p: {
      status: "bestaetigt",
      beginn: slot.beginn.toISOString(),
      ende: slot.ende.toISOString(),
      belegt_bis: slot.bis.toISOString(),
      leistung_id: gewaehlt[0]?.id ?? null,
      leistung_ids: gewaehlt.map((l) => l.id),
      leistung_name: [...gewaehlt.map((l) => l.name), frei].filter(Boolean).join(", ") || "Termin",
      kunde_id: kundeId,
      fahrzeug_id: fahrzeugId,
      notiz_intern: e.notiz ?? "",
      quelle: "admin",
      zugewiesen_an: mitarbeiter ?? null,
    },
    p_kapazitaet: await platzAm(einst.buchung.kapazitaet, slot.beginn),
    p_ueberbuchen: Boolean(e.ueberbuchen),
  });
  // Vom Büro eingetragen: „voll“ und „belegt“ sind Warnungen mit „Trotzdem speichern“, wie beim Umplanen
  if (error) dbFehler(error, true);
  await angebotsPreiseFesthalten(id as string, gewaehlt);
  const termin = geplant((await terminLaden(id as string))!);
  await verlauf("termin", termin.id, `Termin eingetragen${termin.mitarbeiter ? ` für ${termin.mitarbeiter.name}` : ""}`, vonBenutzer);
  after(async () => {
    await Promise.all([
      kundenMail(termin, "bestaetigt"),
      personBenachrichtigen(termin.zugewiesen_an, termin, "neu"),
      melden("termin.bestaetigt", ereignisDaten(termin)),
    ]);
  });
  return termin;
}

export const leistungIdsVon = (t: Pick<Termin, "leistung_ids" | "leistung_id">) => t.leistung_ids ?? (t.leistung_id ? [t.leistung_id] : []);

export async function bestaetigen(id: string, vonBenutzer: string | null, ueberbuchen = false, verlaufText?: string): Promise<void> {
  const { buchung } = await einstellungen();
  // Anfragen ohne Person (Planung war aus, Person fiel aus) bekommen beim Bestätigen jemanden, wenn möglich.
  const vorher = await terminLaden(id);
  if (vorher && vorher.status === "angefragt" && !vorher.zugewiesen_an && istGeplant(vorher)) {
    const zr = { beginn: new Date(vorher.beginn), ende: new Date(vorher.ende), bis: new Date(vorher.belegt_bis), leistungIds: leistungIdsVon(vorher), id };
    const person = await automatischePerson(zr);
    // Klappt das nicht (gerade vergeben), wird trotzdem bestätigt, nur eben ohne Person.
    if (person) await umplanenRpc(id, zr, person, buchung.kapazitaet, false).catch(() => undefined);
  }
  const { error } = await dbRoh().rpc("termin_bestaetigen", { p_id: id, p_kapazitaet: await platzAm(buchung.kapazitaet, vorher?.beginn), p_ueberbuchen: ueberbuchen });
  if (error) dbFehler(error, vonBenutzer !== null);
  const termin = geplant((await terminLaden(id))!);
  await verlauf("termin", id, verlaufText ?? (ueberbuchen ? "Bestätigt (trotz Warnung)" : "Bestätigt"), vonBenutzer);
  after(async () => {
    // Online-Termin von Neukunden: Anzahlung mit Link in der Bestätigung (nur mit Zahlungsanbieter, sonst null)
    const zahlung = await weich(async () => (await import("./zahlung/daten")).anzahlungAnfordern(termin), null, "Anzahlung anfordern");
    await Promise.all([
      kundenMail(termin, "bestaetigt", zahlung),
      personBenachrichtigen(termin.zugewiesen_an, termin, "neu"),
      melden("termin.bestaetigt", ereignisDaten(termin)),
    ]);
  });
}

/**
 * Anfrage ablehnen. Hängt an ihr ein erteilter Werkstattauftrag (Kostenvoranschlag angenommen), passt nur die
 * Zeit nicht: Der Auftrag wartet dann wieder ohne Termin, statt mit der Anfrage zu verschwinden.
 */
export async function ablehnen(id: string, grund: string, vonBenutzer: string): Promise<void> {
  const vorher = await terminLaden(id);
  if (vorher?.auftrag_erteilt_am && vorher.status === "angefragt") {
    await zeitAufheben(id, { benutzer: vonBenutzer }, grund, "abgelehnt");
    return;
  }
  const { data, error } = await db()
    .from("termine")
    .update({ status: "abgelehnt", absage_grund: grund, halten_bis: null })
    .eq("id", id)
    .eq("status", "angefragt")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new TerminFehler("Die Anfrage wurde in der Zwischenzeit schon bearbeitet.");
  const termin = geplant((await terminLaden(id))!);
  await verlauf("termin", id, `Abgelehnt${grund ? `: ${grund}` : ""}`, vonBenutzer);
  after(async () => {
    await Promise.all([kundenMail(termin, "abgelehnt"), melden("termin.abgelehnt", ereignisDaten(termin))]);
  });
}

/**
 * Absage durch den Betrieb oder (über den Link, mit Frist) durch den Kunden. Ein Auftrag ohne Termin lässt sich
 * nur in der Verwaltung absagen; der Kunde bekommt dafür keine Mail (es gab keinen Termin, das Büro sagt es ihm).
 * Sagt der Kunde einen Termin ab, an dem ein erteilter Auftrag hängt, entfällt nur die Zeit: Der Auftrag wartet
 * wieder ohne Termin und das Büro klärt den Rest (einen erteilten Auftrag zieht man nicht mit einem Klick zurück).
 */
export async function stornieren(id: string, durch: { kunde: true; widerruf?: boolean } | { benutzer: string | null }, grund = ""): Promise<void> {
  const termin = await terminLaden(id);
  // Widerruf über die Widerrufsfunktion (src/lib/widerruf.ts): gilt jederzeit in der Frist, auch kurz vorher und
  // für den ganzen Auftrag, nicht nur für die Zeit. Ob noch nichts angefangen hat, prüft `widerrufSagtAb` vorher.
  const widerruf = "kunde" in durch && durch.widerruf === true;
  const erlaubt = "kunde" in durch && !widerruf ? ["angefragt", "bestaetigt"] : ["ungeplant", "angefragt", "bestaetigt"];
  if (!termin || !erlaubt.includes(termin.status)) throw new TerminFehler("Dieser Termin kann nicht mehr abgesagt werden.");
  if ("kunde" in durch && !widerruf) {
    const { buchung } = await einstellungen();
    if (termin.status === "bestaetigt" && termin.beginn && new Date(termin.beginn).getTime() - Date.now() < buchung.stornoFristStd * 3600000) {
      throw new TerminFehler(`Absagen ist online nur bis ${buchung.stornoFristStd} Stunden vorher möglich. Bitte rufen Sie uns an.`);
    }
    if (termin.auftrag_erteilt_am) {
      await zeitAufheben(id, durch, grund, "abgesagt");
      return;
    }
  }
  // Die Bedingung steht im Update selbst: Hat jemand den Termin inzwischen erledigt oder abgelehnt, bleibt er so.
  const { data, error } = await db()
    .from("termine")
    .update({ status: "storniert", halten_bis: null, absage_grund: grund })
    .eq("id", id)
    .in("status", erlaubt)
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new TerminFehler("Dieser Termin kann nicht mehr abgesagt werden.");
  const neu = (await terminLaden(id))!;
  const ohneZeit = termin.status === "ungeplant";
  await verlauf(
    "termin",
    id,
    widerruf ? "Vom Kunden widerrufen" : "kunde" in durch ? "Vom Kunden abgesagt" : `${ohneZeit ? "Auftrag abgesagt" : "Abgesagt"}${grund ? `: ${grund}` : ""}`,
    "kunde" in durch ? null : durch.benutzer,
  );
  after(async () => {
    await Promise.all([
      istGeplant(neu) ? kundenMail(neu, "storniert") : Promise.resolve(),
      // Beim Widerruf bekommt das Büro schon den eigenen Hinweis (intern_widerruf)
      "kunde" in durch && !widerruf && istGeplant(neu) ? betriebBenachrichtigen(neu, "storniert") : Promise.resolve(),
      termin.status === "bestaetigt" && istGeplant(termin) ? personBenachrichtigen(termin.zugewiesen_an, termin, "entfaellt") : Promise.resolve(),
      melden("termin.storniert", { ...ereignisDaten(neu), durch_kunde: "kunde" in durch, ...(widerruf ? { widerruf: true } : {}) }),
      // Anzahlung: erstatten oder einbehalten (AGB § 10 Abs. 3)
      weich(async () => (await import("./zahlung/daten")).nachAbsage(id, "kunde" in durch, termin.beginn), undefined, "Anzahlung nach Absage"),
    ]);
  });
}

/**
 * Nur die Zeit fällt weg, der Werkstattauftrag bleibt und wartet wieder ohne Termin (Stand „ungeplant“):
 * Anfrage zu einem erteilten Auftrag abgelehnt, Gegenvorschlag nicht angenommen, vom Kunden abgesagt oder in der
 * Verwaltung „Termin absagen, Auftrag behalten“. Hat die Werkstatt schon angefangen, geht das nicht mehr.
 */
export async function zeitAufheben(
  id: string,
  durch: { kunde: true } | { benutzer: string | null },
  grund = "",
  anlass: "abgelehnt" | "abgesagt" | "vorschlag_nein" = "abgesagt",
): Promise<void> {
  const termin = await terminLaden(id);
  if (!termin || !["angefragt", "bestaetigt"].includes(termin.status) || !istGeplant(termin)) throw new TerminFehler("Dieser Termin kann nicht mehr abgesagt werden.");
  if (!termin.auftrag_nummer) throw new TerminFehler("Ohne Werkstattauftrag gibt es nichts zu behalten. Bitte den Termin absagen.");
  if (termin.auftrag_status !== "offen") throw new TerminFehler("Die Werkstatt hat an diesem Auftrag schon angefangen. Bitte stattdessen verschieben.");
  const { data, error } = await db()
    .from("termine")
    .update({
      status: "ungeplant",
      beginn: null,
      ende: null,
      belegt_bis: null,
      halten_bis: null,
      zugewiesen_an: null,
      vorschlag_am: null,
      wunsch_beginn: null,
      wunschzeit_frei: true,
      absage_grund: grund,
    })
    .eq("id", id)
    .in("status", ["angefragt", "bestaetigt"])
    .eq("auftrag_status", "offen")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new TerminFehler("Der Termin wurde in der Zwischenzeit schon bearbeitet.");
  const kunde = "kunde" in durch;
  const text = {
    abgelehnt: "Angefragte Zeit abgelehnt, der Auftrag wartet wieder auf einen Termin",
    vorschlag_nein: "Gegenvorschlag vom Kunden abgelehnt, der Auftrag wartet wieder auf einen Termin",
    abgesagt: kunde ? "Termin vom Kunden abgesagt, der Auftrag wartet wieder auf einen Termin" : "Termin abgesagt, der Auftrag wartet wieder auf einen Termin",
  }[anlass];
  await verlauf("termin", id, `${text}${grund ? `: ${grund}` : ""}`, kunde ? null : durch.benutzer);
  const neu = (await terminLaden(id))!;
  // Mails und Push beschreiben die Zeit, die wegfällt: deshalb mit dem Stand von vorher.
  const vorher = { ...termin, absage_grund: grund };
  after(async () => {
    await Promise.all([
      anlass === "vorschlag_nein" ? Promise.resolve() : kundenMail(vorher, anlass === "abgelehnt" ? "zeit_abgelehnt" : "zeit_abgesagt"),
      // Beim abgelehnten Gegenvorschlag schreibt vorschlagAntworten dem Büro selbst.
      kunde && anlass !== "vorschlag_nein" ? betriebBenachrichtigen(vorher, "storniert") : Promise.resolve(),
      termin.status === "bestaetigt" ? personBenachrichtigen(termin.zugewiesen_an, termin, "entfaellt") : Promise.resolve(),
      melden("termin.zeit_aufgehoben", { ...ereignisDaten(neu), vorher_beginn: termin.beginn, anlass, durch_kunde: kunde }),
      // Die reservierte Zeit fällt weg: Anzahlung wie bei einer Absage
      weich(async () => (await import("./zahlung/daten")).nachAbsage(id, kunde, termin.beginn), undefined, "Anzahlung nach Absage"),
    ]);
  });
}

type Zeitraum = { beginn: Date; ende: Date; bis: Date };

async function umplanenRpc(id: string, z: Zeitraum, person: string | null, kapazitaet: number, ueberbuchen: boolean) {
  const { error } = await dbRoh().rpc("termin_umplanen", {
    p_id: id,
    p_beginn: z.beginn.toISOString(),
    p_ende: z.ende.toISOString(),
    p_bis: z.bis.toISOString(),
    p_person: person,
    p_kapazitaet: await platzAm(kapazitaet, z.beginn),
    p_ueberbuchen: ueberbuchen,
  });
  if (error) dbFehler(error, true);
}

async function planFenster(e: Einstellungen, tag: string, profil: string | null) {
  const offen = fensterAm(e, tag);
  if (!profil) return offen;
  const person = (await planPersonen(tag, tag, false)).find((p) => p.id === profil);
  return person ? schnitt(offen, arbeitsfenster(person, tag)) : offen;
}

export async function verschiebeBedarf(t: GeplanterTermin, e: Einstellungen): Promise<Bedarf> {
  const beginn = new Date(t.beginn);
  const ende = new Date(t.ende);
  const datum = berlinDatum(beginn);
  const start = minuten(berlinUhrzeit(beginn));
  const dauer = Math.round((ende.getTime() - beginn.getTime()) / 60000);
  const fenster = await planFenster(e, datum, t.zugewiesen_an);
  return { dauer_min: dauerOhnePausen(fenster, start, start + dauer), ids: leistungIdsVon(t) };
}

/**
 * Zeit und/oder Mitarbeiter eines offenen Termins ändern (Verschieben, Zuteilen, Ziehen im Kalender). Die Dauer
 * bleibt. Passt die Person nicht, gibt es eine PlanungsWarnung, außer bei `trotzdem`. Der Kunde bekommt nur
 * bei einer neuen Uhrzeit eine Mail, die Mitarbeiter bei jeder Änderung einen Push.
 */
export async function umplanen(
  id: string,
  ziel: { datum?: string; uhrzeit?: string; mitarbeiter?: string | null },
  vonBenutzer: string | null,
  trotzdem = false,
  reserviert?: Slot,
): Promise<Termin> {
  const geladen = await terminLaden(id);
  if (!geladen) throw new TerminFehler("Termin nicht gefunden.");
  if (geladen.status === "ungeplant") throw new TerminFehler("Dieser Auftrag hat noch keinen Termin. Bitte einplanen.");
  if (!["angefragt", "bestaetigt"].includes(geladen.status)) throw new TerminFehler("Nur offene Termine lassen sich umplanen.");
  const termin = geplant(geladen);
  const e = await einstellungen();
  const { buchung } = e;
  const alt = new Date(termin.beginn);
  const datum = ziel.datum ?? berlinDatum(alt);
  const uhr = ziel.uhrzeit ?? berlinUhrzeit(alt);
  const zeitGeaendert = datum !== berlinDatum(alt) || uhr !== berlinUhrzeit(alt);
  const person = ziel.mitarbeiter === undefined ? termin.zugewiesen_an : ziel.mitarbeiter;
  let z = { beginn: alt, ende: new Date(termin.ende), bis: new Date(termin.belegt_bis) };
  if (zeitGeaendert) {
    await geraetePruefen(leistungIdsVon(termin), datum, trotzdem);
    z = reserviert ?? zeitraum(datum, uhr, (await verschiebeBedarf(termin, e)).dauer_min, e, await planFenster(e, datum, person));
  }
  const personGeaendert = person !== termin.zugewiesen_an;
  if (!zeitGeaendert && !personGeaendert) return termin;

  await personPruefen(person, { ...z, leistungIds: leistungIdsVon(termin), id }, trotzdem);
  await umplanenRpc(id, z, person, buchung.kapazitaet, trotzdem);
  const neu = geplant((await terminLaden(id))!);

  const schritte = [
    zeitGeaendert ? `Verschoben auf ${datumLangText(z.beginn)}, ${zeit(z.beginn)} Uhr` : "",
    personGeaendert ? (neu.mitarbeiter ? `Zugeteilt an ${neu.mitarbeiter.name}` : "Mitarbeiter entfernt") : "",
  ].filter(Boolean);
  await verlauf("termin", id, schritte.join(", ") + (trotzdem ? " (trotz Warnung)" : ""), vonBenutzer);
  after(async () => {
    const bestaetigt = neu.status === "bestaetigt";
    await Promise.all([
      zeitGeaendert && bestaetigt ? kundenMail(neu, "verschoben") : Promise.resolve(),
      bestaetigt && personGeaendert ? personBenachrichtigen(termin.zugewiesen_an, termin, "entfaellt") : Promise.resolve(),
      bestaetigt ? personBenachrichtigen(neu.zugewiesen_an, neu, personGeaendert ? "neu" : "geaendert") : Promise.resolve(),
      zeitGeaendert ? melden("termin.verschoben", ereignisDaten(neu)) : Promise.resolve(),
      personGeaendert ? melden("termin.zugewiesen", { ...ereignisDaten(neu), vorher: termin.zugewiesen_an }) : Promise.resolve(),
    ]);
  });
  return neu;
}

/** Vorgaben fürs Einplanen: nächste volle Stunde und die Dauer aus den Leistungen des Auftrags (sonst eine Stunde). */
export async function einplanenVorgabe(t: Pick<Termin, "leistung_ids" | "leistung_id">): Promise<{ datum: string; uhrzeit: string; dauer: number }> {
  const naechste = new Date(Math.ceil((Date.now() + 1) / 3600000) * 3600000);
  const leistungen = await terminLeistungen(leistungIdsVon(t));
  return { datum: berlinDatum(naechste), uhrzeit: berlinUhrzeit(naechste), dauer: leistungen.length ? gesamtDauer(leistungen) : 60 };
}

/**
 * Auftrag ohne Termin einplanen (Verwaltung und Werkstatt-App): bekommt Zeit und Person und ist damit ein
 * bestätigter Termin, der Kunde bekommt die Bestätigung mit Kalenderdatei. Dauer aus den Leistungen des
 * Auftrags (sonst eine Stunde) oder von Hand. `mitarbeiter`: eine Person, null = niemand, „auto“ = wer frei ist
 * und passt. Prüfung der Arbeitsplätze und der Person wie beim Eintragen, mit `trotzdem` als Warnung übergehbar.
 */
export async function einplanen(
  id: string,
  ziel: { datum: string; uhrzeit: string; dauerMin?: number | null; mitarbeiter?: string | null | "auto" },
  vonBenutzer: string,
  trotzdem = false,
): Promise<GeplanterTermin> {
  const termin = await terminLaden(id);
  if (!termin) throw new TerminFehler("Termin nicht gefunden.");
  if (termin.status !== "ungeplant") throw new TerminFehler("Dieser Auftrag hat schon einen Termin.");
  const einst = await einstellungen();
  const { buchung } = einst;
  const leistungen = await terminLeistungen(leistungIdsVon(termin));
  const dauer = ziel.dauerMin ?? (leistungen.length ? gesamtDauer(leistungen) : 60);
  const slot = zeitraum(ziel.datum, ziel.uhrzeit, dauer, einst);
  const plan = { ...slot, leistungIds: leistungIdsVon(termin), id };
  const automatisch = ziel.mitarbeiter === "auto" || ziel.mitarbeiter === undefined;
  const person = automatisch ? await automatischePerson(plan) : (ziel.mitarbeiter ?? null);
  if (!automatisch) await personPruefen(person, plan, trotzdem);
  await geraetePruefen(plan.leistungIds, ziel.datum, trotzdem);
  const { error } = await dbRoh().rpc("termin_einplanen", {
    p_id: id,
    p_beginn: slot.beginn.toISOString(),
    p_ende: slot.ende.toISOString(),
    p_bis: slot.bis.toISOString(),
    p_person: person,
    p_status: "bestaetigt",
    p_halten_bis: null,
    p_kapazitaet: await platzAm(buchung.kapazitaet, slot.beginn),
    p_ueberbuchen: trotzdem,
  });
  if (error) {
    if (error.message.includes("FALSCHER_STATUS")) throw new TerminFehler("Dieser Auftrag hat inzwischen schon einen Termin.");
    dbFehler(error, true);
  }
  const neu = geplant((await terminLaden(id))!);
  await verlauf(
    "termin",
    id,
    `Eingeplant: ${datumLangText(neu.beginn)}, ${zeit(neu.beginn)} Uhr${neu.mitarbeiter ? ` für ${neu.mitarbeiter.name}` : ""}${trotzdem ? " (trotz Warnung)" : ""}`,
    vonBenutzer,
  );
  after(async () => {
    await Promise.all([
      kundenMail(neu, "bestaetigt"),
      personBenachrichtigen(neu.zugewiesen_an, neu, "neu"),
      melden("termin.bestaetigt", { ...ereignisDaten(neu), eingeplant: true }),
    ]);
  });
  return neu;
}

/**
 * Freien Auftrag selbst übernehmen (Team-App): dieselbe Prüfung wie beim Zuteilen (arbeitet, darf, ist frei),
 * ohne „trotzdem“. Die Datenbank (`termin_uebernehmen`) nimmt ihn nur, solange er noch niemandem gehört.
 */
export async function uebernehmen(id: string, person: string): Promise<Termin> {
  const termin = await terminLaden(id);
  if (!termin) throw new TerminFehler("Termin nicht gefunden.");
  if (termin.zugewiesen_an) throw new TerminFehler(termin.zugewiesen_an === person ? "Der Auftrag gehört schon dir." : "Den hat gerade jemand anderes genommen.");
  const g = geplant(termin);
  await personPruefen(person, { beginn: new Date(g.beginn), ende: new Date(g.ende), bis: new Date(g.belegt_bis), leistungIds: leistungIdsVon(g), id }, false);
  const { error } = await dbRoh().rpc("termin_uebernehmen", { p_id: id, p_person: person });
  if (error) dbFehler(error, true);
  const neu = (await terminLaden(id))!;
  await verlauf("termin", id, `${neu.mitarbeiter?.name ?? "Mitarbeiter"} hat den Auftrag in der Team-App übernommen`, person);
  after(() => melden("termin.zugewiesen", { ...ereignisDaten(neu), vorher: null }));
  return neu;
}

export async function verschieben(id: string, datum: string, uhrzeit: string, vonBenutzer: string, ueberbuchen = false): Promise<void> {
  await umplanen(id, { datum, uhrzeit }, vonBenutzer, ueberbuchen);
}

/**
 * Der Kunde verschiebt im Kundenkonto auf eine freie Zeit: nur offene Termine, nur bis zur Absagefrist
 * (`stornoFristStd`), nur Zeiten im Raster der Öffnungszeiten und nie über die Kapazität (Datenbank prüft).
 * Mit Mitarbeiterplanung übernimmt, wer zur neuen Zeit frei ist; ist niemand frei, geht es nicht.
 */
export async function kundeVerschieben(id: string, kundeId: string, datum: string, uhr: string): Promise<Termin> {
  const t = await terminLaden(id);
  if (!t || t.kunde?.id !== kundeId) throw new TerminFehler("Termin nicht gefunden.");
  if (!["angefragt", "bestaetigt"].includes(t.status) || !istGeplant(t)) throw new TerminFehler("Dieser Termin lässt sich nicht mehr verschieben.");
  const e = await einstellungen();
  if (new Date(t.beginn).getTime() - Date.now() < e.buchung.stornoFristStd * 3600000) {
    throw new TerminFehler(`Verschieben geht online nur bis ${e.buchung.stornoFristStd} Stunden vorher. Bitte rufen Sie uns an.`);
  }
  if (!istDatum(datum) || datum < berlinDatum() || datum > plusTage(berlinDatum(), e.buchung.maxTage)) {
    throw new TerminFehler("Bitte einen Tag im Buchungszeitraum wählen.");
  }
  // Genau den angebotenen Slot mit allen Pausen, Geräteausfällen und dem Puffer übernehmen.
  const bedarf = await verschiebeBedarf(t, e);
  const slots = await slotsImBereich(bedarf, datum, plusTage(datum, 1), e, id);
  const slot = slots.get(datum)?.find((s) => zeit(s.beginn) === uhr);
  if (!slot) throw new TerminFehler("Diese Zeit ist leider nicht mehr frei. Bitte eine andere wählen.");
  try {
    return await umplanen(id, { datum, uhrzeit: uhr, mitarbeiter: slot.kandidaten[0]?.profil }, null, false, slot);
  } catch (fehler) {
    if (fehler instanceof PlanungsWarnung) throw new TerminFehler("Zu dieser Zeit ist leider niemand frei. Bitte eine andere Zeit wählen.");
    throw fehler;
  }
}

// ---------------------------------------------------------------------------
// Anfrage beantworten: Ja, Nein oder Gegenvorschlag
// ---------------------------------------------------------------------------

/**
 * Lage einer Anfrage für die Entscheidung: Ist die Wunschzeit (noch) frei, und welche freien Zeiten liegen nah
 * dran (für einen Gegenvorschlag mit einem Klick)?
 */
export async function anfrageLage(termin: Termin): Promise<{ frei: boolean; text: string; vorschlaege: { datum: string; uhrzeit: string }[] }> {
  const t = geplant(termin);
  const e = await einstellungen();
  const bedarf = await verschiebeBedarf(t, e);
  const wunsch = new Date(t.beginn);
  const start = berlinDatum(wunsch) < berlinDatum() ? berlinDatum() : berlinDatum(wunsch);
  const slots = await slotsImBereich(bedarf, start, plusTage(start, 7), e, t.id);
  const alle = [...slots].flatMap(([datum, liste]) => liste.map((x) => ({ datum, uhrzeit: zeit(x.beginn), ms: x.beginn.getTime() })));
  const frei = alle.some((x) => x.ms === wunsch.getTime());
  // Die nächsten freien Zeiten um die Wunschzeit herum, chronologisch
  const vorschlaege = alle
    .filter((x) => x.ms !== wunsch.getTime())
    .sort((a, b) => Math.abs(a.ms - wunsch.getTime()) - Math.abs(b.ms - wunsch.getTime()))
    .slice(0, 6)
    .sort((a, b) => a.ms - b.ms)
    .map(({ datum, uhrzeit }) => ({ datum, uhrzeit }));
  const text = frei
    ? "Zur gewünschten Zeit ist frei."
    : (await planungAktiv())
      ? "Zur gewünschten Zeit ist kein passender Mitarbeiter oder kein Arbeitsplatz frei."
      : "Zur gewünschten Zeit ist die Werkstatt voll.";
  return { frei, text, vorschlaege };
}

/**
 * Gegenvorschlag an den Kunden: Die Anfrage rückt auf die neue Zeit und hält sie wie jede Anfrage (Haltezeit aus
 * den Einstellungen); die Wunschzeit bleibt gespeichert. Der Kunde nimmt über seinen Link an oder lehnt ab.
 * Ist die neue Zeit nicht frei, gibt es eine Warnung, die sich mit `trotzdem` übergehen lässt.
 */
export async function gegenvorschlag(id: string, datum: string, uhr: string, nachricht: string, vonBenutzer: string, trotzdem = false): Promise<void> {
  const geladen = await terminLaden(id);
  if (!geladen) throw new TerminFehler("Termin nicht gefunden.");
  if (geladen.status !== "angefragt") throw new TerminFehler("Einen Gegenvorschlag gibt es nur für offene Anfragen.");
  const termin = geplant(geladen);
  const e = await einstellungen();
  const bedarf = await verschiebeBedarf(termin, e);
  // Freie Zeit: mit Pausen und passendem Mitarbeiter wie auf der Website. Sonst nur mit Bestätigung.
  const slot = (await slotsImBereich(bedarf, datum, plusTage(datum, 1), e, id)).get(datum)?.find((x) => zeit(x.beginn) === uhr);
  if (!slot && !trotzdem) throw new PlanungsWarnung([`Am ${datumLangText(berlin(datum))} um ${uhr} Uhr ist eigentlich nichts frei.`]);
  const k = slot?.kandidaten[0];
  const z = slot ? { beginn: slot.beginn, ende: k?.ende ?? slot.ende, bis: k?.bis ?? slot.bis } : zeitraum(datum, uhr, bedarf.dauer_min, e);
  await umplanenRpc(id, z, k?.profil ?? null, e.buchung.kapazitaet, trotzdem);
  await db()
    .from("termine")
    .update({
      wunsch_beginn: termin.wunsch_beginn ?? termin.beginn,
      vorschlag_am: new Date().toISOString(),
      vorschlag_nachricht: nachricht,
      halten_bis: new Date(Date.now() + e.buchung.haltenStd * 3600000).toISOString(),
    })
    .eq("id", id)
    .eq("status", "angefragt");
  const neu = geplant((await terminLaden(id))!);
  await verlauf("termin", id, `Gegenvorschlag: ${datumLangText(z.beginn)}, ${zeit(z.beginn)} Uhr${trotzdem && !slot ? " (trotz Warnung)" : ""}`, vonBenutzer);
  after(async () => {
    await Promise.all([kundenMail(neu, "gegenvorschlag"), melden("termin.gegenvorschlag", { ...ereignisDaten(neu), wunsch_beginn: neu.wunsch_beginn })]);
  });
}

/** Antwort des Kunden auf einen Gegenvorschlag (über seinen Link). Ja = bestätigt, Nein = Anfrage zurückgezogen. */
export async function vorschlagAntworten(token: string, annehmen: boolean): Promise<Termin> {
  const termin = await terminPerToken(token);
  if (!termin || termin.status !== "angefragt" || !termin.vorschlag_am) throw new TerminFehler("Zu diesem Termin gibt es keinen offenen Vorschlag.");
  if (annehmen) {
    try {
      await bestaetigen(termin.id, null, false, "Gegenvorschlag vom Kunden angenommen");
    } catch (error) {
      if (error instanceof TerminFehler) throw new TerminFehler("Der vorgeschlagene Termin ist inzwischen leider vergeben. Bitte rufen Sie uns an oder wählen Sie einen neuen Termin.");
      throw error;
    }
  } else if (termin.auftrag_erteilt_am) {
    // Der Auftrag ist erteilt, nur die Zeit passt nicht: Er wartet wieder ohne Termin, das Büro meldet sich.
    await zeitAufheben(termin.id, { kunde: true }, "Gegenvorschlag passt dem Kunden nicht", "vorschlag_nein");
  } else {
    const { data } = await db()
      .from("termine")
      .update({ status: "storniert", halten_bis: null, absage_grund: "Gegenvorschlag passt dem Kunden nicht" })
      .eq("id", termin.id)
      .eq("status", "angefragt")
      .select("id");
    if (!data?.length) throw new TerminFehler("Diese Anfrage wurde in der Zwischenzeit schon bearbeitet.");
    await verlauf("termin", termin.id, "Gegenvorschlag vom Kunden abgelehnt", null);
  }
  const neu = (await terminLaden(termin.id))!;
  const auftragBleibt = !annehmen && Boolean(termin.auftrag_erteilt_am);
  after(async () => {
    await Promise.all([
      // Die Mail ans Büro nennt die vorgeschlagene Zeit, auch wenn sie jetzt weggefallen ist.
      betriebBenachrichtigen(istGeplant(neu) ? neu : geplant(termin), annehmen ? "vorschlag_ja" : "vorschlag_nein"),
      annehmen || auftragBleibt ? Promise.resolve() : melden("termin.storniert", { ...ereignisDaten(neu), durch_kunde: true, grund: "gegenvorschlag" }),
    ]);
  });
  return neu;
}

type Ausfall = { von: string; bis: string; von_zeit?: string | null; bis_zeit?: string | null };

/** Offene künftige Termine einer Person, die in ihre Abwesenheit fallen (Vorschau und Umverteilung). */
async function termineImAusfall(profil: string, a: Ausfall): Promise<GeplanterTermin[]> {
  const beginn = a.von_zeit ? berlin(a.von, a.von_zeit.slice(0, 5)) : berlin(a.von);
  const ende = a.bis_zeit ? berlin(a.bis, a.bis_zeit.slice(0, 5)) : berlin(plusTage(a.bis, 1));
  const { data } = await db()
    .from("termine")
    .select(TERMIN_FELDER)
    .eq("zugewiesen_an", profil)
    .in("status", ["angefragt", "bestaetigt"])
    .lt("beginn", ende.toISOString())
    .gt("ende", beginn.toISOString())
    .gte("beginn", new Date().toISOString())
    .order("beginn");
  // Nach Zeitraum gefragt: Jeder Treffer hat eine Zeit.
  return (data ?? []) as GeplanterTermin[];
}

const zeitraumVon = (t: GeplanterTermin) => ({ beginn: new Date(t.beginn), ende: new Date(t.ende), bis: new Date(t.belegt_bis), leistungIds: leistungIdsVon(t), id: t.id });

/**
 * Was beim Genehmigen mit den Terminen der Person geschähe: Vorschlag und Auswahl je Termin (Antragsseite).
 * `aktiv` false: Ohne Planung bleibt beim Genehmigen alles, wie es ist.
 */
export async function umverteilungVorschau(
  profil: string,
  a: Ausfall,
): Promise<{ aktiv: boolean; termine: (GeplanterTermin & Omit<Umverteilung, "id">)[]; personen: PlanPerson[] }> {
  const [aktiv, termine] = await Promise.all([planungAktiv(), termineImAusfall(profil, a)]);
  if (!aktiv || !termine.length) return { aktiv, termine: termine.map((t) => ({ ...t, vorschlag: null, moeglich: [] })), personen: [] };
  const von = berlinDatum(new Date(termine[0].beginn));
  const bis = berlinDatum(new Date(termine[termine.length - 1].beginn));
  const [personen, belegungen] = await Promise.all([planPersonen(von, bis), belegungenMitPerson(berlin(von), berlin(plusTage(bis, 1)))]);
  const vorschlaege = umverteilungVorschlagen(termine.map(zeitraumVon), personen, belegungen, profil);
  return { aktiv, termine: termine.map((t) => ({ ...t, ...vorschlaege.find((v) => v.id === t.id)! })), personen };
}

/**
 * Eine Person fällt aus (Urlaub genehmigt, krank, halber Tag frei): Ihre offenen Termine im Zeitraum gehen an
 * passende freie Kollegen. Was sich nicht unterbringen lässt, verliert die Person und steht in der Verwaltung
 * unter „ohne Mitarbeiter“. `vorgaben` (Antragsseite): je Termin die gewählte Person, null = bewusst ohne. Passt
 * eine gewählte Person inzwischen nicht mehr, wird wie ohne Vorgabe verteilt und unter `abweichend` gezählt.
 */
export async function nachAbwesenheitUmverteilen(
  profil: string,
  a: Ausfall,
  vonBenutzer: string | null,
  vorgaben: Map<string, string | null> = new Map(),
  anlass = "Abwesenheit",
): Promise<{ umverteilt: number; offen: number; abweichend: number }> {
  // Ohne Planung wird von Hand zugeteilt; dann bleibt alles, wie es ist, statt Termine stillschweigend zu leeren.
  if (!(await planungAktiv())) return { umverteilt: 0, offen: 0, abweichend: 0 };
  const { buchung } = await einstellungen();
  let umverteilt = 0;
  let offen = 0;
  let abweichend = 0;
  for (const t of await termineImAusfall(profil, a)) {
    const z = zeitraumVon(t);
    const vorgabe = vorgaben.get(t.id);
    let erledigt = false;
    if (vorgabe === null) {
      await umplanenRpc(t.id, z, null, buchung.kapazitaet, true);
      erledigt = true;
    } else if (vorgabe && vorgabe !== profil) {
      try {
        await personPruefen(vorgabe, z, false);
        await umplanenRpc(t.id, z, vorgabe, buchung.kapazitaet, false);
        erledigt = true;
      } catch (e) {
        // Inzwischen belegt oder abwesend: dann wie ohne Vorgabe. Ein Datenbankfehler soll auffallen.
        if (!(e instanceof TerminFehler)) throw e;
        abweichend++;
      }
    }
    if (!erledigt) {
      const neuePerson = await automatischePerson(z, [profil]);
      try {
        await umplanenRpc(t.id, z, neuePerson, buchung.kapazitaet, false);
      } catch (e) {
        // Nur wenn die Person nicht passt, ohne Person weiter; ein Datenbankfehler soll auffallen.
        if (!(e instanceof TerminFehler)) throw e;
        await umplanenRpc(t.id, z, null, buchung.kapazitaet, true);
      }
    }
    const neu = geplant((await terminLaden(t.id))!);
    if (neu.zugewiesen_an) umverteilt++;
    else offen++;
    await verlauf("termin", t.id, neu.mitarbeiter ? `Wegen ${anlass} an ${neu.mitarbeiter.name} gegeben` : `Wegen ${anlass} ohne Mitarbeiter`, vonBenutzer);
    after(async () => {
      if (neu.status === "bestaetigt") await personBenachrichtigen(neu.zugewiesen_an, neu, "neu");
      await melden("termin.zugewiesen", { ...ereignisDaten(neu), vorher: profil });
    });
  }
  if (offen) {
    after(() =>
      pushSenden(
        { rollen: ["inhaber", "buero"] },
        { titel: "Termine ohne Mitarbeiter", text: `${offen} ${offen === 1 ? "Termin braucht" : "Termine brauchen"} wegen einer Abwesenheit jemand Neues.`, url: "/app/team#ohne-mitarbeiter", thema: "team" },
      ),
    );
  }
  return { umverteilt, offen, abweichend };
}

export async function erledigen(id: string, vonBenutzer: string, status: "erledigt" | "nicht_erschienen" = "erledigt"): Promise<void> {
  const { data, error } = await db()
    .from("termine")
    // Werkstattauftrag nur bei „erledigt“ auf fertig: Ist der Kunde nicht gekommen, wurde nichts gemacht.
    .update(status === "erledigt" ? { status, auftrag_status: "fertig" } : { status })
    .eq("id", id)
    .in("status", ["bestaetigt", "angefragt"])
    .select("id");
  if (error) throw new DbFehler(error);
  // Sonst stünde „Erledigt“ bei einem Doppelklick zweimal im Verlauf und Webhooks bekämen termin.erledigt doppelt
  if (!data?.length) throw new TerminFehler("Der Termin wurde in der Zwischenzeit schon bearbeitet.");
  const termin = (await terminLaden(id))!;
  await verlauf("termin", id, status === "erledigt" ? "Erledigt" : "Kunde nicht erschienen", vonBenutzer);
  after(async () => {
    await melden(status === "erledigt" ? "termin.erledigt" : "termin.nicht_erschienen", ereignisDaten(termin));
    if (status === "nicht_erschienen") await weich(async () => (await import("./zahlung/daten")).nachNichtErschienen(id), undefined, "Anzahlung einbehalten");
  });
}

/**
 * Löscht einen Termin, mit Fotos und Verlauf. Die späteren Terminnummern rücken nach (termin_loeschen). Das geht,
 * weil die Terminnummer nur intern in Notizen erscheint (die lesen sie bei jedem Anzeigen neu), nie auf Belegen,
 * Kundenseiten, Mails oder Webhooks. Rechnungen zum Termin bleiben, sie verlieren nur den Verweis. Der Kunde
 * bekommt keine Mail: Wer ihm Bescheid geben will, sagt den Termin vorher ab.
 *
 * Was der Kunde schon bekommen hat, ist ein Geschäftsbrief und bleibt (Einstellungen → Archiv): verschickte
 * Kostenvoranschläge verlieren nur den Termin, ein verschickter oder erteilter Werkstattauftrag kommt als PDF mit
 * allen Daten, Unterschrift, Fotos und Verlauf ins Archiv. Das PDF entsteht vorher, weil danach der Termin fehlt.
 */
export async function loeschen(id: string, vonBenutzer: string): Promise<void> {
  const termin = await terminLaden(id);
  if (!termin) throw new TerminFehler("Termin nicht gefunden.");
  const { data: fotos } = await db().from("termin_fotos").select("pfad").eq("termin_id", id);
  const { data: kvs } = await db().from("kostenvoranschlaege").select("id, nummer, status").eq("termin_id", id);
  const archivieren = Boolean(termin.auftrag_nummer && (termin.auftrag_gesendet_am || termin.auftrag_erteilt_am));
  const pdfPfad = archivieren ? await auftragArchivPdf(id) : null;
  const { error } = await dbRoh().rpc("termin_loeschen", { p_id: id, p_pdf_pfad: pdfPfad, p_von: vonBenutzer });
  if (error) {
    if (pdfPfad) await db().storage.from("archiv").remove([pdfPfad]);
    dbFehler(error);
  }
  // Der Verlauf des Termins steht beim archivierten Auftrag in dessen Daten; der der Entwürfe geht mit ihnen.
  await db().from("verlauf").delete().eq("bezug_typ", "termin").eq("bezug_id", id);
  const entwuerfe = (kvs ?? []).filter((k) => k.status === "entwurf").map((k) => k.id as string);
  if (entwuerfe.length) await db().from("verlauf").delete().eq("bezug_typ", "kostenvoranschlag").in("bezug_id", entwuerfe);
  const archiviert = (kvs ?? []).filter((k) => k.status !== "entwurf");
  for (const k of archiviert) await verlauf("kostenvoranschlag", k.id as string, "Termin gelöscht, Kostenvoranschlag ins Archiv gelegt", vonBenutzer);
  after(async () => {
    if (termin.status === "bestaetigt" && istGeplant(termin) && new Date(termin.beginn).getTime() > Date.now()) await personBenachrichtigen(termin.zugewiesen_an, termin, "entfaellt");
    // Fotos eines archivierten Auftrags bleiben als Nachweis (Vorschäden), ihre Pfade stehen im Archiv.
    if (fotos?.length && !archivieren) await db().storage.from("auftragsfotos").remove(fotos.map((f) => f.pfad as string));
    await melden("termin.geloescht", {
      ...ereignisDaten(termin),
      geloescht_von: vonBenutzer,
      kostenvoranschlaege: (kvs ?? []).map((k) => k.nummer ?? k.id),
      archiviert: { auftrag: archivieren, kostenvoranschlaege: archiviert.map((k) => k.nummer ?? k.id) },
    });
  });
}

/** PDF des Auftrags, wie er beim Löschen aussieht, in den Speicher „archiv“. Scheitert es, archiviert die Datenbank die Daten trotzdem. */
async function auftragArchivPdf(terminId: string): Promise<string | null> {
  const { auftragLaden, auftragPdf, auftragDateiname } = await import("./auftrag");
  try {
    const t = await auftragLaden(terminId);
    if (!t) return null;
    const pfad = `auftraege/${terminId}/${auftragDateiname(t)}`;
    const { error } = await db().storage.from("archiv").upload(pfad, await auftragPdf(t), { contentType: "application/pdf", upsert: true });
    if (error) throw error;
    return pfad;
  } catch (error) {
    await fehlerMelden(error, "Werkstattauftrag fürs Archiv als PDF ablegen");
    return null;
  }
}

/**
 * Abholtermin an den Kunden, wenn das Auto fertig ist (Büro oder Inhaber): ab wann er es holen kann, mit eigenem
 * Kalendereintrag. Erneut senden überschreibt die Zeit; der Kunde bekommt eine neue Mail.
 */
export async function abholungSenden(id: string, datum: string, uhrzeit: string, vonBenutzer: string): Promise<{ gesendet: boolean }> {
  const t = await terminLaden(id);
  if (!t) throw new TerminFehler("Diesen Termin gibt es nicht mehr.");
  const g = geplant(t);
  if (!["bestaetigt", "erledigt"].includes(g.status)) throw new TerminFehler("Einen Abholtermin gibt es nur für bestätigte oder erledigte Termine.");
  const ab = berlin(datum, uhrzeit);
  if (ab.getTime() < new Date(g.beginn).getTime()) throw new TerminFehler("Die Abholung liegt vor der Abgabe. Bitte Datum und Uhrzeit prüfen.");
  await db().from("termine").update({ abholung_am: ab.toISOString() }).eq("id", id);
  const neu = { ...g, abholung_am: ab.toISOString() };
  await kundenMail(neu, "abholung");
  const wann = `${datumLangText(neu.abholung_am)}, ${zeit(neu.abholung_am)} Uhr`;
  await verlauf("termin", id, g.kunde?.email ? `Abholtermin an den Kunden gesendet: ab ${wann}` : `Abholung ab ${wann} eingetragen (keine E-Mail-Adresse)`, vonBenutzer);
  await melden("termin.abholung", { ...ereignisDaten(neu), abholung_am: neu.abholung_am });
  return { gesendet: Boolean(g.kunde?.email) };
}

/** Erinnerung vor dem Termin (aus dem Takt aufgerufen, Vorlauf unter Einstellungen → Automatische Mails). */
export async function erinnerungSenden(t: GeplanterTermin, schluessel: string): Promise<void> {
  await kundenMail(t, "erinnerung", null, schluessel);
  await db().from("termine").update({ erinnerung_am: new Date().toISOString() }).eq("id", t.id);
}
