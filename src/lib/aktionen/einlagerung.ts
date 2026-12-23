"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { benutzerMitRecht } from "../auth";
import { melden } from "../ereignisse";
import { centAus, type Ergebnis, ja, text, zahl } from "../forms";
import { amOrt } from "../ort";
import { sicher } from "../sicher";
import { db, DbFehler } from "../supabase/admin";
import { fahrzeugFindenOderAnlegen, kundeFindenOderAnlegen, kundeNurFuerAuftrag } from "../termine";
import { RAEDER, rdksAus } from "../einlagerung/rdks";
import { berlinDatum, istDatum } from "../zeit";

function daten(fd: FormData) {
  const profil = (n: string) => {
    const z = zahl(fd, n);
    return z === null ? null : Math.max(0, Math.min(z, 20));
  };
  return {
    lagerplatz: text(fd, "lagerplatz", 40),
    saison: ["sommer", "winter", "ganzjahr"].includes(text(fd, "saison")) ? text(fd, "saison") : "sommer",
    reifen_marke: text(fd, "reifen_marke", 80),
    reifengroesse: text(fd, "reifengroesse", 40),
    dot: text(fd, "dot", 40),
    mit_felgen: ja(fd, "mit_felgen"),
    anzahl: Math.round(zahl(fd, "anzahl") ?? 4),
    profil_vl: profil("profil_vl"),
    profil_vr: profil("profil_vr"),
    profil_hl: profil("profil_hl"),
    profil_hr: profil("profil_hr"),
    preis_cent: centAus(fd, "preis"),
    eingelagert_am: istDatum(text(fd, "eingelagert_am")) ? text(fd, "eingelagert_am") : berlinDatum(),
    notiz: text(fd, "notiz", 2000),
    // null = nicht angegeben (nur bei alten Einlagerungen erlaubt, neue prüft `einlagern`)
    rdks_vorhanden: text(fd, "rdks_vorhanden") === "ja" ? true : text(fd, "rdks_vorhanden") === "nein" ? false : null,
    rdks_typ: text(fd, "rdks_typ", 80),
    rdks: rdksAus(Object.fromEntries(RAEDER.map(([r]) => [r, { id: text(fd, `rdks_${r}_id`, 40), zustand: text(fd, `rdks_${r}_zustand`, 10) }]))),
  };
}

const FOTO = /^einlagerung\/[0-9a-f-]{36}\.(jpg|png|webp|heic|avif)$/;

/** Hochgeladene Fotos aus dem Formular, nur solche, die wirklich im Speicher liegen. */
async function fotosAus(fd: FormData): Promise<string[]> {
  const pfade = [...new Set(fd.getAll("foto").map(String))].filter((p) => FOTO.test(p)).slice(0, 12);
  const da = await Promise.all(
    pfade.map(async (p) => Boolean((await db().storage.from("auftragsfotos").list("einlagerung", { search: p.slice("einlagerung/".length) })).data?.length)),
  );
  return pfade.filter((_, i) => da[i]);
}

async function fotosAblegen(einlagerungId: string, pfade: string[], von: string) {
  if (pfade.length) await db().from("einlagerung_fotos").insert(pfade.map((pfad) => ({ einlagerung_id: einlagerungId, pfad, erstellt_von: von })));
}

export async function einlagern(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    const b = await benutzerMitRecht("einlagerung");
    const kz = text(fd, "kennzeichen", 16);
    if (!kz) return { status: "fehler", meldung: "Bitte das Kennzeichen angeben." };
    // Vorher ein Foto und die Angabe zu den Sensoren (Wunsch des Betreibers: Zustand beim Einlagern belegen)
    if (!["ja", "nein"].includes(text(fd, "rdks_vorhanden"))) return { status: "fehler", meldung: "Bitte angeben, ob Reifendrucksensoren (RDKS) verbaut sind." };
    const fotos = await fotosAus(fd);
    if (!fotos.length) return { status: "fehler", meldung: "Bitte vor dem Einlagern mindestens ein Foto der Räder aufnehmen." };
    const norm = kz.toUpperCase().replace(/[^A-ZÄÖÜ0-9]/g, "");
    let { data: fz } = await db().from("fahrzeuge").select("id, kunde_id").eq("kennzeichen_norm", norm).maybeSingle();
    if (!fz?.kunde_id) {
      const name = text(fd, "name", 120);
      if (!name) return { status: "fehler", meldung: "Das Kennzeichen ist neu. Bitte den Namen des Kunden angeben." };
      const kontakt = { name, telefon: text(fd, "telefon", 40), email: text(fd, "email", 160) };
      // Antwort auf „Als Kunde übernehmen?“: Nein = die Angaben gelten nur für diese Einlagerung
      const kundeId = text(fd, "kartei", 4) === "nein" ? await kundeNurFuerAuftrag(kontakt) : await kundeFindenOderAnlegen(kontakt);
      const fid = await fahrzeugFindenOderAnlegen(kz, kundeId);
      fz = { id: fid, kunde_id: kundeId };
    }
    const { data, error } = await db().from("einlagerungen").insert({ ...daten(fd), kunde_id: fz.kunde_id, fahrzeug_id: fz.id }).select("id, nummer").single();
    if (error) throw new DbFehler(error);
    await fotosAblegen(data.id, fotos, b.id);
    await melden("einlagerung.angelegt", { einlagerung_id: data.id, nummer: data.nummer, kennzeichen: kz });
    ziel = `/admin/einlagerung/${data.id}`;
    revalidatePath("/admin/einlagerung", "layout");
    revalidatePath("/app", "layout");
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function einlagerungSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("einlagerung");
    const { error } = await db().from("einlagerungen").update(daten(fd)).eq("id", id);
    if (error) throw new DbFehler(error);
    await fotosAblegen(id, await fotosAus(fd), b.id);
    revalidatePath(`/admin/einlagerung/${id}`);
    return { status: "ok", meldung: "Gespeichert." };
  });
}

export async function auslagern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("einlagerung");
    const am = istDatum(text(fd, "am")) ? text(fd, "am") : berlinDatum();
    await db().from("einlagerungen").update({ ausgelagert_am: am }).eq("id", id);
    await melden("einlagerung.ausgelagert", { einlagerung_id: id, am });
    revalidatePath("/admin/einlagerung", "layout");
    return { status: "ok", meldung: "Ausgelagert." };
  });
}

/** Foto einer Einlagerung löschen (Eintrag und Datei). */
export async function einlagerungFotoLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("einlagerung");
    const { data } = await db().from("einlagerung_fotos").delete().eq("id", id).select("pfad, einlagerung_id").maybeSingle();
    if (data?.pfad) await db().storage.from("auftragsfotos").remove([data.pfad as string]);
    if (data?.einlagerung_id) revalidatePath(`/admin/einlagerung/${data.einlagerung_id}`);
    return { status: "ok", meldung: "Foto gelöscht." };
  });
}
