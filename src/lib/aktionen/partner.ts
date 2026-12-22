"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { benutzerMitRecht } from "../auth";
import { melden } from "../ereignisse";
import { type Ergebnis, istEmail, ja, text } from "../forms";
import { PARTNER_ROLLEN } from "../geraete/regeln";
import { amOrt } from "../ort";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";

const neuAufbauen = () => revalidatePath("/", "layout");

function daten(fd: FormData) {
  const email = text(fd, "email", 160).toLowerCase();
  const website = text(fd, "website", 200);
  return {
    name: text(fd, "name", 160),
    rollen: [...new Set(fd.getAll("rollen").map(String))].filter((r) => r in PARTNER_ROLLEN),
    strasse: text(fd, "strasse", 160),
    plz: text(fd, "plz", 10),
    ort: text(fd, "ort", 80),
    telefon: text(fd, "telefon", 40),
    hotline: text(fd, "hotline", 40),
    email,
    website: website && !/^https?:\/\//.test(website) ? `https://${website}` : website,
    mail_domain: text(fd, "mail_domain", 120).toLowerCase().replace(/^@/, "").replace(/[^a-z0-9.-]/g, ""),
    kundennummer: text(fd, "kundennummer", 60),
    ust_id: text(fd, "ust_id", 30).toUpperCase().replace(/\s/g, ""),
    iban: text(fd, "iban", 40).toUpperCase().replace(/\s/g, ""),
    kreditor_nr: text(fd, "kreditor_nr", 12).replace(/\D/g, ""),
    notiz: text(fd, "notiz", 4000),
  };
}

export async function partnerAnlegen(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const d = daten(fd);
    if (!d.name) return { status: "fehler", meldung: "Bitte den Namen der Firma angeben." };
    if (d.email && !istEmail(d.email)) return { status: "fehler", meldung: "Die E-Mail-Adresse sieht nicht richtig aus." };
    const { data } = await db().from("partner").insert(d).select("id").single();
    await melden("partner.angelegt", { partner_id: data!.id, name: d.name, rollen: d.rollen });
    neuAufbauen();
    // Aus einem anderen Formular (Gerät, Eingangsrechnung) angelegt: dorthin zurück
    const zurueck = text(fd, "zurueck", 300);
    ziel = zurueck.startsWith("/admin/") ? zurueck : `/admin/partner/${data!.id}`;
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function partnerSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const d = daten(fd);
    if (!d.name) return { status: "fehler", meldung: "Bitte den Namen der Firma angeben." };
    if (d.email && !istEmail(d.email)) return { status: "fehler", meldung: "Die E-Mail-Adresse sieht nicht richtig aus." };
    await db().from("partner").update({ ...d, aktiv: ja(fd, "aktiv") }).eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/** Löschen nur ohne Eingangsrechnungen (Belege bleiben mit ihrem Lieferanten); sonst auf „inaktiv“. */
export async function partnerLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const { count } = await db().from("eingangsrechnungen").select("id", { count: "exact", head: true }).eq("partner_id", id);
    if (count) return { status: "fehler", meldung: `Es gibt ${count} ${count === 1 ? "Eingangsrechnung" : "Eingangsrechnungen"} von diesem Partner. Bitte stattdessen auf „nicht mehr aktiv“ stellen.` };
    const { data: d } = await db().from("geraet_dokumente").select("pfad").eq("partner_id", id);
    await db().from("partner").delete().eq("id", id);
    const pfade = (d ?? []).map((x) => x.pfad as string);
    if (pfade.length) await db().storage.from("geraete").remove(pfade);
    neuAufbauen();
    ziel = "/admin/partner";
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function kontaktSpeichern(partnerId: string, kontaktId: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    const email = text(fd, "email", 160).toLowerCase();
    if (email && !istEmail(email)) return { status: "fehler", meldung: "Die E-Mail-Adresse sieht nicht richtig aus." };
    const zeile = { name: text(fd, "name", 120), funktion: text(fd, "funktion", 120), telefon: text(fd, "telefon", 40), email, notiz: text(fd, "notiz", 1000) };
    if (!zeile.name && !zeile.telefon && !zeile.email) return { status: "fehler", meldung: "Bitte mindestens Name, Telefon oder E-Mail angeben." };
    if (kontaktId) await db().from("partner_kontakte").update(zeile).eq("id", kontaktId).eq("partner_id", partnerId);
    else await db().from("partner_kontakte").insert({ ...zeile, partner_id: partnerId });
    neuAufbauen();
    return { status: "ok", meldung: kontaktId ? "Gespeichert." : "Hinzugefügt." };
  });
}

export async function kontaktLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("geraete");
    await db().from("partner_kontakte").delete().eq("id", id);
    neuAufbauen();
    return { status: "ok", meldung: "Entfernt." };
  });
}
