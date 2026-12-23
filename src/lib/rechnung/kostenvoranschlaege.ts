import "server-only";
import { einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { melden, verlauf } from "../ereignisse";
import { datum, euro } from "../format";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { mailer } from "../services/email";
import { pushSenden } from "../services/push";
import { db, DbFehler, dbRoh, pruefe } from "../supabase/admin";
import { berlinDatum, plusTage } from "../zeit";
import { berechne, type Position, rabattZuHoch } from "./berechnung";
import { rechnungPdf } from "./pdf";
import { type Empfaenger, type Rechnung, rechnungZumTermin } from "./rechnungen";
import { auftragAusKv } from "../auftrag";
import { TerminFehler, ungeplantAnlegen } from "../termine";
import { positionenAusLeistungen } from "../auftrag-regeln";
import { alsBelegFahrzeug, alsEmpfaenger, kundeAusBeleg, kundeLaden } from "../kunden";
import { fehlerMelden } from "../fehler";

export type Kostenvoranschlag = {
  id: string;
  nummer: string | null;
  status: "entwurf" | "offen" | "angenommen" | "abgelehnt";
  termin_id: string | null;
  kunde_id: string | null;
  empfaenger: Empfaenger;
  fahrzeug: Rechnung["fahrzeug"];
  positionen: Position[];
  datum: string | null;
  gueltig_bis: string | null;
  hinweis: string;
  summe_netto_cent: number;
  summe_mwst_cent: number;
  summe_brutto_cent: number;
  firma: Rechnung["firma"];
  token: string;
  gesendet_am: string | null;
  gesendet_an: string | null;
  beantwortet_am: string | null;
  rechnung_id: string | null;
  erstellt_am: string;
  abgeschlossen_am: string | null;
  /** Online angenommen: Der Kunde hat verlangt, dass vor Ablauf der Widerrufsfrist begonnen wird (§ 356 Abs. 4 BGB). */
  vorab_am?: string | null;
  /** Termin gelöscht, KV war schon verschickt: steht nur noch unter Einstellungen → Archiv */
  archiviert_am?: string | null;
  kunde?: { nummer: number } | null;
};

export const KV_STATUS: Record<Kostenvoranschlag["status"], string> = {
  entwurf: "Entwurf",
  offen: "Offen",
  angenommen: "Angenommen",
  abgelehnt: "Abgelehnt",
};

/** „Abgelaufen“ ist kein gespeicherter Status: Ein offener Kostenvoranschlag läuft mit seinem Datum ab. */
export function kvAbgelaufen(k: Pick<Kostenvoranschlag, "status" | "gueltig_bis">, heute = berlinDatum()): boolean {
  return k.status === "offen" && Boolean(k.gueltig_bis && k.gueltig_bis < heute);
}

export function kvStatusText(k: Pick<Kostenvoranschlag, "status" | "gueltig_bis">): string {
  return kvAbgelaufen(k) ? "Abgelaufen" : KV_STATUS[k.status];
}

/** Farbe der Statusmarke (Marke in components/admin/ui). */
export function kvTon(k: Pick<Kostenvoranschlag, "status" | "gueltig_bis">): "ok" | "warnung" | "hell" {
  if (kvAbgelaufen(k)) return "hell";
  return k.status === "angenommen" ? "ok" : k.status === "offen" ? "warnung" : "hell";
}

export async function kvLaden(id: string): Promise<Kostenvoranschlag | null> {
  return pruefe<Kostenvoranschlag | null>(await db().from("kostenvoranschlaege").select("*, kunde:kunden(nummer)").eq("id", id).maybeSingle());
}

export async function kvPerToken(token: string): Promise<Kostenvoranschlag | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return pruefe<Kostenvoranschlag | null>(await db().from("kostenvoranschlaege").select("*, kunde:kunden(nummer)").eq("token", token).neq("status", "entwurf").is("archiviert_am", null).maybeSingle());
}

type Inhalt = Pick<Kostenvoranschlag, "empfaenger" | "fahrzeug" | "positionen" | "hinweis"> & { kunde_id?: string | null; termin_id?: string | null; gueltig_bis?: string | null };

const summenFelder = (positionen: Position[]) => {
  const s = berechne(positionen);
  return { summe_netto_cent: s.netto, summe_mwst_cent: s.steuer, summe_brutto_cent: s.brutto };
};

export async function kvAnlegen(k: Partial<Inhalt>, vonBenutzer: string): Promise<string> {
  const neu = pruefe(
    await db()
      .from("kostenvoranschlaege")
      .insert({ ...k, ...summenFelder(k.positionen ?? []), erstellt_von: vonBenutzer })
      .select("id")
      .single(),
  );
  await verlauf("kostenvoranschlag", neu.id, "Entwurf angelegt", vonBenutzer);
  return neu.id;
}

export async function kvSpeichern(id: string, k: Inhalt): Promise<void> {
  const { data, error } = await db()
    .from("kostenvoranschlaege")
    .update({ ...k, ...summenFelder(k.positionen) })
    .eq("id", id)
    .eq("status", "entwurf")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new Error("Nur Entwürfe lassen sich ändern. Für eine Änderung bitte als neuen Entwurf kopieren.");
}

/**
 * Vergibt die Nummer (Kreis „KV-“) und friert den Inhalt ein. `kartei: false`: Empfänger ohne Kunden bleibt ohne
 * (Antwort „Nein“ auf „Als Kunde übernehmen?“).
 */
export async function kvAbschliessen(id: string, vonBenutzer: string, kartei = true): Promise<string> {
  const k = await kvLaden(id);
  if (!k) throw new Error("Kostenvoranschlag nicht gefunden.");
  if (!k.empfaenger?.name?.trim()) throw new Error("Bitte einen Empfänger eintragen.");
  // Vor dem Anlegen des Kunden: sonst entstünde er auch, wenn das Abschließen gleich danach scheitert
  if (!k.positionen?.length) throw new Error("Der Kostenvoranschlag hat keine Positionen.");
  if (rabattZuHoch(k.positionen)) throw new Error("Der Rabatt ist höher als die Summe der Positionen. Bitte prüfen.");
  const { firma, kostenvoranschlag } = await einstellungen();
  const heute = berlinDatum();
  // Empfänger ohne Kunden: jetzt in die Kartei (gefunden oder neu), außer die Antwort war „Nein“
  const kundeId = k.kunde_id ?? (kartei ? await kundeAusBeleg(k.empfaenger, k.fahrzeug) : null);
  await db()
    .from("kostenvoranschlaege")
    .update({ kunde_id: kundeId, datum: heute, gueltig_bis: k.gueltig_bis && k.gueltig_bis >= heute ? k.gueltig_bis : plusTage(heute, kostenvoranschlag.gueltigTage) })
    .eq("id", id)
    .eq("status", "entwurf");
  const { data: nummer, error } = await dbRoh().rpc("kostenvoranschlag_abschliessen", { p_id: id, p_firma: firma });
  if (error) {
    if (error.message.includes("KEINE_POSITIONEN")) throw new Error("Der Kostenvoranschlag hat keine Positionen.");
    throw new DbFehler(error);
  }
  await verlauf("kostenvoranschlag", id, `Abgeschlossen als ${nummer}`, vonBenutzer);
  await melden("kostenvoranschlag.abgeschlossen", ereignisDaten((await kvLaden(id))!));
  return nummer as string;
}

const ereignisDaten = (k: Kostenvoranschlag) => ({
  kostenvoranschlag_id: k.id,
  nummer: k.nummer,
  status: k.status,
  brutto_cent: k.summe_brutto_cent,
  netto_cent: k.summe_netto_cent,
  datum: k.datum,
  gueltig_bis: k.gueltig_bis,
  kunde_id: k.kunde_id,
  termin_id: k.termin_id,
  empfaenger: k.empfaenger?.firma || k.empfaenger?.name,
});

/** Das PDF: dasselbe Layout wie die Rechnung, Entwürfe mit „ENTWURF“ statt Nummer. */
export async function kvPdf(k: Kostenvoranschlag): Promise<Buffer> {
  const e = await einstellungen();
  const entwurf = k.status === "entwurf";
  const heute = berlinDatum();
  return rechnungPdf({
    art: "kostenvoranschlag",
    nummer: k.nummer ?? "ENTWURF",
    storno: false,
    rechnungsdatum: entwurf ? heute : (k.datum ?? heute),
    gueltig_bis: entwurf ? (k.gueltig_bis ?? plusTage(heute, e.kostenvoranschlag.gueltigTage)) : k.gueltig_bis,
    leistungsdatum: null,
    faellig_am: null,
    hinweis: k.hinweis,
    positionen: k.positionen,
    empfaenger: k.empfaenger,
    firma: entwurf || !k.firma ? e.firma : k.firma,
    kundennummer: k.kunde?.nummer ?? null,
    fahrzeug: k.fahrzeug ?? {},
    einleitung: `Sehr geehrte Damen und Herren,\n${e.kostenvoranschlag.einleitung}`,
    fusstext: e.kostenvoranschlag.fusstext,
    bezahlt: false,
  });
}

export function kvDateiname(k: Pick<Kostenvoranschlag, "nummer">): string {
  return `Kostenvoranschlag-${(k.nummer ?? "Entwurf").replace(/[^A-Za-z0-9-]/g, "_")}.pdf`;
}

export const kvLink = (k: Pick<Kostenvoranschlag, "token">) => `${ENV.siteUrl}/k/${k.token}`;

export async function kvVersenden(id: string, an: string, vonBenutzer: string): Promise<void> {
  const k = await kvLaden(id);
  if (!k || k.status === "entwurf") throw new Error("Bitte den Kostenvoranschlag zuerst abschließen.");
  const e = await einstellungen();
  const { firma } = e;
  const pdf = await kvPdf(k);
  const m = mailTexte(e, "kostenvoranschlag", {
    name: k.empfaenger.name,
    nummer: k.nummer ?? "",
    betrag: euro(k.summe_brutto_cent),
    fahrzeug: fahrzeugAngabe(k.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(k.fahrzeug),
    gueltig_satz: k.gueltig_bis ? `Er gilt bis zum ${datum(k.gueltig_bis)}.` : "",
    danach: k.termin_id ? "Damit ist der Auftrag für Ihren Termin erteilt." : "Einen Termin wählen Sie gleich danach.",
  });
  const { text, html } = await mail(firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [den Kostenvoranschlag online ansehen und annehmen].", url: kvLink(k) },
      { art: "absatz", text: m.schluss },
    ],
  });
  const ergebnis = await mailer().senden({
    an,
    betreff: m.betreff,
    text,
    html,
    antwortAn: firma.email,
    anhaenge: [{ dateiname: kvDateiname(k), inhalt: pdf, typ: "application/pdf" }],
  });
  if (!ergebnis.ok) throw new Error(`Die Mail wurde nicht versendet: ${ergebnis.fehler}`);
  await db().from("kostenvoranschlaege").update({ gesendet_am: new Date().toISOString(), gesendet_an: an }).eq("id", id);
  await verlauf("kostenvoranschlag", id, `Per E-Mail an ${an} gesendet`, vonBenutzer);
  await melden("kostenvoranschlag.versendet", { ...ereignisDaten(k), an });
}

/**
 * Antwort des Kunden über seinen Link (ohne Login) oder Vermerk aus der Verwaltung („Kunde hat angerufen“).
 * Nur ein offener, nicht abgelaufener Kostenvoranschlag lässt sich beantworten; die Bedingung steht im
 * Update selbst, zwei gleichzeitige Klicks ergeben also nur eine Antwort.
 */
export async function kvBeantworten(id: string, antwort: "angenommen" | "abgelehnt", von: { benutzer?: string; kunde?: boolean; vorab?: boolean }): Promise<void> {
  const k = await kvLaden(id);
  if (!k || k.status !== "offen") throw new Error("Dieser Kostenvoranschlag ist schon beantwortet.");
  if (von.kunde && kvAbgelaufen(k)) throw new Error("Dieser Kostenvoranschlag ist abgelaufen. Bitte rufen Sie uns kurz an.");
  const { data, error } = await db()
    .from("kostenvoranschlaege")
    .update({ status: antwort, beantwortet_am: new Date().toISOString(), ...(von.vorab && { vorab_am: new Date().toISOString() }) })
    .eq("id", id)
    .eq("status", "offen")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new Error("Dieser Kostenvoranschlag ist schon beantwortet.");

  const wer = von.kunde ? "vom Kunden online" : "in der Verwaltung vermerkt";
  await verlauf("kostenvoranschlag", id, `${antwort === "angenommen" ? "Angenommen" : "Abgelehnt"} (${wer})`, von.benutzer ?? null);
  // Angenommen heißt erteilter Werkstattauftrag: am Termin, sonst als Auftrag ohne Termin. Die Annahme selbst
  // steht schon; klappt der Auftrag nicht, landet das im Fehlerprotokoll und der Knopf am KV holt es nach.
  if (antwort === "angenommen") {
    try {
      // k ist vor der Antwort geladen; das Verlangen nach sofortigem Beginn gehört mit an den Auftrag.
      await kvAuftragSicherstellen(von.vorab ? { ...k, vorab_am: new Date().toISOString() } : k, von.kunde ? "website" : "admin", von.benutzer ?? null);
    } catch (error) {
      await fehlerMelden(error, "Werkstattauftrag aus angenommenem Kostenvoranschlag anlegen");
    }
  }
  await melden(`kostenvoranschlag.${antwort}`, { ...ereignisDaten(k), status: antwort, online: Boolean(von.kunde) });
  if (von.kunde) {
    const name = k.empfaenger.firma || k.empfaenger.name;
    await pushSenden(
      { rollen: ["inhaber", "buero"] },
      {
        titel: antwort === "angenommen" ? "Kostenvoranschlag angenommen" : "Kostenvoranschlag abgelehnt",
        text: `${name} · ${k.nummer} · ${euro(k.summe_brutto_cent)}${k.fahrzeug?.kennzeichen ? ` · ${k.fahrzeug.kennzeichen}` : ""}`,
        url: `/app/kostenvoranschlaege/${k.id}`,
        tag: `kv-${k.id}`,
        thema: "kunden",
      },
    );
  }
}

/**
 * Der angenommene Kostenvoranschlag als Werkstattauftrag: am verknüpften Termin, sonst auf einer neuen
 * Terminzeile ohne Zeit (Stand „ungeplant“), die das Büro oder der Kunde später einplant. Wiederholbar: Gibt es
 * den Auftrag schon, bleibt er. Liefert den Termin des Auftrags.
 */
async function kvAuftragSicherstellen(k: Kostenvoranschlag, quelle: "admin" | "website", vonBenutzer: string | null): Promise<string> {
  let terminId = k.termin_id;
  if (!terminId) {
    const neu = await ungeplantAnlegen(k, quelle);
    // Zwei gleichzeitige Klicks: Nur die erste Zeile bleibt, die zweite fällt wieder weg.
    const { data: gesetzt } = await db().from("kostenvoranschlaege").update({ termin_id: neu }).eq("id", k.id).is("termin_id", null).select("id");
    if (gesetzt?.length) {
      terminId = neu;
      await verlauf("kostenvoranschlag", k.id, "Werkstattauftrag ohne Termin angelegt", vonBenutzer);
    } else {
      await dbRoh().rpc("termin_loeschen", { p_id: neu });
      terminId = (await kvLaden(k.id))?.termin_id ?? null;
      if (!terminId) throw new Error("Kostenvoranschlag ohne Termin, obwohl gerade einer gesetzt wurde.");
    }
  }
  await auftragAusKv(terminId, k, vonBenutzer);
  return terminId;
}

/**
 * „Zum Auftrag machen“ in der Verwaltung: Ein offener Kostenvoranschlag gilt damit als angenommen (der Kunde hat
 * zugesagt), ein schon angenommener ohne Auftrag (vor dieser Funktion angenommen, oder der Auftrag scheiterte)
 * bekommt ihn jetzt. Liefert den Termin, an dem der Auftrag hängt.
 */
export async function kvZumAuftrag(id: string, vonBenutzer: string): Promise<string> {
  const k = await kvLaden(id);
  if (!k || k.status === "entwurf") throw new TerminFehler("Bitte den Kostenvoranschlag zuerst abschließen.");
  if (k.status === "abgelehnt") throw new TerminFehler("Ein abgelehnter Kostenvoranschlag wird kein Auftrag. Für eine neue Zusage bitte kopieren.");
  if (k.status === "offen") {
    await kvBeantworten(id, "angenommen", { benutzer: vonBenutzer });
    const danach = await kvLaden(id);
    if (!danach?.termin_id) throw new Error("Der Werkstattauftrag wurde nicht angelegt. Details unter Einstellungen → Fehler.");
    return danach.termin_id;
  }
  return kvAuftragSicherstellen(k, "admin", vonBenutzer);
}

/**
 * Kostenvoranschlag an einen Termin hängen (gleicher Kunde, z. B. die Anfrage, für die er geschrieben wurde,
 * oder ein Termin, den das Büro nach der Annahme eingetragen hat). Ist er angenommen, wird er am Termin zum
 * erteilten Werkstattauftrag. Eine schon aus ihm entstandene Rechnung geht mit, wenn der Termin noch keine hat.
 */
export async function kvMitTerminVerknuepfen(id: string, terminId: string, vonBenutzer: string | null): Promise<void> {
  const k = await kvLaden(id);
  if (!k) throw new Error("Kostenvoranschlag nicht gefunden.");
  const { data: t } = await db().from("termine").select("id, beginn, leistung_name, kunde_id, status").eq("id", terminId).maybeSingle();
  if (!t) throw new Error("Termin nicht gefunden.");
  if (k.termin_id === terminId) return;
  if (k.termin_id) throw new Error("Der Kostenvoranschlag gehört schon zu einem anderen Termin. Bitte dort zuerst lösen.");
  // Ein Auftrag aus einem angenommenen Kostenvoranschlag hängt immer an einer Terminzeile (zur Not ohne Zeit).
  if (t.status === "ungeplant") throw new Error("Dieser Auftrag wartet ohne Termin. Bitte dort einplanen.");
  const { error } = await db().from("kostenvoranschlaege").update({ termin_id: terminId }).eq("id", id).is("termin_id", null);
  if (error) throw new DbFehler(error);
  if (k.rechnung_id && !(await rechnungZumTermin(terminId))) {
    await db().from("rechnungen").update({ termin_id: terminId }).or(`id.eq.${k.rechnung_id},storno_zu.eq.${k.rechnung_id}`).is("termin_id", null);
  }
  const name = k.nummer ?? "Kostenvoranschlag (Entwurf)";
  await verlauf("kostenvoranschlag", id, `Mit Termin vom ${datum(t.beginn)} (${t.leistung_name}) verknüpft`, vonBenutzer);
  await verlauf("termin", terminId, `${name} verknüpft`, vonBenutzer);
  await melden("kostenvoranschlag.termin_verknuepft", { ...ereignisDaten(k), termin_id: terminId, verknuepft: true });
  if (k.status === "angenommen") await auftragAusKv(terminId, k, vonBenutzer);
}

/** Verknüpfung lösen (falscher Termin). Ein daraus erteilter Auftrag bleibt, wie er ist. */
export async function kvTerminLoesen(id: string, vonBenutzer: string): Promise<void> {
  const k = await kvLaden(id);
  if (!k?.termin_id) return;
  // Ohne Zeit ist die Terminzeile nur der Träger des Auftrags aus diesem Kostenvoranschlag: lösen ergäbe einen
  // Auftrag ohne Herkunft und einen angenommenen KV ohne Auftrag.
  const { data: t } = await db().from("termine").select("status").eq("id", k.termin_id).maybeSingle();
  if (t?.status === "ungeplant") throw new Error("Der Auftrag aus diesem Kostenvoranschlag wartet noch ohne Termin. Bitte dort einplanen oder absagen.");
  await db().from("kostenvoranschlaege").update({ termin_id: null }).eq("id", id);
  await verlauf("kostenvoranschlag", id, "Vom Termin gelöst", vonBenutzer);
  await verlauf("termin", k.termin_id, `${k.nummer ?? "Kostenvoranschlag (Entwurf)"} gelöst`, vonBenutzer);
  await melden("kostenvoranschlag.termin_verknuepft", { ...ereignisDaten(k), verknuepft: false });
}

/** Neuer Kostenvoranschlag zu einem Termin: Kunde, Fahrzeug und Leistungen des Termins sind schon drin. */
export async function kvAusTermin(terminId: string, vonBenutzer: string): Promise<string> {
  const { data: t } = await db().from("termine").select("*").eq("id", terminId).maybeSingle();
  if (!t) throw new Error("Termin nicht gefunden.");
  const kunde = t.kunde_id ? await kundeLaden(t.kunde_id) : null;
  const ids: string[] = (t.leistung_ids as string[] | undefined)?.length ? t.leistung_ids : t.leistung_id ? [t.leistung_id] : [];
  const { data: gefunden } = ids.length ? await db().from("leistungen").select("*").in("id", ids) : { data: [] };
  const id = await kvAnlegen(
    {
      termin_id: terminId,
      kunde_id: kunde?.id ?? null,
      empfaenger: kunde ? alsEmpfaenger(kunde) : { name: "" },
      fahrzeug: { ...alsBelegFahrzeug(kunde?.fahrzeuge.find((f) => f.id === t.fahrzeug_id)), km: t.km_stand ?? null },
      positionen: positionenAusLeistungen(ids.map((x) => (gefunden ?? []).find((l) => l.id === x)).filter(Boolean), String(t.leistung_name ?? ""), t.angebot_preise ?? {}),
      hinweis: "",
    },
    vonBenutzer,
  );
  await verlauf("termin", terminId, "Kostenvoranschlag angelegt", vonBenutzer);
  return id;
}

/** Für eine Änderung nach dem Abschließen: ein neuer Entwurf mit demselben Inhalt. */
export async function kvKopieren(id: string, vonBenutzer: string): Promise<string> {
  const k = await kvLaden(id);
  if (!k) throw new Error("Kostenvoranschlag nicht gefunden.");
  const neu = await kvAnlegen(
    { kunde_id: k.kunde_id, termin_id: k.termin_id, empfaenger: k.empfaenger, fahrzeug: k.fahrzeug, positionen: k.positionen, hinweis: k.hinweis },
    vonBenutzer,
  );
  await verlauf("kostenvoranschlag", neu, `Kopie von ${k.nummer ?? "Entwurf"}`, vonBenutzer);
  return neu;
}
