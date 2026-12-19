import { NextResponse } from "next/server";
import { KONFIGURIERT } from "@/lib/env";
import { fehlerMelden } from "@/lib/fehler";
import { webhookLesen } from "@/lib/services/zahlung";
import { zahlungsEreignis } from "@/lib/zahlung/daten";

/**
 * Webhook des Zahlungsanbieters (Stripe: „checkout.session.completed“, „checkout.session.expired“). Nur mit
 * gültiger Signatur. Bei einem Fehler 500, dann stellt Stripe erneut zu; doppelt gebucht wird nichts, weil
 * nur eine offene Zahlung auf „bezahlt“ wechselt.
 */
export async function POST(request: Request) {
  if (!KONFIGURIERT.zahlung) return new NextResponse("Zahlung ist nicht eingerichtet", { status: 503 });
  const roh = await request.text();
  const ereignis = webhookLesen(roh, request.headers.get("stripe-signature"));
  if (!ereignis) return new NextResponse("Signatur ungültig", { status: 401 });
  try {
    await zahlungsEreignis(ereignis);
    return NextResponse.json({ ok: true });
  } catch (fehler) {
    await fehlerMelden(fehler, "Zahlung (Webhook)");
    return new NextResponse("Fehler", { status: 500 });
  }
}
