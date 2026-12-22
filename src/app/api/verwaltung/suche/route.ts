import { type NextRequest, NextResponse } from "next/server";
import { aktuellerBenutzer } from "@/lib/auth";
import { darf } from "@/lib/rollen";
import { ueberallSuchen } from "@/lib/suche/daten";

/**
 * POST /api/verwaltung/suche { q, ort }: Suche im Kopf der Verwaltung und in der Werkstatt-App (ort „app“), beim Tippen. POST statt GET, damit Namen und
 * Kennzeichen nicht in der Adresse und damit in Serverprotokollen stehen. Als Route statt Server Action, weil sich
 * eine überholte Anfrage so abbrechen lässt und Server Actions nacheinander laufen.
 */
export async function POST(request: NextRequest) {
  const b = await aktuellerBenutzer();
  // „termine“ hat jeder in der Verwaltung, Mitarbeiter der Team-App nicht
  if (!b || b.passwortWechseln || !darf(b.rolle, "termine")) return NextResponse.json({ gruppen: [] }, { status: 403 });
  const { q, ort } = (await request.json().catch(() => ({}))) as { q?: unknown; ort?: unknown };
  return NextResponse.json({ gruppen: typeof q === "string" ? await ueberallSuchen(b.rolle, q, ort === "app" ? "app" : "admin") : [] });
}
