import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { darf } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";

/**
 * Ein Dokument der Geräteverwaltung ausliefern (gleiche Adresse wie die App, damit „Teilen“ in der Web-App die
 * Datei laden kann). Wer Geräte verwaltet, sieht alles; die Werkstatt nur, was für das Team freigegeben ist.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Nicht gefunden", { status: 404 });
  const { data: d } = await db().from("geraet_dokumente").select("pfad, name, mime, fuer_team").eq("id", id).maybeSingle();
  if (!d || (!d.fuer_team && !darf(b.rolle, "geraete"))) return new NextResponse("Nicht gefunden", { status: 404 });
  const { data } = await db().storage.from("geraete").download(d.pfad as string);
  if (!data) return new NextResponse("Datei fehlt im Speicher", { status: 404 });
  const endung = (d.pfad as string).match(/\.\w+$/)?.[0] ?? "";
  const name = `${String(d.name || "Dokument").replace(/[^\wäöüÄÖÜß .-]+/g, "-").slice(0, 80)}${String(d.name).toLowerCase().endsWith(endung) ? "" : endung}`;
  return new NextResponse(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "content-type": (d.mime as string) || data.type || "application/octet-stream",
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, no-store",
    },
  });
}
