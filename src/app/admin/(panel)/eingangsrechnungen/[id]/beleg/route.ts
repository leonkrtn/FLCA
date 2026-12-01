import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";

/** Beleg einer Eingangsrechnung (gleiche Adresse wie die App, damit „Teilen“ in der Web-App geht). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Nicht gefunden", { status: 404 });
  const { data: r } = await db().from("eingangsrechnungen").select("nummer, pdf_pfad").eq("id", id).maybeSingle();
  if (!r?.pdf_pfad) return new NextResponse("Kein Beleg", { status: 404 });
  const { data } = await db().storage.from("geraete").download(r.pdf_pfad as string);
  if (!data) return new NextResponse("Datei fehlt im Speicher", { status: 404 });
  const endung = (r.pdf_pfad as string).match(/\.\w+$/)?.[0] ?? ".pdf";
  return new NextResponse(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "content-type": data.type || (endung === ".pdf" ? "application/pdf" : "application/octet-stream"),
      "content-disposition": `inline; filename="ER-${String(r.nummer).padStart(4, "0")}${endung}"`,
      "cache-control": "private, no-store",
    },
  });
}
