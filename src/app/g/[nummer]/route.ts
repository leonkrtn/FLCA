import { type NextRequest, NextResponse } from "next/server";
import { aktuellerBenutzer } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { geraetPerNummer } from "@/lib/geraete/daten";
import { inventarAusText } from "@/lib/geraete/regeln";
import { darf } from "@/lib/rollen";

/**
 * Ziel des QR-Codes am Gerät (/g/INV-0007). Leitet je nach Rolle in die passende Ansicht: Inhaber und Büro am
 * Handy in die Werkstatt-App, am Rechner in die Verwaltung; Mitarbeiter in die Team-App (ohne Preise und Verträge).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ nummer: string }> }) {
  const { nummer } = await params;
  const zu = (pfad: string) => NextResponse.redirect(new URL(pfad, request.url));
  const b = await aktuellerBenutzer();
  if (!b) return zu(`/login?weiter=${encodeURIComponent(`/g/${nummer}`)}`);
  const verwaltung = darf(b.rolle, "geraete");
  const handy = /iPhone|iPad|Android|Mobile/i.test(request.headers.get("user-agent") ?? "");
  const basis = verwaltung ? (handy ? "/app/geraete" : "/admin/geraete") : darf(b.rolle, "werkstatt") ? "/team/geraete" : null;
  if (!basis) return zu("/login");
  const { module } = await einstellungen();
  if (!module.geraete) return zu(verwaltung ? "/app" : "/team");
  const nr = inventarAusText(nummer);
  const g = nr ? await geraetPerNummer(nr) : null;
  return zu(g ? `${basis}/${g.id}` : `${basis}?nicht=${encodeURIComponent(nummer.slice(0, 40))}`);
}
