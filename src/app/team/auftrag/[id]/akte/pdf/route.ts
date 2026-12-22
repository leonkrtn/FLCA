import { NextResponse } from "next/server";
import { einstellungen } from "@/lib/einstellungen";
import { historieAntwort, historiePdf } from "@/lib/fahrzeugakte/pdf";
import { akteZumAuftrag } from "@/lib/fahrzeugakte/team";

/** Fahrzeughistorie als PDF aus der Team-App, ohne Preise (die Rechte prüft `akteZumAuftrag`). */
export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await akteZumAuftrag((await params).id);
  if (!a) return new NextResponse("Nicht gefunden", { status: 404 });
  return historieAntwort(await historiePdf(a, (await einstellungen()).firma), a.fahrzeug.kennzeichen);
}
