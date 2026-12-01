import { type NextRequest, NextResponse } from "next/server";
import { druckLaden } from "@/lib/ablauf/daten";
import { aktuellerBenutzer } from "@/lib/auth";
import { darf } from "@/lib/rollen";

/**
 * Ziel des QR-Codes auf einem ausgedruckten Ablaufplan (/ap/<druck>/<seite>). Mit der Handykamera gescannt führt
 * er zum Plan: Inhaber und Büro am Handy in die Werkstatt-App, am Rechner in die Verwaltung, Mitarbeiter in die Team-App (dort prüft die Seite den Zugriff).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ druck: string; seite: string }> }) {
  const { druck, seite } = await params;
  const zu = (pfad: string) => NextResponse.redirect(new URL(pfad, request.url));
  const b = await aktuellerBenutzer();
  if (!b) return zu(`/login?weiter=${encodeURIComponent(`/ap/${druck}/${seite}`)}`);
  const d = await druckLaden(druck);
  const buero = darf(b.rolle, "termine");
  // Am Handy in die Werkstatt-App: Dort wird das Blatt auch eingescannt
  const basis = /iPhone|iPad|Android|Mobile/i.test(request.headers.get("user-agent") ?? "") ? "/app" : "/admin";
  if (!d) return zu(buero ? `${basis}/ablaufplaene` : "/team");
  return zu(buero ? `${basis}/ablaufplaene/${d.plan_id}` : `/team/ablauf/${d.plan_id}`);
}
