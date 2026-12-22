"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type Benutzer, benutzerMitRecht } from "../auth";
import { einstellungen, einstellungenSpeichern } from "../einstellungen";
import { melden } from "../ereignisse";
import { centAus, type Ergebnis, ja, text, zahl } from "../forms";
import { type AfaMethode } from "../geraete/afa";
import { type Aufgabe, empfaenger, geraetPerId, ueberbuchteTermine } from "../geraete/daten";
import { ABGANG_ARTEN, ANSCHAFFUNGSARTEN, AUFGABEN_ARTEN, DOKUMENT_ARTEN, DOKUMENT_FUER_TEAM, type Einheit, plusIntervall, unterweisungGueltigBis, VERTRAGS_TYPEN } from "../geraete/regeln";
import { amOrt } from "../ort";
import { darf } from "../rollen";
import { pushSenden } from "../services/push";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { berlinDatum, istDatum } from "../zeit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (fd: FormData, n: string) => (UUID.test(text(fd, n, 40)) ? text(fd, n, 40) : null);
const uuids = (fd: FormData, n: string) => [...new Set(fd.getAll(n).map(String))].filter((x) => UUID.test(x)).slice(0, 200);
const datumAus = (fd: FormData, n: string) => (istDatum(text(fd, n, 10)) ? text(fd, n, 10) : null);
const ganz = (fd: FormData, n: string, min: number, max: number) => {
  const z = zahl(fd, n);
  return z === null ? null : Math.max(min, Math.min(max, Math.round(z)));
};
const aus = <T extends string>(fd: FormData, n: string, erlaubt: readonly T[], standard: T): T => {
  const w = text(fd, n, 40) as T;
  return erlaubt.includes(w) ? w : standard;
};
const EINHEITEN = ["tag", "woche", "monat", "jahr"] as const;
const FRIST_EINHEITEN = ["tag", "woche", "monat"] as const;

/** Verwaltung, Werkstatt-App, Team-App und die Zähler im Menü lesen dieselben Daten. */
const neuAufbauen = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------

const ENDUNGEN: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

/**
 * Signierte Upload-Adresse für den privaten Speicher „geraete“: Dateien gehen direkt vom Browser dorthin (Vercel
 * begrenzt Anfragen an den Server auf 4,5 MB). Fotos einer Störung darf jeder in der Werkstatt hochladen,
 * Eingangsrechnungen wer Rechnungen führt, alles andere wer Geräte verwaltet.
 */
export async function geraeteUpload(ordner: "geraet" | "stoerung" | "eingang" | "partner", typ: string): Promise<{ ok: true; pfad: string; url: string } | { ok: false; meldung: string }> {
  try {
    await benutzerMitRecht(ordner === "stoerung" ? "werkstatt" : ordner === "eingang" ? "rechnungen" : "geraete");
  } catch (e) {
    return { ok: false, meldung: e instanceof Error ? e.message : "Dafür fehlt Ihnen die Berechtigung." };
  }
  if (!ENDUNGEN[typ]) return { ok: false, meldung: "Bitte ein PDF oder ein Foto (JPG, PNG, WebP, HEIC) wählen." };
  const pfad = `${ordner}/${berlinDatum().slice(0, 7)}/${randomUUID()}.${ENDUNGEN[typ]}`;
  const { data, error } = await db().storage.from("geraete").createSignedUploadUrl(pfad);
  if (error || !data) return { ok: false, meldung: "Upload konnte nicht vorbereitet werden. Ist die Migration der Geräteverwaltung ausgeführt?" };
  return { ok: true, pfad, url: data.signedUrl };
}

/** Pfad aus dem Formular nur, wenn er in unserem Speicher liegt (kein fremder Pfad über ein manipuliertes Feld). */
const pfadAus = (fd: FormData, n: string) => {
  const p = text(fd, n, 300);
  return /^(geraet|stoerung|eingang|partner)\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp|heic)$/.test(p) ? p : null;
};

async function dateienEntfernen(pfade: (string | null | undefined)[]) {
  const liste = pfade.filter((p): p is string => Boolean(p));
  if (liste.length) await db().storage.from("geraete").remove(liste);
}

// ---------------------------------------------------------------------------
// Gerät anlegen und Stammdaten
// ---------------------------------------------------------------------------

/** Erste Fälligkeit einer neuen Aufgabe: Pflege sofort, sonst ein Intervall nach Inbetriebnahme, nie in der Vergangenheit. */
function ersteFaelligkeit(art: string, start: string | null, wert: number, einheit: Einheit): string {
  const heute = berlinDatum();
  if (art === "pflege" || !start) return art === "pflege" ? heute : plusIntervall(heute, wert, einheit);
  const d = plusIntervall(start, wert, einheit);
  return d < heute ? heute : d;
}

async function vorlagenAnlegen(geraetId: string, kategorieId: string | null, start: string | null): Promise<number> {
  if (!kategorieId) return 0;
  const { data: v } = await db().from("geraet_vorlagen").select("*").contains("kategorie_ids", [kategorieId]);
  const { data: da } = await db().from("geraet_aufgaben").select("vorlage_id").eq("geraet_id", geraetId);
  const schon = new Set((da ?? []).map((x) => x.vorlage_id));
  const neu = (v ?? []).filter((x) => !schon.has(x.id));
  if (!neu.length) return 0;
  await db()
    .from("geraet_aufgaben")
    .insert(
      neu.map((x) => ({
        geraet_id: geraetId,
        vorlage_id: x.id,
        art: x.art,
        name: x.name,
        beschreibung: x.beschreibung,
        intervall_wert: x.intervall_wert,
        intervall_einheit: x.intervall_einheit,
        naechste_am: ersteFaelligkeit(x.art, start, x.intervall_wert, x.intervall_einheit),
      })),
    );
  return neu.length;
}

function stammdaten(fd: FormData) {
  return {
    name: text(fd, "name", 120),
    kategorie_id: uuid(fd, "kategorie_id"),
    hersteller: text(fd, "hersteller", 120),
    modell: text(fd, "modell", 120),
    seriennummer: text(fd, "seriennummer", 120),
    baujahr: ganz(fd, "baujahr", 1900, 2200),
    standort_id: uuid(fd, "standort_id"),
    zustaendig_id: uuid(fd, "zustaendig_id"),
    beschreibung: text(fd, "beschreibung", 4000),
  };
}

export async function geraetAnlegen(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const d = stammdaten(fd);
    if (!d.name) return { status: "fehler", meldung: "Bitte einen Namen angeben, z. B. „Hebebühne 2“ oder „Diagnosetester“." };
    const anschaffungsart = aus(fd, "anschaffungsart", Object.keys(ANSCHAFFUNGSARTEN) as (keyof typeof ANSCHAFFUNGSARTEN)[], "kauf");
    const anschaffung_am = datumAus(fd, "anschaffung_am");
    const { data } = await db()
      .from("geraete")
      .insert({
        ...d,
        parent_id: uuid(fd, "parent_id"),
        anschaffungsart,
        anschaffung_am,
        inbetriebnahme_am: anschaffung_am,
        ek_netto_cent: centAus(fd, "ek_netto"),
        lieferant_id: uuid(fd, "lieferant_id"),
        afa_methode: anschaffungsart === "leasing" || anschaffungsart === "miete" ? "keine" : "auto",
        erstellt_von: b.id,
      })
      .select("id, inventarnummer")
      .single();
    await vorlagenAnlegen(data!.id, d.kategorie_id, anschaffung_am);
    await melden("geraet.angelegt", { geraet_id: data!.id, inventarnummer: data!.inventarnummer, name: d.name });
    neuAufbauen();
    ziel = text(fd, "zurueck", 200).startsWith("/app/") ? `/app/geraete/${data!.id}` : `/admin/geraete/${data!.id}`;
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function geraetStammdatenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const vorher = await geraetPerId(id);
    if (!vorher) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    const d = stammdaten(fd);
    if (!d.name) return { status: "fehler", meldung: "Bitte einen Namen angeben." };
    let parent_id = uuid(fd, "parent_id");
    if (parent_id === id) parent_id = null;
    // Kein Kreis: Das gewählte übergeordnete Gerät darf nicht selbst unter diesem hängen.
    for (let p = parent_id, i = 0; p && i < 20; i++) {
      const { data } = await db().from("geraete").select("parent_id").eq("id", p).maybeSingle();
      if (data?.parent_id === id) return { status: "fehler", meldung: "Das gewählte Gerät hängt selbst schon unter diesem. Bitte ein anderes wählen." };
      p = (data?.parent_id as string | null) ?? null;
    }
    await db()
      .from("geraete")
      .update({
        ...d,
        parent_id,
        foto_pfad: pfadAus(fd, "foto_pfad"),
        typenschild_pfad: pfadAus(fd, "typenschild_pfad"),
        qr_etikett: ja(fd, "qr_etikett"),
        ist_arbeitsplatz: ja(fd, "ist_arbeitsplatz"),
        leistung_ids: uuids(fd, "leistung_ids"),
        unterweisung_monate: ja(fd, "unterweisung") ? (ganz(fd, "unterweisung_monate", 1, 120) ?? 12) : null,
      })
      .eq("id", id);
    if (vorher.standort_id !== d.standort_id) {
      const { data: s } = await db().from("geraet_standorte").select("id, name").in("id", [vorher.standort_id, d.standort_id].filter(Boolean) as string[]);
      const n = (x: string | null) => (s ?? []).find((y) => y.id === x)?.name ?? "ohne Standort";
      await db().from("geraet_eintraege").insert({ geraet_id: id, typ: "umzug", titel: `Standort: ${n(vorher.standort_id)} → ${n(d.standort_id)}`, person_id: b.id, erstellt_von: b.id });
    }
    // Planung hängt daran (Arbeitsplatz, Leistungen): Kategorie neu → passende Vorlagen dazu
    if (vorher.kategorie_id !== d.kategorie_id) await vorlagenAnlegen(id, d.kategorie_id, vorher.inbetriebnahme_am ?? vorher.anschaffung_am);
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

export async function geraetFinanzenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const art = aus(fd, "anschaffungsart", Object.keys(ANSCHAFFUNGSARTEN) as (keyof typeof ANSCHAFFUNGSARTEN)[], "kauf");
    const gemietet = art === "leasing" || art === "miete";
    const nd = ganz(fd, "nutzungsdauer_jahre", 1, 50);
    const ndMonate = ganz(fd, "nutzungsdauer_monate_rest", 0, 11) ?? 0;
    const beginn = datumAus(fd, "laufzeit_beginn");
    const ende = datumAus(fd, "laufzeit_ende");
    if (beginn && ende && ende < beginn) return { status: "fehler", meldung: "Das Ende der Laufzeit liegt vor dem Beginn." };
    await db()
      .from("geraete")
      .update({
        anschaffungsart: art,
        lieferant_id: uuid(fd, "lieferant_id"),
        anschaffung_am: datumAus(fd, "anschaffung_am"),
        inbetriebnahme_am: datumAus(fd, "inbetriebnahme_am"),
        ek_netto_cent: centAus(fd, "ek_netto"),
        nebenkosten_netto_cent: Math.max(0, centAus(fd, "nebenkosten_netto") ?? 0),
        afa_methode: gemietet ? "keine" : aus<AfaMethode>(fd, "afa_methode", ["auto", "sofort", "gwg", "sammelposten", "linear", "keine"], "auto"),
        nutzungsdauer_monate: nd === null ? null : nd * 12 + ndMonate,
        finanz_partner_id: art === "kauf" ? null : uuid(fd, "finanz_partner_id"),
        vertragsnummer: art === "kauf" ? "" : text(fd, "vertragsnummer", 80),
        rate_cent: art === "kauf" ? null : centAus(fd, "rate"),
        rate_intervall: aus(fd, "rate_intervall", ["monat", "quartal", "jahr"] as const, "monat"),
        anzahlung_cent: art === "kauf" ? null : centAus(fd, "anzahlung"),
        restwert_cent: art === "kauf" ? null : centAus(fd, "restwert"),
        zinssatz: art === "finanzierung" ? zahl(fd, "zinssatz") : null,
        laufzeit_beginn: art === "kauf" ? null : beginn,
        laufzeit_ende: art === "kauf" ? null : ende,
        kuendigungsfrist_wert: gemietet ? ganz(fd, "kuendigungsfrist_wert", 0, 999) : null,
        kuendigungsfrist_einheit: aus(fd, "kuendigungsfrist_einheit", FRIST_EINHEITEN, "monat"),
      })
      .eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

// ---------------------------------------------------------------------------
// Software
// ---------------------------------------------------------------------------

export async function softwareSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    await db()
      .from("geraete")
      .update({
        update_intervall_wert: ja(fd, "pruefen") ? (ganz(fd, "update_intervall_wert", 1, 999) ?? 3) : null,
        update_intervall_einheit: aus(fd, "update_intervall_einheit", EINHEITEN, "monat"),
      })
      .eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/** Update eintragen: Version und Datum am Gerät, ein Eintrag im Verlauf. Auch aus der Werkstatt-App. */
export async function updateEintragen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const version = text(fd, "version", 80);
    const datum = datumAus(fd, "datum") ?? berlinDatum();
    if (!version) return { status: "fehler", meldung: "Bitte die Version nach dem Update angeben." };
    if (datum > berlinDatum()) return { status: "fehler", meldung: "Das Datum liegt in der Zukunft." };
    const g = await geraetPerId(id);
    if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    await db().from("geraet_eintraege").insert({ geraet_id: id, typ: "update", datum, titel: `Update auf ${version}`, text: text(fd, "text", 4000), version, person_id: uuid(fd, "person_id") ?? b.id, erstellt_von: b.id });
    // Nur ein neuerer Stand ersetzt die Version am Gerät (nachgetragene alte Updates nicht)
    if (!g.software_stand_am || datum >= g.software_stand_am) await db().from("geraete").update({ software_version: version, software_stand_am: datum }).eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Update eingetragen." };
  });
}

// ---------------------------------------------------------------------------
// Prüfungen, Wartung, Kalibrierung, Pflege
// ---------------------------------------------------------------------------

export async function aufgabeSpeichern(geraetId: string, aufgabeId: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const name = text(fd, "name", 120);
    if (!name) return { status: "fehler", meldung: "Bitte eine Bezeichnung angeben, z. B. „UVV-Prüfung“." };
    const wert = ganz(fd, "intervall_wert", 1, 999);
    if (!wert) return { status: "fehler", meldung: "Bitte das Intervall angeben." };
    const einheit = aus(fd, "intervall_einheit", EINHEITEN, "monat");
    const art = aus(fd, "art", Object.keys(AUFGABEN_ARTEN) as (keyof typeof AUFGABEN_ARTEN)[], "pruefung");
    const naechste = datumAus(fd, "naechste_am") ?? (art === "pflege" ? berlinDatum() : plusIntervall(berlinDatum(), wert, einheit));
    const zeile = { art, name, beschreibung: text(fd, "beschreibung", 2000), intervall_wert: wert, intervall_einheit: einheit, naechste_am: naechste, partner_id: uuid(fd, "partner_id"), zustaendig_id: uuid(fd, "zustaendig_id"), aktiv: aufgabeId ? ja(fd, "aktiv") : true };
    if (aufgabeId) await db().from("geraet_aufgaben").update(zeile).eq("id", aufgabeId).eq("geraet_id", geraetId);
    else await db().from("geraet_aufgaben").insert({ ...zeile, geraet_id: geraetId });
    neuAufbauen();
    return { status: "ok", meldung: aufgabeId ? "Gespeichert." : "Angelegt." };
  });
}

export async function aufgabeLoeschen(aufgabeId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    await db().from("geraet_aufgaben").delete().eq("id", aufgabeId);
    neuAufbauen();
    return { status: "ok", meldung: "Entfernt. Erledigte Einträge bleiben im Verlauf." };
  });
}

export async function vorlagenUebernehmen(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const g = await geraetPerId(geraetId);
    if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    if (!g.kategorie_id) return { status: "fehler", meldung: "Das Gerät hat keine Kategorie. Vorlagen hängen an Kategorien." };
    const n = await vorlagenAnlegen(geraetId, g.kategorie_id, g.inbetriebnahme_am ?? g.anschaffung_am);
    neuAufbauen();
    return { status: "ok", meldung: n ? `${n} ${n === 1 ? "Aufgabe" : "Aufgaben"} aus den Vorlagen angelegt.` : "Alle Vorlagen der Kategorie sind schon da." };
  });
}

/**
 * Erledigt eine Prüfung, Wartung oder Kalibrierung (Büro, Verwaltung) bzw. eine Pflege (auch Team-App). Die
 * nächste Fälligkeit rechnet vom Tag der Erledigung. „Nicht bestanden“ lässt die Fälligkeit stehen und meldet das
 * Gerät als defekt, „Mängel“ als Schaden: Beides bleibt sichtbar, bis es behoben ist.
 */
export async function aufgabeErledigen(aufgabeId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data: a } = await db().from("geraet_aufgaben").select("*, geraet:geraete(id, name, inventarnummer, zustaendig_id)").eq("id", aufgabeId).maybeSingle();
    if (!a) return { status: "fehler", meldung: "Die Aufgabe gibt es nicht mehr." };
    const auf = a as Aufgabe & { geraet: { id: string; name: string; inventarnummer: string; zustaendig_id: string | null } };
    // Prüfung, Wartung, Kalibrierung trägt nur ein, wer Geräte verwaltet; Pflege jeder in der Werkstatt.
    if (auf.art !== "pflege" && !darf(b.rolle, "geraete")) return { status: "fehler", meldung: "Prüfungen und Wartungen trägt das Büro ein." };
    const datum = datumAus(fd, "datum") ?? berlinDatum();
    if (datum > berlinDatum()) return { status: "fehler", meldung: "Das Datum liegt in der Zukunft." };
    const ergebnis = auf.art === "pflege" ? null : aus(fd, "ergebnis", ["bestanden", "maengel", "nicht_bestanden"] as const, "bestanden");
    const notiz = text(fd, "text", 4000);
    const { data: eintrag } = await db()
      .from("geraet_eintraege")
      .insert({ geraet_id: auf.geraet_id, typ: auf.art, datum, titel: auf.name, text: notiz, ergebnis, aufgabe_id: auf.id, partner_id: uuid(fd, "partner_id") ?? auf.partner_id, person_id: uuid(fd, "person_id") ?? b.id, erstellt_von: b.id })
      .select("id")
      .single();
    const pdf = pfadAus(fd, "protokoll_pfad");
    if (pdf) await db().from("geraet_dokumente").insert({ geraet_id: auf.geraet_id, eintrag_id: eintrag!.id, art: "protokoll", name: text(fd, "protokoll_name", 200) || `${auf.name} ${datum}`, pfad: pdf, mime: text(fd, "protokoll_mime", 80), fuer_team: true, hochgeladen_von: b.id });
    const neu = ergebnis === "nicht_bestanden" ? auf.naechste_am : plusIntervall(datum, auf.intervall_wert, auf.intervall_einheit);
    await db().from("geraet_aufgaben").update({ letzte_am: datum, naechste_am: neu }).eq("id", auf.id);
    if (ergebnis === "nicht_bestanden" || ergebnis === "maengel") {
      await stoerungAnlegen(b, auf.geraet, ergebnis === "nicht_bestanden" ? "defekt" : "schaden", `${AUFGABEN_ARTEN[auf.art]} „${auf.name}“ ${ergebnis === "nicht_bestanden" ? "nicht bestanden" : "mit Mängeln"}${notiz ? `: ${notiz}` : ""}`, [], null);
    }
    await melden("geraet.erledigt", { geraet_id: auf.geraet_id, art: auf.art, name: auf.name, datum, ergebnis });
    neuAufbauen();
    return { status: "ok", meldung: auf.art === "pflege" ? "Erledigt." : `Eingetragen. Nächste Fälligkeit: ${neu.split("-").reverse().join(".")}.` };
  });
}

// ---------------------------------------------------------------------------
// Störungen
// ---------------------------------------------------------------------------

async function stoerungAnlegen(b: Benutzer, g: { id: string; name: string; inventarnummer: string; zustaendig_id: string | null }, art: "schaden" | "defekt", beschreibung: string, fotos: string[], bis: string | null) {
  await db().from("geraet_stoerungen").insert({ geraet_id: g.id, art, beschreibung, foto_pfade: fotos, gemeldet_von: b.id, voraussichtlich_bis: bis });
  await melden("geraet.stoerung", { geraet_id: g.id, inventarnummer: g.inventarnummer, art });
  // Überbuchte Termine nur bei einem Defekt (ein Schaden ändert an der Planung nichts)
  const ueber = art === "defekt" ? await ueberbuchteTermine() : [];
  const ziel = await empfaenger(g.zustaendig_id);
  await pushSenden(
    { rollen: ziel.rollen, profile: ziel.profile.filter((p) => p !== b.id) },
    {
      titel: `${art === "defekt" ? "Defekt" : "Schaden"}: ${g.name}`,
      text: `${beschreibung.slice(0, 120) || (art === "defekt" ? "Außer Betrieb gemeldet." : "Schaden gemeldet, Gerät läuft weiter.")}${b.name ? ` (${b.name})` : ""}${ueber.length ? ` ${ueber.length} ${ueber.length === 1 ? "Termin ist" : "Termine sind"} dadurch überbucht.` : ""}`,
      url: `/app/geraete/${g.id}`,
      urlTeam: `/team/geraete/${g.id}`,
      tag: `geraet-${g.id}`,
      thema: "geraete",
    },
  );
}

/** Schaden oder Defekt melden: jeder mit Konto (Team-App), mit Fotos. */
export async function stoerungMelden(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const g = await geraetPerId(geraetId);
    if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    const art = text(fd, "art", 10);
    if (art !== "schaden" && art !== "defekt") return { status: "fehler", meldung: "Bitte wählen: Läuft das Gerät noch (Schaden) oder ist es außer Betrieb (Defekt)?" };
    const beschreibung = text(fd, "beschreibung", 4000);
    if (!beschreibung) return { status: "fehler", meldung: "Bitte kurz beschreiben, was los ist." };
    const fotos = fd.getAll("foto_pfade").map(String).filter((p) => /^stoerung\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$/.test(p)).slice(0, 10);
    await stoerungAnlegen(b, g, art, beschreibung, fotos, darf(b.rolle, "geraete") ? datumAus(fd, "voraussichtlich_bis") : null);
    neuAufbauen();
    return { status: "ok", meldung: art === "defekt" ? "Gemeldet. Das Gerät steht auf „außer Betrieb“." : "Gemeldet." };
  });
}

/** Büro: Art, Beschreibung, Partner und voraussichtliche Reparatur ändern (z. B. Schaden wird doch Defekt). */
export async function stoerungAendern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const art = text(fd, "art", 10) === "defekt" ? "defekt" : "schaden";
    await db().from("geraet_stoerungen").update({ art, beschreibung: text(fd, "beschreibung", 4000), partner_id: uuid(fd, "partner_id"), voraussichtlich_bis: datumAus(fd, "voraussichtlich_bis") }).eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

export async function stoerungBeheben(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data: s } = await db().from("geraet_stoerungen").select("id, geraet_id, art, behoben_am").eq("id", id).maybeSingle();
    if (!s) return { status: "fehler", meldung: "Die Meldung gibt es nicht mehr." };
    if (s.behoben_am) return { status: "ok", meldung: "Schon behoben." };
    const behebung = text(fd, "behebung", 4000);
    await db().from("geraet_stoerungen").update({ behoben_am: new Date().toISOString(), behoben_von: b.id, behebung, partner_id: uuid(fd, "partner_id") }).eq("id", id);
    if (behebung) await db().from("geraet_eintraege").insert({ geraet_id: s.geraet_id, typ: "reparatur", titel: s.art === "defekt" ? "Defekt behoben" : "Schaden behoben", text: behebung, partner_id: uuid(fd, "partner_id"), person_id: b.id, erstellt_von: b.id });
    await melden("geraet.behoben", { geraet_id: s.geraet_id, art: s.art });
    neuAufbauen();
    return { status: "ok", meldung: "Als behoben eingetragen." };
  });
}

// ---------------------------------------------------------------------------
// Verträge
// ---------------------------------------------------------------------------

export async function vertragSpeichern(vertragId: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const bezeichnung = text(fd, "bezeichnung", 160);
    if (!bezeichnung) return { status: "fehler", meldung: "Bitte eine Bezeichnung angeben, z. B. „Herstellergarantie“ oder „Diagnose-Abo“." };
    const beginn = datumAus(fd, "beginn");
    const ende = datumAus(fd, "ende");
    if (beginn && ende && ende < beginn) return { status: "fehler", meldung: "Das Ende liegt vor dem Beginn." };
    const zeile = {
      typ: aus(fd, "typ", Object.keys(VERTRAGS_TYPEN) as (keyof typeof VERTRAGS_TYPEN)[], "garantie"),
      bezeichnung,
      geraet_ids: uuids(fd, "geraet_ids"),
      partner_id: uuid(fd, "partner_id"),
      vertragsnummer: text(fd, "vertragsnummer", 80),
      beginn,
      ende,
      automatische_verlaengerung: ja(fd, "automatische_verlaengerung"),
      verlaengerung_monate: ganz(fd, "verlaengerung_monate", 1, 120) ?? 12,
      kuendigungsfrist_wert: ganz(fd, "kuendigungsfrist_wert", 0, 999),
      kuendigungsfrist_einheit: aus(fd, "kuendigungsfrist_einheit", FRIST_EINHEITEN, "monat"),
      gekuendigt_am: datumAus(fd, "gekuendigt_am"),
      kosten_cent: centAus(fd, "kosten"),
      kosten_intervall: aus(fd, "kosten_intervall", ["einmalig", "monat", "quartal", "jahr"] as const, "jahr"),
      lizenzschluessel: text(fd, "lizenzschluessel", 500),
      leistungsumfang: text(fd, "leistungsumfang", 4000),
      reaktionszeit: text(fd, "reaktionszeit", 120),
      hotline: text(fd, "hotline", 80),
      selbstbeteiligung_cent: centAus(fd, "selbstbeteiligung"),
      notiz: text(fd, "notiz", 4000),
      erinnern: ja(fd, "erinnern"),
    };
    if (vertragId) await db().from("geraet_vertraege").update(zeile).eq("id", vertragId);
    else {
      const { data } = await db().from("geraet_vertraege").insert(zeile).select("id").single();
      const pdf = pfadAus(fd, "dokument_pfad");
      if (pdf) await db().from("geraet_dokumente").insert({ vertrag_id: data!.id, art: "vertrag", name: text(fd, "dokument_name", 200) || bezeichnung, pfad: pdf, mime: text(fd, "dokument_mime", 80) });
    }
    neuAufbauen();
    return { status: "ok", meldung: vertragId ? "Gespeichert." : "Angelegt." };
  });
}

export async function vertragLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { data: d } = await db().from("geraet_dokumente").select("pfad").eq("vertrag_id", id);
    await db().from("geraet_vertraege").delete().eq("id", id);
    await dateienEntfernen((d ?? []).map((x) => x.pfad as string));
    neuAufbauen();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

// ---------------------------------------------------------------------------
// Ausgabe und Unterweisung
// ---------------------------------------------------------------------------

async function profilName(id: string): Promise<string | null> {
  const { data } = await db().from("profile").select("name, email, aktiv").eq("id", id).maybeSingle();
  return data?.aktiv ? (data.name as string) || (data.email as string) : null;
}

/**
 * An eine Person ausgeben. Das Büro wählt die Person; in der Team-App nimmt man es sich selbst. Hat es gerade
 * jemand anderes, gilt es dort als zurückgegeben (wer es physisch hat, hat es).
 */
export async function ausgeben(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    // Das Büro wählt die Person ausdrücklich (keine Vorauswahl, sonst landet es versehentlich beim Ersten der
    // Liste); in der Team-App ohne Auswahl nimmt man es sich selbst.
    if (darf(b.rolle, "geraete") && fd.has("profil_id") && !uuid(fd, "profil_id")) return { status: "fehler", meldung: "Bitte wählen, an wen es geht." };
    const an = darf(b.rolle, "geraete") ? (uuid(fd, "profil_id") ?? b.id) : b.id;
    const name = await profilName(an);
    if (!name) return { status: "fehler", meldung: "Diese Person gibt es nicht oder sie ist deaktiviert." };
    const g = await geraetPerId(geraetId);
    if (!g || g.abgang_am) return { status: "fehler", meldung: "Das Gerät ist ausgemustert." };
    const jetzt = new Date().toISOString();
    await db().from("geraet_ausgaben").update({ zurueck_am: jetzt }).eq("geraet_id", geraetId).is("zurueck_am", null);
    await db().from("geraet_ausgaben").insert({ geraet_id: geraetId, profil_id: an, profil_name: name, ausgegeben_von: b.id, notiz: text(fd, "notiz", 500) });
    await melden("geraet.ausgegeben", { geraet_id: geraetId, profil_id: an });
    neuAufbauen();
    return { status: "ok", meldung: an === b.id ? "Bei dir eingetragen." : `An ${name} ausgegeben.` };
  });
}

export async function zurueckgeben(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data: offen } = await db().from("geraet_ausgaben").select("id, profil_id").eq("geraet_id", geraetId).is("zurueck_am", null).maybeSingle();
    if (!offen) return { status: "ok", meldung: "Ist schon zurück." };
    if (offen.profil_id !== b.id && !darf(b.rolle, "geraete")) return { status: "fehler", meldung: "Zurückgeben kann nur, wer es hat, oder das Büro." };
    await db().from("geraet_ausgaben").update({ zurueck_am: new Date().toISOString() }).eq("id", offen.id);
    await melden("geraet.ausgegeben", { geraet_id: geraetId, profil_id: offen.profil_id, zurueck: true });
    neuAufbauen();
    return { status: "ok", meldung: "Zurückgegeben." };
  });
}

/** Die Person bestätigt in der Team-App, dass sie die Betriebsanweisung kennt und eingewiesen ist. */
export async function unterweisungBestaetigen(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!ja(fd, "gelesen")) return { status: "fehler", meldung: "Bitte bestätigen, dass du die Betriebsanweisung gelesen hast und eingewiesen wurdest." };
    return unterweisungSpeichern(b, geraetId, b.id, berlinDatum(), null, "");
  });
}

/** Das Büro trägt eine Unterweisung ein (z. B. nach der Einweisung am Gerät, auf Papier unterschrieben). */
export async function unterweisungEintragen(geraetId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const person = uuid(fd, "profil_id");
    if (!person) return { status: "fehler", meldung: "Bitte die Person wählen." };
    const datum = datumAus(fd, "datum") ?? berlinDatum();
    if (datum > berlinDatum()) return { status: "fehler", meldung: "Das Datum liegt in der Zukunft." };
    return unterweisungSpeichern(b, geraetId, person, datum, b.id, text(fd, "notiz", 500));
  });
}

async function unterweisungSpeichern(b: Benutzer, geraetId: string, person: string, datum: string, von: string | null, notiz: string): Promise<Ergebnis> {
  const e = await einstellungen();
  if (!e.geraete.unterweisung) return { status: "fehler", meldung: "Unterweisungen sind ausgeschaltet (Geräte → Einrichtung)." };
  const g = await geraetPerId(geraetId);
  if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
  const name = await profilName(person);
  if (!name) return { status: "fehler", meldung: "Diese Person gibt es nicht oder sie ist deaktiviert." };
  const gueltig_bis = g.unterweisung_monate ? unterweisungGueltigBis(datum, g.unterweisung_monate) : null;
  await db().from("geraet_unterweisungen").insert({ geraet_id: geraetId, profil_id: person, profil_name: name, bestaetigt_am: `${datum}T12:00:00Z`, gueltig_bis, unterwiesen_von: von, notiz });
  await melden("geraet.unterweisung", { geraet_id: geraetId, profil_id: person, gueltig_bis, von: von ?? b.id });
  neuAufbauen();
  return { status: "ok", meldung: gueltig_bis ? `Bestätigt bis ${gueltig_bis.split("-").reverse().join(".")}.` : "Bestätigt." };
}

// ---------------------------------------------------------------------------
// Verlauf und Dokumente
// ---------------------------------------------------------------------------

const EINTRAG_TYPEN = ["pruefung", "wartung", "kalibrierung", "pflege", "reparatur", "update", "umzug", "notiz"] as const;

/** Verlauf frei ändern oder ergänzen (Wunsch des Betreibers: keine Sperre). */
export async function eintragSpeichern(geraetId: string, eintragId: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const titel = text(fd, "titel", 200);
    const inhalt = text(fd, "text", 4000);
    if (!titel && !inhalt) return { status: "fehler", meldung: "Bitte einen Titel oder Text eingeben." };
    const zeile = {
      typ: aus(fd, "typ", EINTRAG_TYPEN, "notiz"),
      datum: datumAus(fd, "datum") ?? berlinDatum(),
      titel,
      text: inhalt,
      ergebnis: ["bestanden", "maengel", "nicht_bestanden"].includes(text(fd, "ergebnis", 20)) ? text(fd, "ergebnis", 20) : null,
      partner_id: uuid(fd, "partner_id"),
      person_id: uuid(fd, "person_id"),
      version: text(fd, "version", 80),
    };
    if (eintragId) await db().from("geraet_eintraege").update(zeile).eq("id", eintragId).eq("geraet_id", geraetId);
    else await db().from("geraet_eintraege").insert({ ...zeile, geraet_id: geraetId, erstellt_von: b.id });
    neuAufbauen();
    return { status: "ok", meldung: eintragId ? "Gespeichert." : "Eingetragen." };
  });
}

export async function eintragLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { data: d } = await db().from("geraet_dokumente").select("pfad").eq("eintrag_id", id);
    await db().from("geraet_eintraege").delete().eq("id", id);
    await dateienEntfernen((d ?? []).map((x) => x.pfad as string));
    neuAufbauen();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

/** Datei an ein Gerät, einen Vertrag oder einen Partner hängen (vorher hochgeladen über `geraeteUpload`). */
export async function dokumentHinzufuegen(ziel: "geraet" | "vertrag" | "partner", id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("geraete");
    const pfad = pfadAus(fd, "pfad");
    if (!pfad) return { status: "fehler", meldung: "Bitte zuerst eine Datei wählen." };
    const art = aus(fd, "art", Object.keys(DOKUMENT_ARTEN) as (keyof typeof DOKUMENT_ARTEN)[], "sonstiges");
    await db()
      .from("geraet_dokumente")
      .insert({
        [`${ziel}_id`]: id,
        art,
        name: text(fd, "name", 200) || DOKUMENT_ARTEN[art],
        pfad,
        mime: text(fd, "mime", 80),
        groesse: ganz(fd, "groesse", 0, 2_000_000_000) ?? 0,
        fuer_team: ziel === "geraet" && DOKUMENT_FUER_TEAM.includes(art) && ja(fd, "fuer_team"),
        hochgeladen_von: b.id,
      });
    neuAufbauen();
    return { status: "ok", meldung: "Hinzugefügt." };
  });
}

export async function dokumentLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { data } = await db().from("geraet_dokumente").select("pfad").eq("id", id).maybeSingle();
    await db().from("geraet_dokumente").delete().eq("id", id);
    await dateienEntfernen([data?.pfad as string | undefined]);
    neuAufbauen();
    return { status: "ok", meldung: "Entfernt." };
  });
}

// ---------------------------------------------------------------------------
// Abgang und Löschen
// ---------------------------------------------------------------------------

export async function abgangSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const am = datumAus(fd, "abgang_am");
    if (!am) return { status: "fehler", meldung: "Bitte das Datum des Abgangs angeben." };
    const g = await geraetPerId(id);
    if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    if (g.anschaffung_am && am < g.anschaffung_am) return { status: "fehler", meldung: "Der Abgang liegt vor der Anschaffung." };
    const art = aus(fd, "abgang_art", Object.keys(ABGANG_ARTEN) as (keyof typeof ABGANG_ARTEN)[], "verschrottung");
    await db()
      .from("geraete")
      .update({ abgang_am: am, abgang_art: art, abgang_erloes_netto_cent: art === "verkauf" ? (centAus(fd, "erloes") ?? 0) : null, abgang_notiz: text(fd, "abgang_notiz", 2000) })
      .eq("id", id);
    // Wer es hatte, hat es nicht mehr; offene Meldungen und Aufgaben laufen nicht weiter.
    await db().from("geraet_ausgaben").update({ zurueck_am: new Date().toISOString() }).eq("geraet_id", id).is("zurueck_am", null);
    await db().from("geraet_aufgaben").update({ aktiv: false }).eq("geraet_id", id);
    await melden("geraet.abgang", { geraet_id: id, inventarnummer: g.inventarnummer, am, art });
    neuAufbauen();
    return { status: "ok", meldung: "Ausgemustert." };
  });
}

export async function abgangAufheben(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    await db().from("geraete").update({ abgang_am: null, abgang_art: null, abgang_erloes_netto_cent: null }).eq("id", id);
    await db().from("geraet_aufgaben").update({ aktiv: true }).eq("geraet_id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Wieder im Bestand. Bitte die Aufgaben prüfen." };
  });
}

/**
 * Endgültig löschen nur, was nie in die Buchhaltung ging: ohne Eingangsrechnung und ohne Abschreibung. Sonst
 * bleibt es fürs Anlagenverzeichnis und wird über den Abgang ausgemustert.
 */
export async function geraetLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const g = await geraetPerId(id);
    if (!g) return { status: "fehler", meldung: "Das Gerät gibt es nicht mehr." };
    const { count } = await db().from("eingangsrechnung_positionen").select("id", { count: "exact", head: true }).eq("geraet_id", id);
    if (count) return { status: "fehler", meldung: "Das Gerät steht in Eingangsrechnungen. Bitte über „Abgang“ ausmustern, damit die Buchhaltung stimmt." };
    if (g.anschaffung_am && (g.ek_netto_cent ?? 0) > 0 && (g.anschaffungsart === "kauf" || g.anschaffungsart === "finanzierung")) {
      return { status: "fehler", meldung: "Das Gerät hat einen Kaufpreis und steht damit im Anlagenverzeichnis. Bitte über „Abgang“ ausmustern." };
    }
    const { data: d } = await db().from("geraet_dokumente").select("pfad").eq("geraet_id", id);
    const { data: s } = await db().from("geraet_stoerungen").select("foto_pfade").eq("geraet_id", id);
    await db().from("geraet_vertraege").select("id, geraet_ids").contains("geraet_ids", [id]).then(async ({ data }) => {
      for (const v of data ?? []) await db().from("geraet_vertraege").update({ geraet_ids: (v.geraet_ids as string[]).filter((x) => x !== id) }).eq("id", v.id);
    });
    await db().from("geraete").delete().eq("id", id);
    await dateienEntfernen([g.foto_pfad, g.typenschild_pfad, ...(d ?? []).map((x) => x.pfad as string), ...(s ?? []).flatMap((x) => x.foto_pfade as string[])]);
    neuAufbauen();
    ziel = "/admin/geraete";
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

/** Nach dem Drucken: Diese Geräte haben jetzt ein Etikett (Auswahl auf der Etikettenseite). */
export async function etikettenMarkieren(ids: string[]): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("geraete");
    const liste = ids.filter((x) => UUID.test(x)).slice(0, 1000);
    if (!liste.length) return { status: "fehler", meldung: "Keine Geräte gewählt." };
    await db().from("geraete").update({ qr_etikett: true }).in("id", liste);
    neuAufbauen();
    return { status: "ok", meldung: `${liste.length} als aufgeklebt markiert.` };
  });
}

// ---------------------------------------------------------------------------
// Einrichtung
// ---------------------------------------------------------------------------

export async function kategorieSpeichern(id: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const name = text(fd, "name", 80);
    if (!name) return { status: "fehler", meldung: "Bitte einen Namen angeben." };
    const zeile = { name, nutzungsdauer_jahre: ganz(fd, "nutzungsdauer_jahre", 1, 50) ?? 10, anlagenkonto: text(fd, "anlagenkonto", 12).replace(/\D/g, ""), sortierung: ganz(fd, "sortierung", 0, 999) ?? 0 };
    if (id) await db().from("geraet_kategorien").update(zeile).eq("id", id);
    else await db().from("geraet_kategorien").insert(zeile);
    neuAufbauen();
    return { status: "ok", meldung: id ? "Gespeichert." : "Angelegt." };
  });
}

export async function kategorieLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { count } = await db().from("geraete").select("id", { count: "exact", head: true }).eq("kategorie_id", id);
    if (count) return { status: "fehler", meldung: `${count} ${count === 1 ? "Gerät hat" : "Geräte haben"} diese Kategorie. Bitte zuerst umstellen.` };
    await db().from("geraet_kategorien").delete().eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

export async function standortSpeichern(id: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const name = text(fd, "name", 80);
    if (!name) return { status: "fehler", meldung: "Bitte einen Namen angeben." };
    const zeile = { name, sortierung: ganz(fd, "sortierung", 0, 999) ?? 0 };
    if (id) await db().from("geraet_standorte").update(zeile).eq("id", id);
    else await db().from("geraet_standorte").insert(zeile);
    neuAufbauen();
    return { status: "ok", meldung: id ? "Gespeichert." : "Angelegt." };
  });
}

export async function standortLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { count } = await db().from("geraete").select("id", { count: "exact", head: true }).eq("standort_id", id);
    if (count) return { status: "fehler", meldung: `${count} ${count === 1 ? "Gerät steht" : "Geräte stehen"} dort. Bitte zuerst umstellen.` };
    await db().from("geraet_standorte").delete().eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

export async function vorlageSpeichern(id: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const name = text(fd, "name", 120);
    if (!name) return { status: "fehler", meldung: "Bitte eine Bezeichnung angeben." };
    const zeile = {
      art: aus(fd, "art", Object.keys(AUFGABEN_ARTEN) as (keyof typeof AUFGABEN_ARTEN)[], "pruefung"),
      name,
      beschreibung: text(fd, "beschreibung", 2000),
      intervall_wert: ganz(fd, "intervall_wert", 1, 999) ?? 12,
      intervall_einheit: aus(fd, "intervall_einheit", EINHEITEN, "monat"),
      kategorie_ids: uuids(fd, "kategorie_ids"),
    };
    if (id) await db().from("geraet_vorlagen").update(zeile).eq("id", id);
    else await db().from("geraet_vorlagen").insert(zeile);
    neuAufbauen();
    return { status: "ok", meldung: id ? "Gespeichert. Schon angelegte Aufgaben an Geräten bleiben wie sie sind." : "Angelegt. Neue Geräte der Kategorien bekommen sie automatisch." };
  });
}

export async function vorlageLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    await db().from("geraet_vorlagen").delete().eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gelöscht. Aufgaben an Geräten bleiben." };
  });
}

const KONTO_SCHLUESSEL = [
  "kreditorSammel",
  "anlagenSonstige",
  "gwg",
  "sammelposten",
  "afa",
  "afaGwg",
  "afaSammelposten",
  "sofort",
  "wartung",
  "reparatur",
  "teile",
  "lizenz",
  "miete",
  "leasing",
  "versicherung",
  "sonstiges",
  "abgangRestbuchwert",
  "abgangErloes",
] as const;

export async function geraeteEinstellungenSpeichern(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const e = await einstellungen();
    const konten = { ...e.geraete.konten };
    for (const k of KONTO_SCHLUESSEL) {
      if (fd.has(k)) konten[k] = text(fd, k, 12).replace(/\D/g, "") || e.geraete.konten[k];
    }
    await einstellungenSpeichern("geraete", {
      unterweisung: fd.has("vorlaufTage") ? ja(fd, "unterweisung") : e.geraete.unterweisung,
      vorlaufTage: fd.has("vorlaufTage") ? (ganz(fd, "vorlaufTage", 1, 365) ?? 30) : e.geraete.vorlaufTage,
      konten,
    });
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}
