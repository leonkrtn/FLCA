"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FREIGABE_WEGE } from "../auftrag-regeln";
import { benutzerMitRecht } from "../auth";
import { type Ergebnis, istEmail, text } from "../forms";
import { amOrt } from "../ort";
import { positionenAus } from "../rechnung/eingabe";
import { sicher } from "../sicher";
import { zusatzAbhaken, zusatzAnlegen, zusatzEntscheiden, zusatzLoeschen, zusatzSpeichern, zusatzVorlegen, zusatzZurueckziehen } from "../zusatz/daten";
import type { Ort } from "./belege";

/** Zusatzarbeiten am Werkstattauftrag. Verwaltung und Handy-App teilen sich diese Aktionen. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function neuLaden() {
  revalidatePath("/admin", "layout");
  revalidatePath("/app", "layout");
  revalidatePath("/team", "layout");
}

/** Neuer Entwurf, auf Wunsch aus einer Meldung der Werkstatt, danach direkt in den Editor. */
export async function zusatzAnlegenAktion(terminId: string, meldungId: string | null, ort: Ort, _v: Ergebnis): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    ziel = `/${ort}/termine/${terminId}/zusatz/${await zusatzAnlegen(terminId, meldungId, b.id)}`;
    neuLaden();
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

/** Speichern aus dem Beleg-Editor: Titel, Beschreibung, Fotos und Positionen. Mit weiter=zurueck danach zum Termin. */
export async function zusatzSpeichernAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(null, async () => {
    await benutzerMitRecht("termine");
    const titel = text(fd, "titel", 120);
    if (!titel) return { status: "fehler", meldung: "Bitte eintragen, was gemacht werden soll." };
    const roh = JSON.parse(String(fd.get("daten") ?? "{}")) as Record<string, unknown>;
    const fotos = fd.getAll("foto").map(String).filter((f) => UUID.test(f));
    const z = await zusatzSpeichern(id, { titel, beschreibung: text(fd, "beschreibung", 1500), positionen: positionenAus(roh.positionen), fotos });
    neuLaden();
    if (fd.get("weiter") === "zurueck") ziel = `/${fd.get("ort") === "app" ? "app" : "admin"}/termine/${z.termin_id}#zusatz`;
    return { status: "ok", meldung: "Gespeichert. Der Kunde sieht es erst, wenn du es ihm schickst." };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function zusatzLoeschenAktion(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("termine");
    await zusatzLoeschen(id);
    neuLaden();
    return { status: "ok", meldung: "Entwurf gelöscht." };
  });
}

/** An den Kunden: `weg=mail` mit Adresse, `weg=link` gibt nur den Link frei (danach per WhatsApp). */
export async function zusatzVorlegenAktion(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const mail = fd.get("weg") === "mail";
    const an = text(fd, "an", 160).toLowerCase();
    if (mail && !istEmail(an)) return { status: "fehler", meldung: "Bitte eine gültige E-Mail-Adresse angeben." };
    try {
      await zusatzVorlegen(terminId, mail ? an : null, b.id);
    } finally {
      // Auch wenn nur die Mail scheitert: freigeschaltet ist es dann schon.
      neuLaden();
    }
    return { status: "ok", meldung: mail ? `An ${an} gesendet. Der Kunde entscheidet über seinen Link.` : "Freigeschaltet. Jetzt den Link schicken." };
  });
}

export async function zusatzZurueckziehenAktion(id: string, ort: Ort, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const { terminId, neuId } = await zusatzZurueckziehen(id, fd.get("weiter") === "aendern", b.id);
    neuLaden();
    if (neuId) ziel = `/${ort}/termine/${terminId}/zusatz/${neuId}`;
    return { status: "ok", meldung: "Zurückgezogen. Der Kunde kann nicht mehr darüber entscheiden." };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

/** Antwort, die der Kunde am Telefon, per WhatsApp oder vor Ort gegeben hat. */
export async function zusatzAntwortAktion(terminId: string, id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const wie = text(fd, "wie", 60);
    if (!(FREIGABE_WEGE as readonly string[]).includes(wie)) return { status: "fehler", meldung: "Bitte wählen, wie der Kunde geantwortet hat." };
    const ja = fd.get("antwort") === "ja";
    await zusatzEntscheiden(terminId, { ja: ja ? [id] : [], nein: ja ? [] : [id], name: text(fd, "name", 120), wie, vonBenutzer: b.id });
    neuLaden();
    return { status: "ok", meldung: ja ? "Genehmigt und in den Auftrag übernommen." : "Als zurückgestellt eingetragen." };
  });
}

export async function zusatzAbhakenAktion(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("termine");
    await zusatzAbhaken(id, true);
    neuLaden();
    return { status: "ok", meldung: "Erledigt." };
  });
}
