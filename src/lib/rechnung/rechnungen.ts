import "server-only";
import { einstellungen, type Einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { melden, verlauf } from "../ereignisse";
import { datum, euro } from "../format";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { mailer } from "../services/email";
import { db, DbFehler, dbRoh, pruefe } from "../supabase/admin";
import { berlinDatum, plusTage } from "../zeit";
import { laufendeAngebote } from "../angebote/daten";
import { angeboteAnwenden, type GebuchterAngebotsPreis } from "../angebote/preise";
import { berechne, type Position, rabattZuHoch, vorzeichenWechseln } from "./berechnung";
import { arbeitsMinuten, lohnEinsetzen, positionenAusLeistungen } from "../auftrag-regeln";
import { kundeAusBeleg, markeUndModell } from "../kunden";
import { merken, type PaketWunsch } from "./preisgedaechtnis";
import { rechnungPdf } from "./pdf";
import { alsZugferd, eRechnungPruefen, istXRechnung, zugferdXml } from "./zugferd";
import { bereitsBezahlt, durchZahlungErledigt, erinnerbar, fassungsNummer, grundPruefen, offenerBetrag } from "./korrektur";
import { fehlerMelden, weich } from "../fehler";
import { punkteAbgleichen, treueHinweisFuer, treueRabatt } from "../treue/daten";
import { treueRabattZeile } from "../treue/regeln";

export type Empfaenger = {
  name: string;
  firma?: string;
  strasse?: string;
  plz?: string;
  ort?: string;
  email?: string;
  ust_id?: string;
  leitweg_id?: string;
};

export type Rechnung = {
  id: string;
  nummer: string | null;
  status: "entwurf" | "gestellt" | "bezahlt" | "storniert";
  storno_zu: string | null;
  /**
   * Korrektur: das Original, das diese Fassung ersetzt (Nummer des Originals mit Fassung, RE-2026-0001.1).
   * Optional, weil die Spalten vor der Migration „rechnung_korrigieren“ fehlen.
   */
  korrektur_zu?: string | null;
  korrektur_grund?: string;
  /** Auf das Original schon gezahlt, die Korrektur verrechnet es (siehe korrektur.ts). */
  bereits_bezahlt_cent?: number;
  termin_id: string | null;
  kunde_id: string | null;
  empfaenger: Empfaenger;
  /** Bei Belegen vor der Trennung steht in modell der ganze Text („VW Golf“) und marke fehlt. */
  fahrzeug: { kennzeichen?: string; marke?: string; modell?: string; km?: number | null };
  positionen: Position[];
  rechnungsdatum: string | null;
  leistungsdatum: string | null;
  faellig_am: string | null;
  hinweis: string;
  summe_netto_cent: number;
  summe_mwst_cent: number;
  summe_brutto_cent: number;
  firma: Einstellungen["firma"] | null;
  token: string;
  gesendet_am: string | null;
  gesendet_an: string | null;
  bezahlt_am: string | null;
  /** Satz zu Punkten und Stufe, beim Stellen festgehalten (seit der Migration „kundenkonto“) */
  treue_hinweis?: string;
  zahlungsart: "bar" | "ueberweisung" | null;
  erstellt_am: string;
  gestellt_am: string | null;
  kunde?: { nummer: number } | null;
};

export type PreislistenPosition = {
  id: string;
  name: string;
  einheit: string;
  /** Geltender Preis: während eines Angebots der Angebotspreis. */
  preis_brutto_cent: number;
  mwst_satz: number;
  sprachnamen: string[];
  /** Titel des laufenden Angebots, sonst null. Ein Angebotspreis hat Vorrang vor gemerkten Preisen. */
  angebot: string | null;
  listen_brutto_cent: number;
};

/**
 * Auswahl „Aus der Preisliste“ im Rechnungseditor: alles Aktive, Leistungen und Teile, in der Reihenfolge der
 * Preisliste. Laufende Angebote sind schon eingerechnet (Stichtag: heute, der Tag, an dem der Beleg entsteht).
 */
export async function preislisteFuerBelege(): Promise<PreislistenPosition[]> {
  const [{ data }, angebote] = await Promise.all([db().from("leistungen").select("*").order("sortierung"), laufendeAngebote()]);
  const aktiv = (data ?? []).filter((l) => l.aktiv !== false);
  return angeboteAnwenden(aktiv, angebote, berlinDatum()).map((l) => ({
    id: l.id,
    name: l.name,
    einheit: l.einheit ?? "Pauschal",
    preis_brutto_cent: l.preis_cent ?? 0,
    mwst_satz: Number(l.mwst_satz ?? 19),
    // Vor der Migration „sprachnamen“ fehlt die Spalte
    sprachnamen: Array.isArray(l.sprachnamen) ? l.sprachnamen : [],
    angebot: l.angebot && l.preis_cent !== null ? l.angebot.titel : null,
    listen_brutto_cent: l.angebot?.listen_cent ?? l.preis_cent ?? 0,
  }));
}

export async function rechnungLaden(id: string): Promise<Rechnung | null> {
  return pruefe<Rechnung | null>(await db().from("rechnungen").select("*, kunde:kunden(nummer)").eq("id", id).maybeSingle());
}

export async function rechnungPerToken(token: string): Promise<Rechnung | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return pruefe<Rechnung | null>(await db().from("rechnungen").select("*, kunde:kunden(nummer)").eq("token", token).neq("status", "entwurf").maybeSingle());
}

/**
 * Die Rechnung eines Termins (Entwurf, offen oder bezahlt). Stornorechnungen zählen nicht: Sie tragen dieselbe
 * termin_id und stehen auf „gestellt“, sonst führte „Rechnung erstellen“ nach einem Storno immer wieder zur
 * Stornorechnung statt zu einem neuen Entwurf.
 */
export async function rechnungZumTermin(terminId: string): Promise<string | null> {
  const { data } = await db()
    .from("rechnungen")
    .select("id")
    .eq("termin_id", terminId)
    .in("status", ["entwurf", "gestellt", "bezahlt"])
    .is("storno_zu", null)
    .order("erstellt_am")
    .order("id")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/**
 * Zwei gleichzeitige Wege zur Rechnung (Doppelklick, „fertig“ in der Werkstatt und „Rechnung erstellen“ im Büro)
 * ergeben nur einen Entwurf: Gibt es am Termin schon einen älteren, fällt der gerade angelegte wieder weg.
 */
export async function einzigerEntwurf(terminId: string, eigene: string): Promise<string> {
  const erste = await rechnungZumTermin(terminId);
  if (!erste || erste === eigene) return eigene;
  await db().from("rechnungen").delete().eq("id", eigene).eq("status", "entwurf");
  await db().from("verlauf").delete().eq("bezug_typ", "rechnung").eq("bezug_id", eigene);
  return erste;
}

/**
 * Rechnungsentwurf zu einem Termin. Es gibt immer nur eine Rechnung je Termin, egal auf welchem Weg man kommt:
 * 1. Hat der Termin schon eine, ist es diese.
 * 2. Ist aus einem Kostenvoranschlag des Termins schon eine Rechnung entstanden, wird sie die des Termins.
 * 3. Sonst ein neuer Entwurf mit Kunde und Fahrzeug, die Positionen aus dem Werkstattauftrag, sonst aus dem
 *    angenommenen Kostenvoranschlag, sonst jede Leistung des Termins mit ihrem Festpreis.
 */
export async function entwurfAusTermin(terminId: string, vonBenutzer: string): Promise<string> {
  const vorhanden = await rechnungZumTermin(terminId);
  if (vorhanden) return vorhanden;

  const { data: kvs } = await db()
    .from("kostenvoranschlaege")
    .select("id, nummer, status, positionen, hinweis, rechnung_id")
    .eq("termin_id", terminId)
    .in("status", ["offen", "angenommen"])
    .order("erstellt_am", { ascending: false });
  const angebote = (kvs ?? []) as { id: string; nummer: string; status: string; positionen: Position[]; hinweis: string; rechnung_id: string | null }[];
  for (const k of angebote.filter((x) => x.rechnung_id)) {
    const { data: r } = await db().from("rechnungen").select("id, termin_id, status, storno_zu").eq("id", k.rechnung_id!).maybeSingle();
    if (!r || r.termin_id || r.storno_zu || r.status === "storniert") continue;
    await db().from("rechnungen").update({ termin_id: terminId }).or(`id.eq.${r.id},storno_zu.eq.${r.id}`).is("termin_id", null);
    await verlauf("rechnung", r.id, `Mit dem Termin verknüpft (über Kostenvoranschlag ${k.nummer})`, vonBenutzer);
    return einzigerEntwurf(terminId, r.id);
  }

  // „*“ statt einzelner Spalten: leistung_ids gibt es erst nach der Migration „mehrere_leistungen“.
  const { data: t } = await db()
    .from("termine")
    .select("*, kunde:kunden(*), fahrzeug:fahrzeuge(kennzeichen, marke_modell, marke, modell, km_stand)")
    .eq("id", terminId)
    .single();
  if (!t) throw new Error("Termin nicht gefunden.");
  const kunde = t.kunde as unknown as Record<string, string> | null;
  const fahrzeug = t.fahrzeug as unknown as { kennzeichen: string; marke_modell: string; marke: string; modell: string; km_stand: number | null } | null;
  const angenommen = angebote.find((k) => k.status === "angenommen" && !k.rechnung_id);
  const auftrag = (t.auftrag_positionen as Position[] | undefined) ?? [];

  let positionen: Position[];
  let hinweis = "";
  let herkunft = "";
  if (t.auftrag_nummer && auftrag.length) {
    positionen = auftrag;
    herkunft = `Aus Werkstattauftrag ${t.auftrag_nummer} übernommen`;
  } else if (angenommen?.positionen.length) {
    positionen = angenommen.positionen;
    hinweis = angenommen.hinweis ?? "";
    herkunft = `Aus Kostenvoranschlag ${angenommen.nummer} übernommen`;
  } else {
    const ids: string[] = (t.leistung_ids as string[] | undefined)?.length ? t.leistung_ids : t.leistung_id ? [t.leistung_id] : [];
    // Reihenfolge wie im Termin. Bei „ab“-Preisen steht der Startwert drin und wird in der Rechnung angepasst.
    const { data: gefunden } = ids.length ? await db().from("leistungen").select("*").in("id", ids) : { data: [] };
    // Wurde die Leistung während eines Angebots angefragt, gilt der damals festgehaltene Angebotspreis.
    positionen = positionenAusLeistungen(
      ids.map((id) => (gefunden ?? []).find((l) => l.id === id)).filter(Boolean),
      String(t.leistung_name ?? ""),
      (t.angebot_preise ?? {}) as Record<string, GebuchterAngebotsPreis>,
    );
  }

  // In der Team-App erfasste Arbeitszeit: füllt leere Lohnpositionen, sonst nur als Vermerk im Verlauf.
  // weich: auftrag_zeiten gibt es erst seit der Migration „team_werkstatt“.
  const minuten = await weich(
    async () => arbeitsMinuten(pruefe<{ beginn: string; ende: string | null }[]>(await db().from("auftrag_zeiten").select("beginn, ende").eq("termin_id", terminId))),
    0,
    "Arbeitszeit für den Rechnungsentwurf lesen",
  );
  const ausKv = Boolean(angenommen && positionen === angenommen.positionen);
  const lohn = lohnEinsetzen(positionen, minuten);
  positionen = lohn.positionen;
  // Treuestufe: Rabatt auf den Arbeitslohn als eigene Zeile (nur mit Kundenkonto, nicht zusätzlich zu Angeboten)
  const treue = await treueRabatt(kunde?.id);
  let treueText = "";
  if (treue && !positionen.some((p) => p.rabatt && p.text.startsWith("Treuerabatt"))) {
    const artikel = [...new Set(positionen.map((p) => p.artikel_id).filter((x): x is string => Boolean(x)))];
    const { data: arbeiten } = artikel.length ? await db().from("leistungen").select("id, art").in("id", artikel) : { data: [] };
    const zeile = treueRabattZeile(positionen, treue.prozent, treue.stufe, new Set((arbeiten ?? []).filter((l) => (l.art ?? "leistung") === "leistung").map((l) => l.id as string)));
    if (zeile) {
      positionen = [...positionen, zeile as Position];
      treueText = `Treuerabatt ${treue.stufe} (${treue.prozent} % auf Arbeitslohn) eingesetzt`;
    }
  }
  // Online gezahlte Anzahlung: steht als „bereits bezahlt“ auf der Rechnung
  const anzahlung = await weich(
    async () => (await dbRoh().from("zahlungen").select("id, betrag_cent, bezahlt_am").eq("termin_id", terminId).eq("status", "bezahlt").maybeSingle()).data,
    null,
    "Anzahlung zum Termin lesen",
  );

  const id = await entwurfAnlegen(
    {
      termin_id: t.id,
      kunde_id: kunde?.id ?? null,
      empfaenger: kunde
        ? { name: kunde.name, firma: kunde.firma, strasse: kunde.strasse, plz: kunde.plz, ort: kunde.ort, email: kunde.email, ust_id: kunde.ust_id, leitweg_id: kunde.leitweg_id }
        : { name: "" },
      fahrzeug: { kennzeichen: fahrzeug?.kennzeichen, ...(fahrzeug ? markeUndModell(fahrzeug) : {}), km: t.km_stand ?? fahrzeug?.km_stand ?? null },
      positionen,
      hinweis,
      // Auftrag ohne Termin: Leistungsdatum ist der Tag der Rechnung (im Entwurf änderbar), nicht der 1.1.1970.
      leistungsdatum: t.beginn ? berlinDatum(new Date(t.beginn)) : berlinDatum(),
    },
    vonBenutzer,
  );
  if (herkunft) await verlauf("rechnung", id, herkunft, vonBenutzer);
  if (treueText) await verlauf("rechnung", id, treueText, vonBenutzer);
  if (anzahlung?.betrag_cent) {
    await db().from("rechnungen").update({ bereits_bezahlt_cent: anzahlung.betrag_cent }).eq("id", id).eq("status", "entwurf");
    await db().from("zahlungen").update({ status: "verrechnet", rechnung_id: id }).eq("id", anzahlung.id).eq("status", "bezahlt");
    await verlauf("rechnung", id, `Online-Zahlung vom ${datum(String(anzahlung.bezahlt_am).slice(0, 10))} verrechnet: ${euro(anzahlung.betrag_cent)}`, vonBenutzer);
  }
  if (minuten) {
    const h = `${Math.floor(minuten / 60)}:${String(minuten % 60).padStart(2, "0")} h`;
    await verlauf("rechnung", id, lohn.eingesetzt ? `Erfasste Arbeitszeit ${h} als Lohnstunden eingesetzt` : `In der Werkstatt erfasste Arbeitszeit: ${h}`, vonBenutzer);
  }
  if (angenommen && ausKv) {
    await db().from("kostenvoranschlaege").update({ rechnung_id: id }).eq("id", angenommen.id).is("rechnung_id", null);
  }
  return einzigerEntwurf(terminId, id);
}

export async function entwurfAnlegen(
  r: Partial<Pick<Rechnung, "termin_id" | "kunde_id" | "empfaenger" | "fahrzeug" | "positionen" | "leistungsdatum" | "hinweis" | "korrektur_zu" | "korrektur_grund">>,
  vonBenutzer: string,
): Promise<string> {
  const summen = berechne(r.positionen ?? []);
  const neu = pruefe(
    await db()
      .from("rechnungen")
      .insert({
        ...r,
        summe_netto_cent: summen.netto,
        summe_mwst_cent: summen.steuer,
        summe_brutto_cent: summen.brutto,
        erstellt_von: vonBenutzer,
      })
      .select("id")
      .single(),
  );
  await verlauf("rechnung", neu.id, "Entwurf angelegt", vonBenutzer);
  return neu.id;
}

export async function entwurfSpeichern(
  id: string,
  r: Pick<Rechnung, "empfaenger" | "fahrzeug" | "positionen" | "leistungsdatum" | "hinweis"> & { kunde_id?: string | null },
): Promise<void> {
  const summen = berechne(r.positionen);
  const { data, error } = await db()
    .from("rechnungen")
    .update({ ...r, summe_netto_cent: summen.netto, summe_mwst_cent: summen.steuer, summe_brutto_cent: summen.brutto })
    .eq("id", id)
    .eq("status", "entwurf")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new Error("Nur Entwürfe lassen sich ändern. Eine gestellte Rechnung bitte über „Rechnung korrigieren“ berichtigen.");
}

/**
 * Vergibt die Nummer und friert die Rechnung ein. Danach ist sie unveränderlich. Anschließend merken sich die
 * Positionen ihren Preis für Marke + Modell des Fahrzeugs, dazu die benannten Pakete.
 *
 * Eine Korrektur (korrektur_zu) storniert vorher ihr Original und bekommt dessen Nummer mit Fassung
 * (`rechnung_korrektur_stellen`). Was auf das Original schon gezahlt ist, wird verrechnet; deckt es den neuen
 * Betrag, ist die Korrektur gleich bezahlt.
 */
/** `kartei: false`: Empfänger ohne Kunden bleibt ohne (Antwort „Nein“ auf „Als Kunde übernehmen?“), die Anschrift steht im Beleg. */
export async function stellen(id: string, vonBenutzer: string, pakete: PaketWunsch[] = [], kartei = true): Promise<string> {
  const r = await rechnungLaden(id);
  if (!r) throw new Error("Rechnung nicht gefunden.");
  if (r.status !== "entwurf") throw new Error("Die Rechnung ist schon gestellt.");
  if (!r.empfaenger?.name?.trim()) throw new Error("Bitte einen Rechnungsempfänger eintragen.");
  // Vor dem Anlegen des Kunden: sonst entstünde er auch, wenn das Stellen gleich danach scheitert
  if (!r.positionen?.length) throw new Error("Die Rechnung hat keine Positionen.");
  const { firma, rechnung } = await einstellungen();
  // Pflichtangaben der E-Rechnung jetzt prüfen: Nach dem Stellen ist die Rechnung unveränderlich.
  const fehlt = eRechnungPruefen({ empfaenger: r.empfaenger, firma, positionen: r.positionen });
  if (fehlt.length) {
    const art = istXRechnung(r) ? "XRechnung (Behörde, Leitweg-ID)" : "E-Rechnung";
    throw new Error(`Für eine gültige ${art} fehlt noch: ${fehlt.join("; ")}.`);
  }
  if (!r.storno_zu && rabattZuHoch(r.positionen)) throw new Error("Der Rabatt ist höher als die Summe der Positionen. Bitte prüfen.");
  // Alles, woran eine Korrektur scheitern kann, vor dem Storno prüfen: Das Storno lässt sich nicht zurücknehmen.
  const original = r.korrektur_zu ? await rechnungLaden(r.korrektur_zu) : null;
  const grund = original ? grundPruefen(r.korrektur_grund ?? "") : "";
  if (r.korrektur_zu && (!original?.nummer || !["gestellt", "bezahlt", "storniert"].includes(original.status))) {
    throw new Error("Die Rechnung, die korrigiert werden soll, gibt es nicht mehr oder sie ist nicht gestellt.");
  }
  const heute = berlinDatum();
  // Korrektur eines schon stornierten Originals: Wurde der Betrag schon erstattet, ist nichts mehr bezahlt, was
  // die neue Fassung übernehmen könnte. Sonst übernimmt sie die Zahlung, und das alte Storno ist damit erledigt.
  const zahlung = original ? await uebernommeneZahlung(original) : null;
  const altesStorno = zahlung?.storno ?? null;
  // Empfänger ohne Kunden: jetzt in die Kartei (gefunden oder neu), außer die Antwort war „Nein“. Stornos
  // übernehmen den Kunden des Originals.
  const kundeId = r.kunde_id ?? (r.storno_zu || !kartei ? null : await kundeAusBeleg(r.empfaenger, r.fahrzeug));
  await db()
    .from("rechnungen")
    .update({
      rechnungsdatum: heute,
      faellig_am: plusTage(heute, rechnung.zahlungszielTage),
      leistungsdatum: r.leistungsdatum ?? heute,
      kunde_id: kundeId,
      ...(original ? { bereits_bezahlt_cent: zahlung!.cent } : {}),
    })
    .eq("id", id)
    .eq("status", "entwurf");
  // Satz zu Punkten und Stufe, solange die Rechnung noch Entwurf ist: Danach ist sie unveränderlich.
  if (!r.storno_zu && kundeId) {
    await weich(
      async () => {
        const satz = await treueHinweisFuer(kundeId, r.summe_brutto_cent);
        if (satz) await dbRoh().from("rechnungen").update({ treue_hinweis: satz }).eq("id", id).eq("status", "entwurf");
      },
      undefined,
      "Treuehinweis auf der Rechnung",
    );
  }

  let nummer: string;
  if (original) {
    // Erst gilt das Original nicht mehr, dann die neue Fassung. Scheitert das Stellen danach, bleibt der
    // Entwurf stehen, und der nächste Versuch überspringt das schon erledigte Storno.
    if (original.status !== "storniert") await stornieren(original.id, vonBenutzer, grund);
    else if (altesStorno?.status === "gestellt") {
      await db().from("rechnungen").update({ status: "bezahlt", bezahlt_am: heute, faellig_am: null }).eq("id", altesStorno.id).eq("status", "gestellt");
      await verlauf("rechnung", altesStorno.id, `Erledigt: Die Zahlung auf ${original.nummer} geht auf die berichtigte Rechnung über.`, vonBenutzer);
    }
    const { data, error } = await dbRoh().rpc("rechnung_korrektur_stellen", { p_id: id, p_firma: firma });
    if (error) {
      if (error.message.includes("KEINE_POSITIONEN")) throw new Error("Die Rechnung hat keine Positionen.");
      if (error.message.includes("KEIN_GRUND")) throw new Error("Bitte den Grund der Korrektur angeben.");
      if (error.message.includes("FALSCHER_STATUS")) throw new Error("Die Rechnung ist schon gestellt.");
      throw new DbFehler(error, { funktion: "rechnung_korrektur_stellen" });
    }
    nummer = data as string;
  } else {
    const { data, error } = await dbRoh().rpc("rechnung_stellen", { p_id: id, p_firma: firma });
    if (error) {
      if (error.message.includes("KEINE_POSITIONEN")) throw new Error("Die Rechnung hat keine Positionen.");
      if (error.message.includes("FALSCHER_STATUS")) throw new Error("Die Rechnung ist schon gestellt.");
      throw new DbFehler(error);
    }
    nummer = data as string;
  }

  await verlauf("rechnung", id, original ? `Gestellt als ${nummer}, berichtigt ${original.nummer}. Grund: ${grund}` : `Gestellt als ${nummer}`, vonBenutzer);
  let neu = (await rechnungLaden(id))!;
  if (original) {
    await verlauf("rechnung", original.id, `Ersetzt durch die berichtigte Rechnung ${nummer}. Grund: ${grund}`, vonBenutzer);
    const offen = offenerBetrag(neu);
    if (durchZahlungErledigt(neu)) {
      await db()
        .from("rechnungen")
        .update({ status: "bezahlt", bezahlt_am: original.bezahlt_am ?? heute, zahlungsart: original.zahlungsart ?? "ueberweisung" })
        .eq("id", id)
        .eq("status", "gestellt");
      await verlauf("rechnung", id, `Bezahlt durch die Zahlung auf ${original.nummer}${offen < 0 ? `, zu erstatten: ${euro(-offen)}` : ""}`, vonBenutzer);
      neu = (await rechnungLaden(id))!;
    } else if (neu.bereits_bezahlt_cent) {
      await verlauf("rechnung", id, `Auf ${original.nummer} schon bezahlt: ${euro(neu.bereits_bezahlt_cent)}, noch offen: ${euro(offen)}`, vonBenutzer);
    }
  } else if (durchZahlungErledigt(neu)) {
    // Online vorab voll bezahlt (Anzahlung oder Festpreis): Die Auszahlung des Zahlungsanbieters kommt aufs Bankkonto
    await db().from("rechnungen").update({ status: "bezahlt", bezahlt_am: heute, zahlungsart: "ueberweisung" }).eq("id", id).eq("status", "gestellt");
    await verlauf("rechnung", id, "Bezahlt durch die Online-Zahlung vor dem Termin", vonBenutzer);
    neu = (await rechnungLaden(id))!;
  }
  await melden("rechnung.gestellt", ereignisDaten(neu));
  if (original) {
    await melden("rechnung.korrigiert", {
      ...ereignisDaten(neu),
      original_id: original.id,
      original_nummer: original.nummer,
      grund,
      bereits_bezahlt_cent: neu.bereits_bezahlt_cent ?? 0,
    });
  }
  try {
    await merken(neu, pakete);
  } catch (e) {
    await fehlerMelden(e, "Preise der gestellten Rechnung merken");
  }
  if (neu.status === "bezahlt") await punkteAbgleichen(id);
  return nummer;
}

/**
 * Beginnt die Korrektur einer gestellten Rechnung: ein Entwurf mit allen Angaben des Originals, der sich wie
 * jeder Entwurf bearbeiten lässt. Das Original bleibt bis zum Stellen der Korrektur gültig. Gibt es schon einen
 * Korrekturentwurf, ist es dieser (mit dem neuen Grund).
 */
export async function korrekturAnlegen(id: string, grundEingabe: string, vonBenutzer: string): Promise<string> {
  const grund = grundPruefen(grundEingabe);
  const r = await rechnungLaden(id);
  if (!r || !["gestellt", "bezahlt"].includes(r.status) || r.storno_zu) {
    throw new Error("Korrigieren lassen sich nur offene oder bezahlte Rechnungen, keine Stornorechnungen und keine schon stornierten.");
  }
  if (!("korrektur_zu" in r)) {
    throw new Error("Für Korrekturen fehlt die Migration 20261126100000_rechnung_korrigieren.sql. Bitte im SQL-Editor von Supabase ausführen.");
  }
  const vorhanden = async () => (await db().from("rechnungen").select("id, status, korrektur_grund").eq("korrektur_zu", id).maybeSingle()).data;
  const da = await vorhanden();
  if (da) {
    if (da.status !== "entwurf") throw new Error("Diese Rechnung ist schon korrigiert.");
    if (da.korrektur_grund !== grund) {
      await db().from("rechnungen").update({ korrektur_grund: grund }).eq("id", da.id).eq("status", "entwurf");
      await verlauf("rechnung", da.id, `Grund der Korrektur geändert: ${grund}`, vonBenutzer);
    }
    return da.id;
  }
  let neuId: string;
  try {
    neuId = await entwurfAnlegen(
      {
        kunde_id: r.kunde_id,
        termin_id: r.termin_id,
        empfaenger: r.empfaenger,
        fahrzeug: r.fahrzeug,
        positionen: r.positionen,
        leistungsdatum: r.leistungsdatum,
        hinweis: r.hinweis,
        korrektur_zu: id,
        korrektur_grund: grund,
      },
      vonBenutzer,
    );
  } catch (e) {
    // Doppelklick: Der eindeutige Index lässt nur einen Korrekturentwurf je Original zu.
    const doppelt = e instanceof DbFehler && e.code === "23505" ? await vorhanden() : null;
    if (doppelt) return doppelt.id;
    throw e;
  }
  await verlauf("rechnung", neuId, `Korrektur zu ${r.nummer}. Grund: ${grund}`, vonBenutzer);
  await verlauf("rechnung", id, `Korrektur begonnen. Grund: ${grund}`, vonBenutzer);
  return neuId;
}

export type KorrekturStand = { id: string; original: string; datum: string | null; fassung: string; gesendet: boolean; grund: string; bereits: number };

/**
 * Was die neue Fassung vom Original als schon bezahlt übernimmt. Wurde das Original vorher schon storniert und
 * der Betrag erstattet (Storno „bezahlt“ mit Zahlungsart), ist nichts mehr übrig. `storno` gibt das Storno des
 * Originals mit, damit stellen() es danach als erledigt führen kann.
 */
async function uebernommeneZahlung(o: Rechnung): Promise<{ cent: number; storno: { id: string; status: string; zahlungsart: string | null } | null }> {
  const storno =
    o.status === "storniert"
      ? ((await db().from("rechnungen").select("id, status, zahlungsart").eq("storno_zu", o.id).neq("status", "entwurf").maybeSingle()).data as { id: string; status: string; zahlungsart: string | null } | null)
      : null;
  const erstattet = storno?.status === "bezahlt" && Boolean(storno.zahlungsart);
  return { cent: erstattet ? 0 : bereitsBezahlt(o), storno };
}

/** Für den Korrekturentwurf: welches Original, welche Nummer die Fassung voraussichtlich bekommt, was verrechnet wird. */
export async function korrekturStand(r: Rechnung): Promise<KorrekturStand | null> {
  if (!r.korrektur_zu) return null;
  const o = await rechnungLaden(r.korrektur_zu);
  if (!o?.nummer) return null;
  const wurzel = o.korrektur_zu ? o.nummer.replace(/\.[0-9]+$/, "") : o.nummer;
  const { data } = await db().from("rechnungen").select("nummer").like("nummer", `${wurzel}.%`);
  return {
    id: o.id,
    original: o.nummer,
    datum: o.rechnungsdatum,
    fassung: fassungsNummer(o.nummer, Boolean(o.korrektur_zu), (data ?? []).map((x) => String(x.nummer))),
    gesendet: Boolean(o.gesendet_am),
    grund: r.korrektur_grund ?? "",
    bereits: (await uebernommeneZahlung(o)).cent,
  };
}

export type Bezug = { id: string; nummer: string | null; rechnungsdatum: string | null; status: Rechnung["status"] };

/**
 * Die Belege, auf die eine Rechnung verweist oder die auf sie verweisen. Für Ansicht, PDF und Mail.
 * - original: bei einer Korrektur die ersetzte, bei einer Stornorechnung die stornierte Rechnung
 * - stornoDesOriginals: bei einer Korrektur die Stornorechnung ihres Originals
 * - storno: die Stornorechnung dieser Rechnung
 * - korrektur: die Korrektur dieser Rechnung (Entwurf oder gestellt)
 */
export async function bezuegeLaden(r: Rechnung): Promise<{ original: Bezug | null; stornoDesOriginals: Bezug | null; storno: Bezug | null; korrektur: Bezug | null }> {
  const felder = "id, nummer, rechnungsdatum, status";
  const eins = async (spalte: "id" | "storno_zu" | "korrektur_zu", wert: string) =>
    ((await db().from("rechnungen").select(felder).eq(spalte, wert).order("erstellt_am", { ascending: false }).limit(1).maybeSingle()).data as Bezug | null) ?? null;
  // Vor der Migration gibt es korrektur_zu nicht; dann auch nicht danach filtern.
  const mitKorrektur = "korrektur_zu" in r;
  const bezugId = r.korrektur_zu ?? r.storno_zu;
  const [original, stornoDesOriginals, storno, korrektur] = await Promise.all([
    bezugId ? eins("id", bezugId) : null,
    r.korrektur_zu ? eins("storno_zu", r.korrektur_zu) : null,
    r.storno_zu || r.status === "entwurf" ? null : eins("storno_zu", r.id),
    mitKorrektur && !r.storno_zu && r.status !== "entwurf" ? eins("korrektur_zu", r.id) : null,
  ]);
  return { original, stornoDesOriginals, storno, korrektur };
}

const ereignisDaten = (r: Rechnung) => ({
  rechnung_id: r.id,
  nummer: r.nummer,
  status: r.status,
  brutto_cent: r.summe_brutto_cent,
  netto_cent: r.summe_netto_cent,
  rechnungsdatum: r.rechnungsdatum,
  kunde_id: r.kunde_id,
  termin_id: r.termin_id,
  empfaenger: r.empfaenger?.firma || r.empfaenger?.name,
  korrektur_zu: r.korrektur_zu ?? null,
});

/** Die gespeicherten Daten einer gestellten Rechnung, so wie PDF und E-Rechnung sie brauchen. */
async function gestellteDaten(r: Rechnung) {
  if (!r.nummer || !r.firma || !r.rechnungsdatum) throw new Error("Nur gestellte Rechnungen haben ein PDF. Für Entwürfe gibt es die Vorschau.");
  const b = await bezuegeLaden(r);
  return {
    nummer: r.nummer,
    storno: Boolean(r.storno_zu),
    storno_zu_nummer: r.storno_zu ? (b.original?.nummer ?? null) : null,
    korrektur_zu: r.korrektur_zu && b.original?.nummer ? { nummer: b.original.nummer, datum: b.original.rechnungsdatum } : null,
    korrektur_grund: r.korrektur_grund ?? "",
    storno_des_originals: b.stornoDesOriginals?.nummer ?? null,
    bereits_bezahlt_cent: r.bereits_bezahlt_cent ?? 0,
    // Storniertes Original: Vermerk statt Zahlungsaufforderung, wie „bezahlt“ aus dem Status, nicht aus dem Beleg
    storniert: r.status === "storniert" ? { durch: b.storno?.nummer ?? null, ersetzt: b.korrektur?.nummer ?? null } : null,
    rechnungsdatum: r.rechnungsdatum,
    leistungsdatum: r.leistungsdatum,
    faellig_am: r.faellig_am,
    hinweis: r.hinweis,
    positionen: r.positionen,
    empfaenger: r.empfaenger,
    firma: r.firma,
  };
}

/** Die E-Rechnung als reine XML-Datei (für Behördenportale, die keine PDFs annehmen). */
export async function xmlErzeugen(r: Rechnung): Promise<string> {
  return zugferdXml(await gestellteDaten(r));
}

/** Das PDF zu einer gestellten Rechnung, mit eingebetteter E-Rechnung (ZUGFeRD, bei Behörden XRechnung). */
export async function pdfErzeugen(r: Rechnung): Promise<Buffer> {
  const { rechnung } = await einstellungen();
  const daten = await gestellteDaten(r);
  const pdf = await rechnungPdf({
    ...daten,
    kundennummer: r.kunde?.nummer ?? null,
    fahrzeug: r.fahrzeug ?? {},
    einleitung: `Sehr geehrte Damen und Herren,\n${rechnung.einleitung}`,
    fusstext: rechnung.fusstext,
    bezahlt: r.status === "bezahlt",
    treue_hinweis: r.storno_zu ? "" : (r.treue_hinweis ?? ""),
  });
  return Buffer.from(await alsZugferd(new Uint8Array(pdf), zugferdXml(daten), daten.nummer));
}

/** Vorschau eines Entwurfs (ohne Nummer, ohne E-Rechnung). */
export async function vorschauPdf(r: Rechnung): Promise<Buffer> {
  const { firma, rechnung } = await einstellungen();
  // Korrekturentwurf: Vermerk und Verrechnung schon in der Vorschau, so wie sie nach dem Stellen aussehen
  const original = r.korrektur_zu ? await rechnungLaden(r.korrektur_zu) : null;
  return rechnungPdf({
    nummer: "ENTWURF",
    storno: false,
    korrektur_zu: original?.nummer ? { nummer: original.nummer, datum: original.rechnungsdatum } : null,
    korrektur_grund: r.korrektur_grund ?? "",
    bereits_bezahlt_cent: original ? (await uebernommeneZahlung(original)).cent : 0,
    rechnungsdatum: berlinDatum(),
    leistungsdatum: r.leistungsdatum,
    faellig_am: plusTage(berlinDatum(), rechnung.zahlungszielTage),
    hinweis: r.hinweis,
    positionen: r.positionen,
    empfaenger: r.empfaenger,
    firma,
    kundennummer: r.kunde?.nummer ?? null,
    fahrzeug: r.fahrzeug ?? {},
    einleitung: `Sehr geehrte Damen und Herren,\n${rechnung.einleitung}`,
    fusstext: rechnung.fusstext,
    bezahlt: false,
  });
}

export function dateiname(r: Pick<Rechnung, "nummer" | "storno_zu">, endung: "pdf" | "xml" = "pdf"): string {
  // Punkt erlaubt: Die Fassung einer Korrektur (RE-2026-0001.1) soll im Dateinamen erkennbar bleiben.
  return `${r.storno_zu ? "Stornorechnung" : "Rechnung"}-${(r.nummer ?? "Entwurf").replace(/[^A-Za-z0-9.-]/g, "_")}.${endung}`;
}

/**
 * Sendet eine gestellte Rechnung per Mail. Eine Korrektur geht mit der Stornorechnung ihres Originals im
 * Anhang: Wer das Original bekommen hat, braucht beide, um es auszubuchen.
 */
/** Seite, auf der der Kunde die Rechnung ansieht und herunterlädt. */
export const rechnungLink = (r: Pick<Rechnung, "token">) => `${ENV.siteUrl}/r/${r.token}`;

export async function versenden(id: string, an: string, vonBenutzer: string): Promise<void> {
  const r = await rechnungLaden(id);
  if (!r || r.status === "entwurf") throw new Error("Bitte die Rechnung zuerst stellen.");
  const e = await einstellungen();
  const { firma } = e;
  const pdf = await pdfErzeugen(r);
  const xrechnung = istXRechnung(r);
  const link = rechnungLink(r);
  const storno = Boolean(r.storno_zu);
  const b = await bezuegeLaden(r);
  const korrektur = r.korrektur_zu && b.original?.nummer ? b.original : null;
  const stornoDazu = korrektur && b.stornoDesOriginals ? await rechnungLaden(b.stornoDesOriginals.id) : null;
  const bereits = r.bereits_bezahlt_cent ?? 0;
  const offen = offenerBetrag(r);
  // Nur zur Zahlung auffordern, solange etwas offen ist: nicht bei Storno, bezahlt, storniert oder verrechnet.
  const zahlen = !storno && r.status === "gestellt" && offen > 0;
  // Was zu zahlen ist, als Satz im Fließtext: Frist und Bankverbindung, schon Bezahltes, Erstattung.
  const bis = zahlen && r.faellig_am ? ` bis zum ${datum(r.faellig_am)}` : "";
  const zahlung = zahlen
    ? `${bereits ? `Davon haben Sie bereits ${euro(bereits)} bezahlt. Bitte überweisen Sie den offenen Betrag von ${euro(offen)}` : "Bitte überweisen Sie den Betrag"}${bis}${
        firma.iban ? ` auf unser Konto ${firma.iban} mit dem Verwendungszweck ${r.nummer}. Auf der Rechnung finden Sie auch einen QR-Code für Ihre Banking-App.` : "."
      }`
    : !storno && offen < 0
      ? `Sie haben bereits ${euro(bereits)} bezahlt, den Unterschied von ${euro(-offen)} erstatten wir Ihnen.`
      : !storno && (r.status === "bezahlt" || bereits > 0)
        ? "Der Betrag ist bereits bezahlt, vielen Dank."
        : "";
  // Texte aus Einstellungen → Mailtexte; Link und der Hinweis zur E-Rechnung kommen immer dazu.
  const m = mailTexte(e, storno ? "rechnung_storno" : korrektur ? "rechnung_korrektur" : "rechnung", {
    name: r.empfaenger.name,
    nummer: r.nummer ?? "",
    betrag: euro(r.summe_brutto_cent),
    fahrzeug: fahrzeugAngabe(r.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(r.fahrzeug),
    zahlung,
    ersetzt: korrektur
      ? `Sie ersetzt unsere Rechnung ${korrektur.nummer}${korrektur.rechnungsdatum ? ` vom ${datum(korrektur.rechnungsdatum)}` : ""}${
          stornoDazu ? `, die wir mit der ebenfalls angehängten Stornorechnung ${stornoDazu.nummer} storniert haben` : ""
        }.${r.korrektur_grund ? ` Grund: ${r.korrektur_grund}.` : ""}`
      : "",
    storniert: storno && b.original?.nummer ? `Sie hebt unsere Rechnung ${b.original.nummer}${b.original.rechnungsdatum ? ` vom ${datum(b.original.rechnungsdatum)}` : ""} auf.` : "",
  });
  const { text, html } = await mail(firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [die Rechnung auch online ansehen und herunterladen].", url: link },
      {
        art: "absatz",
        text: xrechnung
          ? "Die Rechnung liegt zusätzlich als XRechnung (XML, Version 3.0) bei, dieselbe XML ist auch im PDF enthalten."
          : "Für Geschäftskunden enthält das PDF die Rechnung zusätzlich als E-Rechnung (ZUGFeRD, EN 16931).",
      },
    ],
  });
  const ergebnis = await mailer().senden({
    an,
    betreff: m.betreff,
    text,
    html,
    antwortAn: firma.email,
    anhaenge: [
      { dateiname: dateiname(r), inhalt: pdf, typ: "application/pdf" },
      ...(xrechnung ? [{ dateiname: dateiname(r, "xml"), inhalt: Buffer.from(await xmlErzeugen(r), "utf8"), typ: "application/xml" }] : []),
      ...(stornoDazu ? [{ dateiname: dateiname(stornoDazu), inhalt: await pdfErzeugen(stornoDazu), typ: "application/pdf" }] : []),
      ...(stornoDazu && xrechnung ? [{ dateiname: dateiname(stornoDazu, "xml"), inhalt: Buffer.from(await xmlErzeugen(stornoDazu), "utf8"), typ: "application/xml" }] : []),
    ],
  });
  if (!ergebnis.ok) throw new Error(`Die Mail wurde nicht versendet: ${ergebnis.fehler}`);
  await db().from("rechnungen").update({ gesendet_am: new Date().toISOString(), gesendet_an: an }).eq("id", id);
  await verlauf("rechnung", id, `Per E-Mail an ${an} gesendet${stornoDazu ? ` (mit Stornorechnung ${stornoDazu.nummer})` : ""}`, vonBenutzer);
  if (stornoDazu) {
    await db().from("rechnungen").update({ gesendet_am: new Date().toISOString(), gesendet_an: an }).eq("id", stornoDazu.id);
    await verlauf("rechnung", stornoDazu.id, `Mit der berichtigten Rechnung ${r.nummer} an ${an} gesendet`, vonBenutzer);
  }
  await melden("rechnung.versendet", { ...ereignisDaten(r), an });
}

/** So beginnt der Eintrag im Verlauf; daran erkennt `erinnerungStand` die letzte Erinnerung. */
const ERINNERUNG_VERLAUF = "Zahlungserinnerung";

/** Lässt sich an die Rechnung erinnern, und wann ist das zuletzt passiert? null: nicht überfällig. */
export async function erinnerungStand(r: Rechnung): Promise<{ zuletzt: string | null } | null> {
  if (!erinnerbar(r, berlinDatum())) return null;
  // Kein eigenes Feld: Der Verlauf hält jede Erinnerung ohnehin fest, und gestellte Rechnungen sind unveränderlich.
  const { data } = await db().from("verlauf").select("erstellt_am").eq("bezug_typ", "rechnung").eq("bezug_id", r.id).like("text", `${ERINNERUNG_VERLAUF}%`).order("erstellt_am", { ascending: false }).limit(1);
  return { zuletzt: (data?.[0]?.erstellt_am as string | undefined) ?? null };
}

/** Freundliche Erinnerung an eine überfällige Rechnung, mit der Rechnung im Anhang. Geht nur auf Knopfdruck raus. */
export async function zahlungserinnerungSenden(id: string, an: string, vonBenutzer: string): Promise<void> {
  const r = await rechnungLaden(id);
  if (!r || !erinnerbar(r, berlinDatum())) throw new Error("Diese Rechnung ist nicht überfällig. Bitte die Seite neu laden.");
  const e = await einstellungen();
  const { firma } = e;
  const bereits = r.bereits_bezahlt_cent ?? 0;
  const offen = offenerBetrag(r);
  const m = mailTexte(e, "rechnung_erinnerung", {
    name: r.empfaenger.name,
    nummer: r.nummer ?? "",
    betrag: euro(r.summe_brutto_cent),
    offen: euro(offen),
    faellig: datum(r.faellig_am),
    fahrzeug: fahrzeugAngabe(r.fahrzeug),
    fuer_fahrzeug: fuerFahrzeug(r.fahrzeug),
    zahlung: `${bereits ? `Davon haben Sie bereits ${euro(bereits)} bezahlt. ` : ""}Bitte überweisen Sie ${bereits ? "den Rest" : "den Betrag"} in den nächsten Tagen${
      firma.iban ? ` auf unser Konto ${firma.iban} mit dem Verwendungszweck ${r.nummer}` : ""
    }.`,
  });
  const { text, html } = await mail(firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [die Rechnung auch online ansehen und herunterladen].", url: rechnungLink(r) },
      ...(m.schluss ? [{ art: "absatz" as const, text: m.schluss }] : []),
    ],
  });
  const ergebnis = await mailer().senden({
    an,
    betreff: m.betreff,
    text,
    html,
    antwortAn: firma.email,
    anhaenge: [{ dateiname: dateiname(r), inhalt: await pdfErzeugen(r), typ: "application/pdf" }],
  });
  if (!ergebnis.ok) throw new Error(`Die Mail wurde nicht versendet: ${ergebnis.fehler}`);
  await verlauf("rechnung", id, `${ERINNERUNG_VERLAUF} per E-Mail an ${an} gesendet`, vonBenutzer);
  await melden("rechnung.erinnert", { ...ereignisDaten(r), an, offen_cent: offen });
}

export async function alsBezahlt(id: string, zahlungsart: "bar" | "ueberweisung", am: string, vonBenutzer: string): Promise<void> {
  const { data, error } = await db()
    .from("rechnungen")
    .update({ status: "bezahlt", zahlungsart, bezahlt_am: am })
    .eq("id", id)
    .eq("status", "gestellt")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new Error("Nur offene Rechnungen lassen sich als bezahlt markieren.");
  await verlauf("rechnung", id, `Bezahlt (${zahlungsart === "bar" ? "bar" : "Überweisung"}) am ${datum(am)}`, vonBenutzer);
  const r = (await rechnungLaden(id))!;
  await melden("rechnung.bezahlt", { ...ereignisDaten(r), zahlungsart, bezahlt_am: am });
  await punkteAbgleichen(id);
}

/**
 * Nimmt eine versehentlich vermerkte Zahlung zurück. Die Rechnung selbst bleibt unverändert, nur Status,
 * Zahlungsart und Datum gehen auf offen zurück. Der Verlauf behält beide Einträge, damit nachvollziehbar
 * bleibt, dass die Rechnung zwischendurch als bezahlt galt.
 */
export async function alsUnbezahlt(id: string, vonBenutzer: string): Promise<void> {
  const { data, error } = await db()
    .from("rechnungen")
    .update({ status: "gestellt", zahlungsart: null, bezahlt_am: null })
    .eq("id", id)
    .eq("status", "bezahlt")
    .select("id");
  if (error) throw new DbFehler(error);
  if (!data?.length) throw new Error("Nur bezahlte Rechnungen lassen sich als nicht bezahlt markieren.");
  await verlauf("rechnung", id, "Zahlung zurückgenommen, wieder offen", vonBenutzer);
  const r = (await rechnungLaden(id))!;
  await melden("rechnung.unbezahlt", ereignisDaten(r));
  await punkteAbgleichen(id);
}

/** Nur wenn die Stornorechnung noch nicht gestellt ist: Entwurf weg, Original wieder im alten Stand. */
async function stornoZuruecknehmen(originalId: string, status: string, stornoId: string): Promise<void> {
  if (stornoId) {
    const { data } = await db().from("rechnungen").select("status").eq("id", stornoId).maybeSingle();
    if (data && data.status !== "entwurf") return;
    await db().from("rechnungen").delete().eq("id", stornoId).eq("status", "entwurf");
  }
  await db().from("rechnungen").update({ status }).eq("id", originalId).eq("status", "storniert");
}

/**
 * Storno: eine eigene Rechnung mit negativen Beträgen und eigener Nummer, die auf das Original verweist.
 * Das Original bleibt unverändert erhalten (GoBD) und bekommt nur den Status „storniert“.
 * `korrekturGrund`: Das Storno gehört zu einer Korrektur und nennt deren Grund.
 *
 * Gibt es nichts zu erstatten, ist das Storno gleich erledigt (Status „bezahlt“, ohne Fälligkeit): Das ist so,
 * wenn das Original nicht bezahlt war, und bei einer Korrektur, weil dort die neue Fassung die Zahlung
 * übernimmt (`bereits_bezahlt_cent`). Sonst stünde der negative Betrag als offen da und zöge die Summe „offen“
 * ein zweites Mal ab (Fehlerbuch: Stornorechnung zählt als offener Posten). Offen bleibt nur das Storno einer
 * bezahlten Rechnung ohne Korrektur: Dort ist der Betrag wirklich zu erstatten.
 */
export async function stornieren(id: string, vonBenutzer: string, korrekturGrund = ""): Promise<string> {
  const r = await rechnungLaden(id);
  if (!r || !["gestellt", "bezahlt"].includes(r.status) || r.storno_zu) throw new Error("Diese Rechnung kann nicht storniert werden.");
  // Zuerst das Original belegen, in einem Schritt mit der Prüfung: Zwei gleichzeitige Klicks stellten sonst zwei
  // Stornorechnungen, und die lassen sich nicht mehr löschen. Scheitert das Storno, gilt das Original wieder.
  const { data: belegt } = await db().from("rechnungen").update({ status: "storniert" }).eq("id", id).eq("status", r.status).select("id");
  if (!belegt?.length) throw new Error("Diese Rechnung wird gerade storniert oder wurde geändert. Bitte die Seite neu laden.");
  let stornoId = "";
  let nummer: string;
  try {
    stornoId = await entwurfAnlegen(
      {
        kunde_id: r.kunde_id,
        termin_id: r.termin_id,
        empfaenger: r.empfaenger,
        fahrzeug: r.fahrzeug,
        leistungsdatum: r.leistungsdatum,
        positionen: vorzeichenWechseln(r.positionen),
        hinweis: korrekturGrund ? `Storno zu Rechnung ${r.nummer}. Grund: ${korrekturGrund}. Eine berichtigte Rechnung folgt.` : `Storno zu Rechnung ${r.nummer}`,
      },
      vonBenutzer,
    );
    await db().from("rechnungen").update({ storno_zu: id }).eq("id", stornoId);
    nummer = await stellen(stornoId, vonBenutzer);
  } catch (error) {
    await weich(() => stornoZuruecknehmen(id, r.status, stornoId), undefined, "Gescheitertes Storno zurücknehmen");
    throw error;
  }
  await verlauf("rechnung", id, `Storniert durch ${nummer}`, vonBenutzer);
  await punkteAbgleichen(id);
  const nichtsZuErstatten = !r.bezahlt_am || Boolean(korrekturGrund);
  if (nichtsZuErstatten) {
    // Kein Zahlungsereignis: Es fließt kein Geld, DATEV bucht dafür nichts (zahlungseingang ist 0).
    await db().from("rechnungen").update({ status: "bezahlt", bezahlt_am: berlinDatum(), faellig_am: null }).eq("id", stornoId).eq("status", "gestellt");
    await verlauf(
      "rechnung",
      stornoId,
      korrekturGrund && r.bezahlt_am ? `Erledigt: Die Zahlung auf ${r.nummer} geht auf die berichtigte Rechnung über.` : `Erledigt: ${r.nummer} war nicht bezahlt, es ist nichts zu erstatten.`,
      vonBenutzer,
    );
  }
  // zu_erstatten: Das Storno wurde als „gestellt“ gemeldet; ohne dieses Feld hielte ein Abonnent es für offen.
  await melden("rechnung.storniert", { ...ereignisDaten(r), storno_nummer: nummer, zu_erstatten: !nichtsZuErstatten });
  return stornoId;
}
