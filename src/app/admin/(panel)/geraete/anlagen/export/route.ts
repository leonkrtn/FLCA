import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { afaStapel, anlagenspiegelCsv } from "@/lib/geraete/export";
import { anlagenspiegelPdf } from "@/lib/geraete/pdf";

export const maxDuration = 60;

/** GET /admin/geraete/anlagen/export?jahr=2026&format=pdf|csv|datev */
export async function GET(request: NextRequest) {
  await benutzerMitRecht("geraete");
  const jahr = Number(request.nextUrl.searchParams.get("jahr"));
  if (!Number.isInteger(jahr) || jahr < 1990 || jahr > 2200) return new NextResponse("Jahr fehlt", { status: 400 });
  const format = request.nextUrl.searchParams.get("format");
  if (format === "pdf") {
    return new NextResponse(new Uint8Array(await anlagenspiegelPdf(jahr)), {
      headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Anlagenspiegel-${jahr}.pdf"`, "cache-control": "no-store" },
    });
  }
  if (format === "csv") {
    return new NextResponse(await anlagenspiegelCsv(jahr), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="Anlagenspiegel-${jahr}.csv"`, "cache-control": "no-store" },
    });
  }
  if (format === "datev") {
    // DATEV erwartet Windows-1252 (Latin-1 deckt die Umlaute ab)
    return new NextResponse(new Uint8Array(Buffer.from(await afaStapel(jahr), "latin1")), {
      headers: { "content-type": "text/csv; charset=windows-1252", "content-disposition": `attachment; filename="EXTF_Abschreibungen_${jahr}.csv"`, "cache-control": "no-store" },
    });
  }
  return new NextResponse("Format: pdf, csv oder datev", { status: 400 });
}
