import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { einstellungen } from "./einstellungen";
import { ENV } from "./env";
import { melden } from "./ereignisse";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "./email/texte";
import { mail } from "./email/vorlagen";
import { fehlerMelden, weich } from "./fehler";
import { kennzeichen as kennzeichenFormat } from "./format";
import { mailer } from "./services/email";
import { db } from "./supabase/admin";
import { vollstaendig } from "./fahrzeug-daten";

/**
 * Fahrzeugschein (Zulassungsbescheinigung Teil I) als Foto oder PDF im privaten Speicher „fahrzeugscheine“.
 *
 * Hochgeladen wird direkt vom Browser in `eingang/` (Website, Kundenkonto, Link aus der Mail, KV- und
 * Terminlink); erst `scheinAblegen` hängt die Datei an das Fahrzeug und verschiebt sie nach `fahrzeug/`.
 * Was in `eingang/` liegen bleibt (Formular nicht abgeschickt), räumt der Takt nach einem Tag weg.
 *
 * Datenschutz: Der Schein enthält Halterdaten. Er bleibt nur, bis das Büro die Angaben übertragen hat
 * („Übernommen, Schein löschen“ in der Kundenakte), spätestens `AUFBEWAHRUNG_TAGE` nach dem Hochladen.
 */

export const AUFBEWAHRUNG_TAGE = 90;
export const SCHEIN_TYPEN: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};
export const SCHEIN_MAX_BYTES = 15 * 1024 * 1024;
const EINGANG = /^eingang\/[0-9a-f-]{36}\.(pdf|jpg|png|webp|heic)$/;

/** Signierte Upload-Adresse in den Eingang. Das Limit gegen Missbrauch prüft der Aufrufer. */
export async function scheinUploadAdresse(typ: string, groesse: number): Promise<{ ok: true; pfad: string; url: string } | { ok: false; meldung: string }> {
  const endung = SCHEIN_TYPEN[typ];
  if (!endung) return { ok: false, meldung: "Bitte ein Foto (JPG, PNG, HEIC) oder eine PDF-Datei wählen." };
  if (groesse > SCHEIN_MAX_BYTES) return { ok: false, meldung: "Die Datei ist größer als 15 MB." };
  const pfad = `eingang/${randomUUID()}.${endung}`;
  const { data, error } = await db().storage.from("fahrzeugscheine").createSignedUploadUrl(pfad);
  if (error || !data) return { ok: false, meldung: "Der Upload konnte nicht vorbereitet werden." };
  return { ok: true, pfad, url: data.signedUrl };
}

/** Gibt es diese Datei wirklich im Eingang? Nur dann darf ein Formular sie einem Fahrzeug zuordnen. */
export async function scheinImEingang(pfad: string): Promise<boolean> {
  if (!EINGANG.test(pfad)) return false;
  const { data } = await db().storage.from("fahrzeugscheine").list("eingang", { search: pfad.slice(8) });
  return Boolean(data?.length);
}

async function entfernen(pfade: string[]) {
  const { error } = await db().storage.from("fahrzeugscheine").remove(pfade);
  if (error) throw error;
}

/**
 * Hängt einen hochgeladenen Schein an das Fahrzeug (ein älterer wird ersetzt). Hat das Fahrzeug schon alle
 * Angaben, braucht es den Schein nicht: dann wird er gleich wieder gelöscht.
 */
export async function scheinAblegen(fahrzeugId: string, pfad: string, quelle: "anfrage" | "konto" | "link" | "kostenvoranschlag" | "auftrag", brauchtIhn = true): Promise<boolean> {
  if (!(await scheinImEingang(pfad))) return false;
  if (!brauchtIhn) {
    await entfernen([pfad]);
    return false;
  }
  const ziel = `fahrzeug/${pfad.slice(8)}`;
  const { error } = await db().storage.from("fahrzeugscheine").move(pfad, ziel);
  if (error) {
    await fehlerMelden(error, "Fahrzeugschein ablegen");
    return false;
  }
  const { data: alt } = await db().from("fahrzeuge").select("schein_pfad").eq("id", fahrzeugId).maybeSingle();
  await db().from("fahrzeuge").update({ schein_pfad: ziel, schein_am: new Date().toISOString(), schein_token: null }).eq("id", fahrzeugId);
  if (alt?.schein_pfad && alt.schein_pfad !== ziel) await weich(() => entfernen([alt.schein_pfad as string]), undefined, "Ersetzten Fahrzeugschein löschen");
  await melden("fahrzeugschein.hochgeladen", { fahrzeug_id: fahrzeugId, quelle });
  return true;
}

/**
 * Braucht diese Online-Anfrage einen Fahrzeugschein? Ja, wenn die Pflicht eingeschaltet ist, außer der Kunde ist
 * angemeldet und hat ein eigenes Fahrzeug mit allen Angaben gewählt (Wunsch des Betreibers: Bestandskunde =
 * Fahrzeug mit Daten bekannt).
 */
export async function scheinNoetig(kontoKundeId: string | undefined, fahrzeugId: string | undefined): Promise<boolean> {
  if (!(await einstellungen()).buchung.scheinPflicht) return false;
  if (!kontoKundeId || !fahrzeugId) return true;
  const { data: f } = await db().from("fahrzeuge").select("fin, hsn, tsn, motorcode").eq("id", fahrzeugId).eq("kunde_id", kontoKundeId).maybeSingle();
  return !vollstaendig(f);
}

type FahrzeugBezug = { id?: string | null; kennzeichen?: string | null };

/** Fahrzeug über die Id oder (Kostenvoranschlag: nur Kennzeichen im Beleg) über das Kennzeichen. */
async function fahrzeugFinden(f: FahrzeugBezug) {
  const felder = "id, fin, hsn, tsn, motorcode, schein_pfad";
  if (f.id) return (await db().from("fahrzeuge").select(felder).eq("id", f.id).maybeSingle()).data;
  const norm = kennzeichenFormat(f.kennzeichen ?? "").replace(/[^A-ZÄÖÜ0-9]/g, "");
  if (!norm) return null;
  return (await db().from("fahrzeuge").select(felder).eq("kennzeichen_norm", norm).maybeSingle()).data;
}

/**
 * Online beauftragen (KV-Link, Terminlink): Schein nötig, wenn die Pflicht an ist und am Fahrzeug Angaben
 * fehlen. Liegt schon ein hochgeladener Schein, fragt niemand ein zweites Mal.
 */
export async function scheinFuerAuftragNoetig(f: FahrzeugBezug): Promise<boolean> {
  if (!(await einstellungen()).buchung.scheinPflicht) return false;
  const da = await fahrzeugFinden(f);
  if (da?.schein_pfad) return false;
  return !vollstaendig(da);
}

/** Schein nach dem Beauftragen ans Fahrzeug hängen (das Fahrzeug kann dabei erst entstanden sein). */
export async function scheinZumFahrzeug(f: FahrzeugBezug, pfad: string, quelle: "kostenvoranschlag" | "auftrag"): Promise<void> {
  const da = await fahrzeugFinden(f);
  if (da) await scheinAblegen(da.id as string, pfad, quelle, !vollstaendig(da));
}

/** Angaben übertragen: Schein löschen (Knopf in der Kundenakte). */
export async function scheinLoeschen(fahrzeugId: string): Promise<void> {
  const { data } = await db().from("fahrzeuge").select("schein_pfad").eq("id", fahrzeugId).maybeSingle();
  if (data?.schein_pfad) await scheinEntfernen(fahrzeugId, data.schein_pfad as string);
}

async function scheinEntfernen(fahrzeugId: string, pfad: string) {
  await entfernen([pfad]);
  // Während des Löschens könnte ein neuer Schein am Fahrzeug hinterlegt worden sein.
  await db().from("fahrzeuge").update({ schein_pfad: null, schein_am: null }).eq("id", fahrzeugId).eq("schein_pfad", pfad);
}

/** Für den Takt: Scheine nach der Aufbewahrungsfrist und liegengebliebene Uploads aus dem Eingang löschen. */
export async function scheineAufraeumen(): Promise<number> {
  const grenze = new Date(Date.now() - AUFBEWAHRUNG_TAGE * 86400000).toISOString();
  const { data: alt } = await db().from("fahrzeuge").select("id, schein_pfad").not("schein_pfad", "is", null).lt("schein_am", grenze).limit(200);
  let geloescht = 0;
  for (const f of alt ?? []) {
    try {
      await scheinEntfernen(f.id, f.schein_pfad);
      geloescht++;
    } catch (error) {
      await fehlerMelden(error, "Fahrzeugschein löschen");
    }
  }
  const { data: reste } = await db().from("schein_loeschliste").select("pfad").limit(200);
  const pfade = (reste ?? []).map((r) => r.pfad as string);
  if (pfade.length) {
    await entfernen(pfade);
    await db().from("schein_loeschliste").delete().in("pfad", pfade);
  }
  const { data: eingang, error } = await db().storage.from("fahrzeugscheine").list("eingang", { limit: 500, sortBy: { column: "created_at", order: "asc" } });
  if (error) throw error;
  const tag = Date.now() - 86400000;
  const weg = (eingang ?? []).filter((d) => d.created_at && new Date(d.created_at).getTime() < tag).map((d) => `eingang/${d.name}`);
  if (weg.length) await entfernen(weg);
  return geloescht + weg.length;
}

/**
 * Bitte um den Fahrzeugschein per Mail, mit Link zum Hochladen (`/fahrzeugschein/<token>`). Nur per Knopf
 * im Büro, nie automatisch (Wunsch des Betreibers).
 */
export async function scheinAnfordern(fahrzeugId: string): Promise<{ gesendet: boolean; meldung: string }> {
  const { data: f } = await db().from("fahrzeuge").select("id, kennzeichen, marke_modell, schein_token, kunde:kunden(name, email)").eq("id", fahrzeugId).maybeSingle();
  const kunde = f?.kunde as unknown as { name: string; email: string } | null;
  if (!f) return { gesendet: false, meldung: "Fahrzeug nicht gefunden." };
  if (!kunde?.email) return { gesendet: false, meldung: "Beim Kunden ist keine E-Mail-Adresse eingetragen." };
  const token = (f.schein_token as string | null) ?? randomBytes(32).toString("hex");
  await db().from("fahrzeuge").update({ schein_token: token, schein_angefragt_am: new Date().toISOString() }).eq("id", fahrzeugId);
  const e = await einstellungen();
  const fz = { kennzeichen: f.kennzeichen as string, marke_modell: f.marke_modell as string };
  const m = mailTexte(e, "fahrzeugschein_anfrage", { name: kunde.name, fahrzeug: fahrzeugAngabe(fz), fuer_fahrzeug: fuerFahrzeug(fz) });
  const { text, html } = await mail(e.firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "link", text: "Sie können [den Fahrzeugschein hier hochladen].", url: `${ENV.siteUrl}/fahrzeugschein/${token}` },
      { art: "absatz", text: m.schluss },
    ],
  });
  const r = await mailer().senden({ an: kunde.email, betreff: m.betreff, text, html, antwortAn: e.firma.email });
  if (!r.ok) return { gesendet: false, meldung: `Die Mail konnte nicht gesendet werden: ${r.fehler}` };
  return { gesendet: true, meldung: `Bitte um den Fahrzeugschein an ${kunde.email} gesendet.` };
}

/** Kurzlebiger Link zum Ansehen (Verwaltung, Route /admin/kunden/fahrzeugschein/[id]). */
export async function scheinHerunterladen(fahrzeugId: string): Promise<{ daten: Blob; pfad: string } | null> {
  const { data: f } = await db().from("fahrzeuge").select("schein_pfad").eq("id", fahrzeugId).maybeSingle();
  if (!f?.schein_pfad) return null;
  const { data } = await db().storage.from("fahrzeugscheine").download(f.schein_pfad as string);
  return data ? { daten: data, pfad: f.schein_pfad as string } : null;
}
