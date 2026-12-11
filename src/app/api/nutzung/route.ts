import { after, type NextRequest, NextResponse } from "next/server";
import { aktuellerBenutzer } from "@/lib/auth";
import { nutzungAn, nutzungSpeichern, pseudonym } from "@/lib/nutzung/daten";
import { ereignisseAnnehmen } from "@/lib/nutzung/regeln";

/** Mehr schickt der Browser nie auf einmal (höchstens 50 Ereignisse); größer ist Unsinn oder Missbrauch. */
const HOECHSTENS_BYTES = 100_000;

/**
 * POST /api/nutzung: Ereignisse der Erfassung im Browser (`NutzungErfassen`), per sendBeacon. Nur mit Anmeldung;
 * Person und Rolle setzt der Server, nicht der Browser. Antwortet immer leer, damit die Erfassung im Browser nie
 * eine Fehlermeldung zeigt.
 */
export async function POST(request: NextRequest) {
  const leer = new NextResponse(null, { status: 204 });
  const text = await request.text();
  if (text.length > HOECHSTENS_BYTES) return leer;
  const [benutzer, an] = await Promise.all([aktuellerBenutzer(), nutzungAn()]);
  if (!benutzer?.rolle || !an) return leer;
  let roh: { ereignisse?: unknown; gesendet?: unknown };
  try {
    roh = JSON.parse(text);
  } catch {
    // Abgeschnittenes JSON (Seite mitten im Senden geschlossen): dann fehlt dieses Paket, mehr nicht.
    return leer;
  }
  const zeilen = ereignisseAnnehmen(roh?.ereignisse, { person: pseudonym(benutzer.id), rolle: benutzer.rolle }, Date.now(), roh?.gesendet);
  after(() => nutzungSpeichern(zeilen));
  return leer;
}
