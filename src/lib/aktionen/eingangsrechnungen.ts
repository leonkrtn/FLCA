"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { benutzerMitRecht } from "../auth";
import { melden } from "../ereignisse";
import { weich } from "../fehler";
import { type Ergebnis, sauber, text } from "../forms";
import { zahlAusText } from "../format";
import { erGleicheNummer, type ErGleicheNummer } from "../geraete/daten";
import { erSummen, KOSTENARTEN, type Kostenart } from "../geraete/regeln";
import { anhangKopieren, zugang } from "../mail/postfach";
import { amOrt } from "../ort";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { berlinDatum, istDatum, plusTage } from "../zeit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const neuAufbauen = () => revalidatePath("/", "layout");
const datumAus = (fd: FormData, n: string) => (istDatum(text(fd, n, 10)) ? text(fd, n, 10) : null);

type Roh = { bezeichnung?: unknown; netto?: unknown; mwst_satz?: unknown; kostenart?: unknown; geraet_id?: unknown; neu_name?: unknown; konto?: unknown };
type Position = { bezeichnung: string; netto_cent: number; mwst_satz: number; kostenart: Kostenart; geraet_id: string | null; neu: boolean; neu_name: string; konto: string; sortierung: number };

/** Positionen aus dem Editor (JSON). Leere Zeilen fallen weg; „neu“ als Gerät legt beim Speichern eines an. */
function positionenLesen(fd: FormData): Position[] {
  let roh: Roh[] = [];
  try {
    roh = JSON.parse(text(fd, "positionen", 200_000) || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(roh)) return [];
  // Nie still abschneiden, sonst stimmt die Summe nicht mit der Rechnung überein
  if (roh.length > 200) throw new Error("Mehr als 200 Positionen gehen nicht. Bitte Positionen zusammenfassen.");
  return roh
    .map((p, i) => {
      const netto = zahlAusText(String(p.netto ?? ""));
      const satz = Number(p.mwst_satz);
      const kostenart = String(p.kostenart ?? "") in KOSTENARTEN ? (String(p.kostenart) as Kostenart) : "sonstiges";
      const geraet = String(p.geraet_id ?? "");
      return {
        bezeichnung: sauber(String(p.bezeichnung ?? ""), 300),
        netto_cent: netto === null ? 0 : Math.round(netto * 100),
        mwst_satz: [0, 7, 19].includes(satz) ? satz : 19,
        kostenart,
        geraet_id: UUID.test(geraet) ? geraet : null,
        neu: geraet === "neu",
        neu_name: geraet === "neu" ? sauber(String(p.neu_name ?? ""), 120) : "",
        konto: String(p.konto ?? "").replace(/\D/g, "").slice(0, 12),
        sortierung: i,
      };
    })
    .filter((p) => p.bezeichnung || p.netto_cent);
}

/**
 * Speichert Kopf und Positionen (Positionen werden ersetzt). Eine Position „Anschaffung“ an einem Gerät ohne
 * Kaufpreis setzt dort Kaufpreis, Datum und Lieferant; eine Position mit „Neues Gerät“ legt es an.
 */
export async function eingangsrechnungSpeichern(id: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const positionen = positionenLesen(fd);
    if (!positionen.length) return { status: "fehler", meldung: "Bitte mindestens eine Position mit Betrag eintragen." };
    if (positionen.some((p) => p.neu && !p.neu_name)) return { status: "fehler", meldung: "Bitte für das neue Gerät einen Namen angeben." };
    const partner_id = UUID.test(text(fd, "partner_id", 40)) ? text(fd, "partner_id", 40) : null;
    const rechnungsdatum = datumAus(fd, "rechnungsdatum") ?? berlinDatum();
    const s = erSummen(positionen);
    const kopf = {
      partner_id,
      rechnungsnummer: text(fd, "rechnungsnummer", 80),
      rechnungsdatum,
      faellig_am: datumAus(fd, "faellig_am") ?? plusTage(rechnungsdatum, 14),
      pdf_pfad: /^eingang\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp|heic)$/.test(text(fd, "pdf_pfad", 300)) ? text(fd, "pdf_pfad", 300) : null,
      summe_netto_cent: s.netto,
      summe_steuer_cent: s.steuer,
      summe_brutto_cent: s.brutto,
      zahlungsart: (["bank", "bar", "lastschrift", "karte"] as const).find((z) => z === text(fd, "zahlungsart", 20)) ?? "bank",
      bezahlt_am: datumAus(fd, "bezahlt_am"),
      notiz: text(fd, "notiz", 4000),
      mail_id: UUID.test(text(fd, "mail_id", 40)) ? text(fd, "mail_id", 40) : null,
    };
    if (partner_id && kopf.rechnungsnummer) {
      // Dieselbe Rechnung zweimal erfasst? Lieber vorher fragen als doppelt an den Steuerberater.
      let q = db().from("eingangsrechnungen").select("id", { count: "exact", head: true }).eq("partner_id", partner_id).eq("rechnungsnummer", kopf.rechnungsnummer);
      if (id) q = q.neq("id", id);
      const { count } = await q;
      if (count && text(fd, "ueberbuchen", 3) !== "on") {
        return { status: "fehler", meldung: "Eine Rechnung mit dieser Nummer von diesem Partner ist schon erfasst.", daten: { warnungen: ["doppelt"] } };
      }
    }
    // Aus dem Postfach: Rechnung als PDF-Anhang der Mail, ohne eigenes Hochladen in den Speicher kopieren
    const mailNr = Number(text(fd, "mail_anhang", 4));
    if (!kopf.pdf_pfad && kopf.mail_id && Number.isInteger(mailNr) && text(fd, "mail_anhang", 4) !== "") {
      const kopie = await anhangKopieren(await zugang(b), kopf.mail_id, mailNr, { bucket: "geraete", pfad: (endung) => `eingang/${berlinDatum().slice(0, 7)}/${randomUUID()}.${endung}` });
      if (kopie) kopf.pdf_pfad = kopie.pfad;
    }
    const { data } = await db().rpc("eingangsrechnung_speichern", {
      p_id: id, p_kopf: kopf, p_positionen: positionen, p_von: b.id,
    });
    const { id: rid, nummer, alt, geraete } = data as {
      id: string; nummer: number; alt: string | null; geraete: Record<string, { id: string; inventarnummer: string }>;
    };
    // Speicher und Benachrichtigungen erst nach dem Commit. Kein erneutes Anlegen bei einem Folgefehler.
    if (alt && alt !== kopf.pdf_pfad) await weich(async () => {
      const { error } = await db().storage.from("geraete").remove([alt]);
      if (error) throw error;
    }, undefined, "Alten Rechnungsbeleg entfernen");
    if (!id) await weich(() => melden("eingangsrechnung.angelegt", {
      eingangsrechnung_id: rid, nummer, brutto_cent: s.brutto, partner_id,
    }), undefined, "Eingangsrechnung melden");
    for (const [name, g] of Object.entries(geraete)) {
      await weich(() => melden("geraet.angelegt", { geraet_id: g.id, inventarnummer: g.inventarnummer, name }), undefined, "Gerät melden");
    }
    neuAufbauen();
    if (!id) ziel = `/admin/eingangsrechnungen/${rid}`;
    return { status: "ok", meldung: "Gespeichert." };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

/**
 * Hinweis beim Eintippen der Rechnungsnummer: Ist dieselbe Nummer im Jahr des Rechnungsdatums schon erfasst
 * (von irgendeinem Partner)? Nur lesen, deshalb ohne `sicher()`; scheitert die Abfrage, fehlt nur der Hinweis.
 */
export async function erNummerPruefen(nummer: string, rechnungsdatum: string, ohneId: string | null): Promise<ErGleicheNummer[]> {
  await benutzerMitRecht("rechnungen");
  const datum = istDatum(String(rechnungsdatum ?? "")) ? String(rechnungsdatum) : berlinDatum();
  const id = UUID.test(String(ohneId ?? "")) ? String(ohneId) : null;
  return weich(() => erGleicheNummer(String(nummer ?? "").slice(0, 80), Number(datum.slice(0, 4)), id), [], "Eingangsrechnung: Nummer prüfen");
}

export async function eingangsrechnungBezahlt(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("rechnungen");
    const offen = text(fd, "offen", 3) === "1";
    const am = offen ? null : (datumAus(fd, "bezahlt_am") ?? berlinDatum());
    const zahlungsart = (["bank", "bar", "lastschrift", "karte"] as const).find((z) => z === text(fd, "zahlungsart", 20));
    await db().from("eingangsrechnungen").update({ bezahlt_am: am, ...(zahlungsart ? { zahlungsart } : {}) }).eq("id", id);
    await melden("eingangsrechnung.bezahlt", { eingangsrechnung_id: id, bezahlt_am: am, offen });
    neuAufbauen();
    return { status: "ok", meldung: offen ? "Wieder offen." : "Als bezahlt eingetragen." };
  });
}

export async function eingangsrechnungLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    await benutzerMitRecht("rechnungen");
    const { data } = await db().from("eingangsrechnungen").select("pdf_pfad").eq("id", id).maybeSingle();
    await db().from("eingangsrechnungen").delete().eq("id", id);
    if (data?.pdf_pfad) await db().storage.from("geraete").remove([data.pdf_pfad as string]);
    neuAufbauen();
    ziel = "/admin/eingangsrechnungen";
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}
