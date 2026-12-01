import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { etikettenPdf } from "@/lib/geraete/pdf";
import { db } from "@/lib/supabase/admin";

/** GET /admin/geraete/etiketten/pdf?ids=…,…&start=1 → A4-Bogen mit QR-Etiketten (3 × 8). */
export async function GET(request: NextRequest) {
  await benutzerMitRecht("geraete");
  const ids = request.nextUrl.searchParams.getAll("ids").flatMap((x) => x.split(",")).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 480);
  if (!ids.length) return new NextResponse("Keine Geräte gewählt", { status: 400 });
  const start = Math.max(1, Math.min(24, Number(request.nextUrl.searchParams.get("start")) || 1));
  const { data } = await db().from("geraete").select("id, inventarnummer, name").in("id", ids).order("inventarnummer");
  const pdf = await etikettenPdf((data ?? []) as { inventarnummer: string; name: string }[], start);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Etiketten.pdf"`, "cache-control": "no-store" },
  });
}
