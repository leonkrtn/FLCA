import "server-only";
import { randomInt } from "node:crypto";
import { einstellungen } from "../einstellungen";
import { melden } from "../ereignisse";
import { weich } from "../fehler";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { berlinDatum } from "../zeit";
import { besucheZaehlen, codeAus, naechsteStufe, punkteFuerBetrag, punkteStand, type Stufe, stufeFuer, treueHinweis } from "./regeln";

/**
 * Treueprogramm mit Datenbank. Regeln ohne Datenbank in regeln.ts. Es sammelt nur, wer ein Kundenkonto hat,
 * und nur ab `kunden.konto_seit` (Wunsch des Betreibers). Ist das Programm aus, ändert sich nichts mehr:
 * keine neuen Punkte, keine Rabatte, aber gesammelte Punkte bleiben stehen.
 */

export type TreueStand = {
  seit: string;
  besuche: number;
  stufe: Stufe | null;
  naechste: { stufe: Stufe; fehlen: number } | null;
  stufen: Stufe[];
  punkte: { stand: number; baldVerfallend: number; baldAm: string | null };
};

/** Stand eines Kunden mit Konto, sonst null (kein Konto, Programm aus oder Migration fehlt). */
export async function treueStand(kundeId: string | null | undefined): Promise<TreueStand | null> {
  if (!kundeId) return null;
  const e = await einstellungen();
  if (!e.treue.aktiv) return null;
  return weich(
    async () => {
      const { data: k } = await dbRoh().from("kunden").select("konto_seit").eq("id", kundeId).maybeSingle();
      const seit = (k?.konto_seit as string | null) ?? null;
      if (!seit) return null;
      const [{ data: termine }, { data: buchungen }] = await Promise.all([
        db().from("termine").select("status, beginn").eq("kunde_id", kundeId).in("status", ["erledigt", "nicht_erschienen"]).gte("beginn", seit),
        db().from("treue_buchungen").select("punkte, erstellt_am").eq("kunde_id", kundeId),
      ]);
      const besuche = besucheZaehlen((termine ?? []) as { status: string; beginn: string }[], seit);
      return {
        seit,
        besuche,
        stufe: stufeFuer(besuche, e.treue.stufen),
        naechste: naechsteStufe(besuche, e.treue.stufen),
        stufen: e.treue.stufen,
        punkte: punkteStand((buchungen ?? []) as { punkte: number; erstellt_am: string }[], berlinDatum(), e.treue.verfallJahre),
      };
    },
    null,
    "Treuestand laden",
  );
}

/** Rabatt der Stufe auf Arbeitslohn (Rechnung aus dem Termin), oder null. */
export async function treueRabatt(kundeId: string | null | undefined): Promise<{ prozent: number; stufe: string } | null> {
  const s = await treueStand(kundeId);
  return s?.stufe?.rabattProzent ? { prozent: s.stufe.rabattProzent, stufe: s.stufe.name } : null;
}

/** Muss dieser Kunde bei Online-Terminen eine Anzahlung leisten? Nein ab einer Stufe „ohne Anzahlung“. */
export async function ohneAnzahlung(kundeId: string | null | undefined): Promise<boolean> {
  return Boolean((await treueStand(kundeId))?.stufe?.ohneAnzahlung);
}

/**
 * Gleicht die Punkte einer Rechnung ab: bezahlt = Punkte aus dem Bruttobetrag, sonst (offen, storniert, Storno)
 * 0. Gebucht wird nur die Differenz, deshalb ist der Aufruf beliebig oft möglich (bezahlt, Zahlung zurück,
 * Storno, Korrektur). Zählt nur für Rechnungen, die nach dem Anlegen des Kontos gestellt wurden.
 */
export async function punkteAbgleichen(rechnungId: string): Promise<void> {
  const e = await einstellungen();
  if (!e.treue.aktiv) return;
  await weich(
    async () => {
      const { data: r } = await db()
        .from("rechnungen")
        .select("id, nummer, status, storno_zu, kunde_id, summe_brutto_cent, gestellt_am")
        .eq("id", rechnungId)
        .maybeSingle();
      if (!r?.kunde_id) return;
      const { data: k } = await dbRoh().from("kunden").select("konto_seit").eq("id", r.kunde_id).maybeSingle();
      const seit = k?.konto_seit as string | null;
      const zaehlt = Boolean(seit && r.gestellt_am && new Date(r.gestellt_am as string).getTime() >= new Date(seit).getTime());
      const ziel = zaehlt && r.status === "bezahlt" && !r.storno_zu ? punkteFuerBetrag(Number(r.summe_brutto_cent), e.treue.punkteJeEuro) : 0;
      const { data: bisher } = await db().from("treue_buchungen").select("punkte").eq("rechnung_id", rechnungId);
      const ist = (bisher ?? []).reduce((s, b) => s + Number(b.punkte), 0);
      const differenz = ziel - ist;
      if (!differenz) return;
      await db()
        .from("treue_buchungen")
        .insert({
          kunde_id: r.kunde_id,
          punkte: differenz,
          art: differenz > 0 ? "rechnung" : r.status === "storniert" ? "storno" : "korrektur",
          rechnung_id: rechnungId,
          text: differenz > 0 ? `Rechnung ${r.nummer}` : `Rechnung ${r.nummer} ${r.status === "storniert" ? "storniert" : "nicht mehr bezahlt"}`,
        });
      await melden("treue.punkte", { kunde_id: r.kunde_id, rechnung_id: rechnungId, punkte: differenz, art: differenz > 0 ? "rechnung" : "storno" });
    },
    undefined,
    "Treuepunkte abgleichen",
  );
}

/** Satz unten auf der Rechnung (beim Stellen festgehalten). Leer ohne Konto oder ohne Programm. */
export async function treueHinweisFuer(kundeId: string | null | undefined, bruttoCent: number): Promise<string> {
  const s = await treueStand(kundeId);
  if (!s) return "";
  const { treue } = await einstellungen();
  return treueHinweis({ punkte: punkteFuerBetrag(bruttoCent, treue.punkteJeEuro), stand: s.punkte.stand, stufe: s.stufe });
}

export type Praemie = { id: string; name: string; beschreibung: string; punkte: number; leistung_id: string | null; aktiv: boolean; sortierung: number };
export type Einloesung = { id: string; name: string; punkte: number; code: string; status: "offen" | "eingeloest" | "storniert"; erstellt_am: string; erledigt_am: string | null };

export async function praemienLaden(nurAktive = true): Promise<Praemie[]> {
  return weich(
    async () => {
      let q = db().from("praemien").select("*").order("sortierung").order("punkte");
      if (nurAktive) q = q.eq("aktiv", true);
      return ((await q).data ?? []) as Praemie[];
    },
    [],
    "Prämien laden",
  );
}

export async function einloesungenLaden(kundeId: string): Promise<Einloesung[]> {
  return weich(
    async () => ((await db().from("praemien_einloesungen").select("id, name, punkte, code, status, erstellt_am, erledigt_am").eq("kunde_id", kundeId).order("erstellt_am", { ascending: false }).limit(50)).data ?? []) as Einloesung[],
    [],
    "Einlösungen laden",
  );
}

export class TreueFehler extends Error {}

/**
 * Der Kunde löst im Konto Punkte gegen eine Prämie ein und bekommt einen Code für die Werkstatt. Zieht die
 * Punkte sofort ab; reicht der Stand nach dem Buchen nicht (zwei Klicks gleichzeitig), wird zurückgenommen.
 */
export async function praemieEinloesen(kundeId: string, praemieId: string): Promise<Einloesung> {
  const { data: p } = await db().from("praemien").select("*").eq("id", praemieId).eq("aktiv", true).maybeSingle();
  if (!p) throw new TreueFehler("Diese Prämie gibt es nicht mehr.");
  const stand = await treueStand(kundeId);
  if (!stand) throw new TreueFehler("Das Treueprogramm ist gerade nicht verfügbar.");
  if (stand.punkte.stand < p.punkte) throw new TreueFehler(`Dafür fehlen Ihnen noch ${p.punkte - stand.punkte.stand} Punkte.`);
  let einloesung: Einloesung | null = null;
  for (let versuch = 0; versuch < 5 && !einloesung; versuch++) {
    const code = codeAus(Array.from({ length: 6 }, () => randomInt(0, 1000)));
    const { data, error } = await dbRoh()
      .from("praemien_einloesungen")
      .insert({ kunde_id: kundeId, praemie_id: p.id, name: p.name, punkte: p.punkte, code })
      .select("id, name, punkte, code, status, erstellt_am, erledigt_am")
      .single();
    if (!error) einloesung = data as Einloesung;
    else if (error.code !== "23505") throw new DbFehler(error, { tabelle: "praemien_einloesungen" });
  }
  if (!einloesung) throw new Error("Kein freier Code gefunden.");
  await db().from("treue_buchungen").insert({ kunde_id: kundeId, punkte: -p.punkte, art: "einloesung", einloesung_id: einloesung.id, text: p.name });
  const danach = await treueStand(kundeId);
  if (danach && danach.punkte.stand < 0) {
    await db().from("treue_buchungen").delete().eq("einloesung_id", einloesung.id);
    await db().from("praemien_einloesungen").delete().eq("id", einloesung.id);
    throw new TreueFehler("Ihr Punktestand reicht dafür nicht mehr.");
  }
  await melden("praemie.eingeloest", { kunde_id: kundeId, name: p.name, punkte: p.punkte, code: einloesung.code });
  return einloesung;
}

/** Werkstatt: Prämie ausgegeben, oder storniert (Punkte kommen zurück). */
export async function einloesungErledigen(id: string, status: "eingeloest" | "storniert", vonBenutzer: string): Promise<void> {
  const { data } = await db()
    .from("praemien_einloesungen")
    .update({ status, erledigt_von: vonBenutzer, erledigt_am: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "offen")
    .select("id, kunde_id, name, punkte");
  const e = data?.[0];
  if (!e) throw new TreueFehler("Diese Prämie wurde schon bearbeitet.");
  if (status === "storniert") {
    await db().from("treue_buchungen").insert({ kunde_id: e.kunde_id, punkte: e.punkte, art: "rueckgabe", einloesung_id: e.id, text: `${e.name} storniert`, erstellt_von: vonBenutzer });
  }
  await melden("praemie.erledigt", { kunde_id: e.kunde_id, name: e.name, status });
}

/** Offene Prämien eines Kunden (Kundenakte, Termin). */
export async function offeneEinloesungen(kundeId: string | null | undefined): Promise<Einloesung[]> {
  if (!kundeId) return [];
  return (await einloesungenLaden(kundeId)).filter((x) => x.status === "offen");
}

/** Punkteverlauf fürs Konto. */
export async function punkteVerlauf(kundeId: string): Promise<{ punkte: number; art: string; text: string; erstellt_am: string }[]> {
  return weich(
    async () => ((await db().from("treue_buchungen").select("punkte, art, text, erstellt_am").eq("kunde_id", kundeId).order("erstellt_am", { ascending: false }).limit(100)).data ?? []) as { punkte: number; art: string; text: string; erstellt_am: string }[],
    [],
    "Punkteverlauf laden",
  );
}

/** Alle offenen Prämien (Verwaltung → Prämien), mit Kunde. */
export async function alleOffenenEinloesungen(): Promise<(Einloesung & { kunde: { id: string; name: string } | null })[]> {
  return weich(
    async () =>
      ((
        await db()
          .from("praemien_einloesungen")
          .select("id, name, punkte, code, status, erstellt_am, erledigt_am, kunde:kunden(id, name)")
          .eq("status", "offen")
          .order("erstellt_am", { ascending: false })
          .limit(200)
      ).data ?? []) as unknown as (Einloesung & { kunde: { id: string; name: string } | null })[],
    [],
    "Offene Prämien laden",
  );
}
