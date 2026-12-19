import { type NextRequest, NextResponse } from "next/server";
import { KONFIGURIERT } from "@/lib/env";
import { db } from "@/lib/supabase/admin";
import { aktuellesKonto } from "@/lib/konto/sitzung";
import { kvPerToken } from "@/lib/rechnung/kostenvoranschlaege";
import { bedarfAusPositionen, freieTermine, gesamtDauer, istGeplant, leistungIdsVon, MAX_LEISTUNGEN, terminLaden, terminLeistungen } from "@/lib/termine";
import { istDatum } from "@/lib/zeit";

/**
 * GET /api/termine/frei?leistung=<slug|id>[,<slug|id>…]&von=YYYY-MM-DD&tage=14 – freie Startzeiten je Tag.
 * Mehrere Leistungen werden nacheinander erledigt, gesucht wird also ein Zeitraum für die Summe der Dauern.
 * Mit ?kv=<Token> statt ?leistung: freie Zeiten für einen angenommenen Kostenvoranschlag (Kundenlink).
 * Mit ?termin=<id>: freie Zeiten zum Verschieben eines eigenen Termins im Kundenkonto (nur angemeldet).
 */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const von = p.get("von") ?? "";
  const tage = Math.min(Math.max(Number(p.get("tage")) || 14, 1), 31);
  const schluessel = p.get("leistung") ?? "";
  const kvToken = p.get("kv") ?? "";
  const terminId = p.get("termin") ?? "";
  if (!istDatum(von) || (!schluessel && !kvToken && !terminId)) return NextResponse.json({ fehler: "Parameter fehlen" }, { status: 400 });
  if (!KONFIGURIERT.supabaseAdmin) return NextResponse.json({ tage: [] });

  if (terminId) {
    const konto = await aktuellesKonto();
    const t = konto && /^[0-9a-f-]{36}$/.test(terminId) ? await terminLaden(terminId) : null;
    if (!t || !konto || t.kunde?.id !== konto.kunde.id || !istGeplant(t)) return NextResponse.json({ fehler: "Nicht gefunden" }, { status: 404 });
    const leistungen = await terminLeistungen(leistungIdsVon(t));
    // Ohne Leistungen aus der Preisliste zählt die bisherige Dauer des Termins
    const dauer = leistungen.length ? gesamtDauer(leistungen) : Math.round((new Date(t.ende).getTime() - new Date(t.beginn).getTime()) / 60000);
    return NextResponse.json({ tage: await freieTermine({ dauer_min: dauer, ids: leistungen.map((l) => l.id) }, von, tage) }, { headers: { "cache-control": "no-store" } });
  }

  if (kvToken) {
    const kv = await kvPerToken(kvToken);
    // Seit „auftrag_ohne_termin“ hängt jeder angenommene KV an einer Terminzeile: Wartet sie ohne Zeit
    // („ungeplant“), wählt der Kunde hier ihren Termin. Gleiche Regel wie kvTerminAnfragen und die Seite /k/<token>.
    const { data: amTermin } = kv?.termin_id ? await db().from("termine").select("status").eq("id", kv.termin_id).maybeSingle() : { data: null };
    if (!kv || kv.status !== "angenommen" || (amTermin && amTermin.status !== "ungeplant")) return NextResponse.json({ fehler: "Nicht buchbar" }, { status: 404 });
    const { bedarf } = await bedarfAusPositionen(kv.positionen.map((x) => x.artikel_id));
    return NextResponse.json({ tage: await freieTermine(bedarf, von, tage) }, { headers: { "cache-control": "no-store" } });
  }

  const auswahl = [...new Set(schluessel.split(",").map((x) => x.trim()).filter(Boolean))].slice(0, MAX_LEISTUNGEN + 1);
  if (auswahl.length > MAX_LEISTUNGEN) return NextResponse.json({ fehler: `Höchstens ${MAX_LEISTUNGEN} Leistungen` }, { status: 400 });
  const spalte = auswahl.every((x) => /^[0-9a-f-]{36}$/.test(x)) ? "id" : "slug";
  const { data } = await db().from("leistungen").select("id, dauer_min, online_anfragbar").in(spalte, auswahl).eq("sichtbar", true);
  const gefunden = data ?? [];
  if (gefunden.length !== auswahl.length || gefunden.some((l) => !l.online_anfragbar)) {
    return NextResponse.json({ fehler: "Leistung nicht buchbar" }, { status: 404 });
  }

  const ergebnis = await freieTermine({ dauer_min: gesamtDauer(gefunden), ids: gefunden.map((l) => l.id as string) }, von, tage);
  return NextResponse.json({ tage: ergebnis }, { headers: { "cache-control": "no-store" } });
}
