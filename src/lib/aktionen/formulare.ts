"use server";

import { revalidatePath } from "next/cache";
import { benutzerMitRecht } from "../auth";
import { type Ergebnis, ja, text } from "../forms";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { formularAendern, formularAnlegen, formularLoeschen, formularTermin } from "../werkstatt";

/**
 * Formulare am Auftrag (Achsvermessung, AU, Fehlerspeicher …): fotografiert oder als PDF, aus Verwaltung,
 * Werkstatt-App und Team-App. Mitarbeiter nur an eigenen Aufträgen. „Für den Kunden“ zeigt es auf der
 * Terminseite und im Kundenkonto.
 */

async function darfAmAuftrag(terminId: string, b: { id: string; rolle: string | null }): Promise<boolean> {
  if (b.rolle !== "mitarbeiter") return true;
  const { data } = await db().from("termine").select("id").eq("id", terminId).eq("zugewiesen_an", b.id).maybeSingle();
  return Boolean(data);
}

function neu(terminId: string) {
  revalidatePath(`/admin/termine/${terminId}`);
  revalidatePath(`/app/termine/${terminId}`);
  revalidatePath(`/team/auftrag/${terminId}`);
}

export async function formularHinzufuegen(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!(await darfAmAuftrag(terminId, b))) return { status: "fehler", meldung: "Das ist nicht Ihr Auftrag." };
    const pfad = text(fd, "pfad", 120);
    const art = text(fd, "art", 60);
    if (!/^formulare\/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$/.test(pfad)) return { status: "fehler", meldung: "Bitte zuerst ein Foto oder PDF wählen." };
    if (!art) return { status: "fehler", meldung: "Bitte angeben, was es ist (z. B. Achsvermessung)." };
    // Nur Dateien, die wirklich angekommen sind
    const { data } = await db().storage.from("auftragsfotos").list("formulare", { search: pfad.slice("formulare/".length) });
    if (!data?.length) return { status: "fehler", meldung: "Die Datei ist nicht angekommen. Bitte noch einmal hochladen." };
    await formularAnlegen({ terminId, art, pfad, fuerKunde: ja(fd, "fuer_kunde"), von: b.id });
    neu(terminId);
    return { status: "ok", meldung: `${art} gespeichert.` };
  });
}

export async function formularSichtbar(id: string, an: boolean, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const f = await formularTermin(id);
    if (!f || !(await darfAmAuftrag(f.termin_id, b))) return { status: "fehler", meldung: "Nicht gefunden." };
    await formularAendern(id, an);
    neu(f.termin_id);
    return { status: "ok", meldung: an ? "Für den Kunden sichtbar." : "Nur intern." };
  });
}

export async function formularEntfernen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const f = await formularTermin(id);
    if (!f || !(await darfAmAuftrag(f.termin_id, b))) return { status: "fehler", meldung: "Nicht gefunden." };
    // Was der Kunde schon sehen konnte, verschwindet nicht still (Rechtliches: nie hart löschen, was er bekam)
    if (f.fuer_kunde) return { status: "fehler", meldung: "Der Kunde kann es schon sehen. Bitte erst auf „nur intern“ stellen, dann löschen." };
    await formularLoeschen(id);
    neu(f.termin_id);
    return { status: "ok", meldung: "Gelöscht." };
  });
}
