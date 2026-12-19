import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { dateiAntwort } from "@/lib/konto/datei-antwort";
import { db } from "@/lib/supabase/admin";
import { formularTermin } from "@/lib/werkstatt";

/** Formular am Auftrag für Verwaltung, Werkstatt- und Team-App (Mitarbeiter nur an eigenen Aufträgen). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  const f = /^[0-9a-f-]{36}$/.test(id) ? await formularTermin(id) : null;
  if (!f) return new NextResponse("Nicht gefunden", { status: 404 });
  if (b.rolle === "mitarbeiter") {
    const { data } = await db().from("termine").select("id").eq("id", f.termin_id).eq("zugewiesen_an", b.id).maybeSingle();
    if (!data) return new NextResponse("Nicht gefunden", { status: 404 });
  }
  const { data } = await db().storage.from("auftragsfotos").download(f.pfad);
  return data ? dateiAntwort({ daten: data, art: f.art }) : new NextResponse("Datei fehlt", { status: 404 });
}
