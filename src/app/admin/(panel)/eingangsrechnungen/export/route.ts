import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { eingangZip } from "@/lib/geraete/export";

export const maxDuration = 60;

/** GET /admin/eingangsrechnungen/export?monat=2026-11 → ZIP mit DATEV-Buchungsstapel und allen Belegen des Monats. */
export async function GET(request: NextRequest) {
  await benutzerMitRecht("rechnungen");
  const monat = request.nextUrl.searchParams.get("monat") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monat)) return new NextResponse("Monat fehlt (JJJJ-MM)", { status: 400 });
  const zip = await eingangZip(monat);
  return new NextResponse(new Uint8Array(zip), {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="Eingangsrechnungen-${monat}.zip"`, "cache-control": "no-store" },
  });
}
