import { type NextRequest, NextResponse } from "next/server";
import { aktuellerBenutzer } from "@/lib/auth";
import { darf } from "@/lib/rollen";
import { ueberallSuchen } from "@/lib/suche/daten";

/**
 * POST /api/verwaltung/suche { q }: Suche im Kopf der Verwaltung, beim Tippen. POST statt GET, damit Namen und
 * Kennzeichen nicht in der Adresse und damit in Serverprotokollen stehen. Als Route statt Server Action, weil sich
 * eine überholte Anfrage so abbrechen lässt und Server Actions nacheinander laufen.
 */
export async function POST(request: NextRequest) {
  const b = await aktuellerBenutzer();
  // „termine“ hat jeder in der Verwaltung, Mitarbeiter der Team-App nicht
  if (!b || b.passwortWechseln || !darf(b.rolle, "termine")) return NextResponse.json({ gruppen: [] }, { status: 403 });
  const { q } = (await request.json().catch(() => ({}))) as { q?: unknown };
  return NextResponse.json({ gruppen: typeof q === "string" ? await ueberallSuchen(b.rolle, q) : [] });
}
