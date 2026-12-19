"use server";

import { revalidatePath } from "next/cache";
import { benutzerMitRecht } from "../auth";
import { type Ergebnis, ja, text, zahl } from "../forms";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { einloesungErledigen, TreueFehler } from "../treue/daten";

const UUID = /^[0-9a-f-]{36}$/;

function neu() {
  revalidatePath("/admin/praemien");
  revalidatePath("/konto", "layout");
}

/** Prämie anlegen (id null) oder ändern. Eingelöste behalten Name und Punkte von damals. */
export async function praemieSpeichern(id: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("kunden");
    const name = text(fd, "name", 80);
    const punkte = Math.round(zahl(fd, "punkte") ?? 0);
    if (!name) return { status: "fehler", meldung: "Bitte einen Namen angeben, z. B. Gratis Scheibenwäsche." };
    if (punkte < 1) return { status: "fehler", meldung: "Bitte die Punkte als ganze Zahl über 0 angeben." };
    const leistung = text(fd, "leistung_id", 40);
    const daten = {
      name,
      beschreibung: text(fd, "beschreibung", 300),
      punkte,
      leistung_id: UUID.test(leistung) ? leistung : null,
      sortierung: Math.round(zahl(fd, "sortierung") ?? 0),
      aktiv: id ? ja(fd, "aktiv") : true,
    };
    if (id) await db().from("praemien").update(daten).eq("id", id);
    else await db().from("praemien").insert(daten);
    neu();
    return { status: "ok", meldung: id ? "Gespeichert." : "Prämie angelegt." };
  });
}

export async function praemieLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("kunden");
    // Einlösungen bleiben (Name und Punkte stehen dort), der Verweis wird leer
    await db().from("praemien").delete().eq("id", id);
    neu();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

/** Ausgegeben oder storniert (Punkte zurück). Aus Prämienliste, Kundenakte und Termin. */
export async function einloesungBearbeiten(id: string, status: "eingeloest" | "storniert", _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("kunden");
    try {
      await einloesungErledigen(id, status, b.id);
    } catch (fehler) {
      if (fehler instanceof TreueFehler) return { status: "fehler", meldung: fehler.message };
      throw fehler;
    }
    neu();
    revalidatePath("/admin/kunden", "layout");
    revalidatePath("/admin/termine", "layout");
    return { status: "ok", meldung: status === "eingeloest" ? "Ausgegeben." : "Storniert, die Punkte sind zurück." };
  });
}
