import { type NextRequest, NextResponse } from "next/server";
import { druckAnlegen, personName, planLaden, planNummer, punkteLaden } from "@/lib/ablauf/daten";
import { ablaufPdf } from "@/lib/ablauf/pdf";
import { benutzerMitRecht } from "@/lib/auth";

/**
 * GET /admin/ablaufplaene/<id>/pdf → Ausdruck zum Ausfüllen. Jeder Aufruf hält das Layout als neuen Druck fest
 * (`ablauf_drucke`), damit ein Scan genau zu dem Blatt passt, das gedruckt wurde.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("termine");
  const { id } = await params;
  const p = await planLaden(id);
  if (!p) return new NextResponse("Ablaufplan nicht gefunden", { status: 404 });
  const punkte = await punkteLaden(p.id);
  const druck = await druckAnlegen(
    p.id,
    punkte.map((x) => ({ id: x.id, text: x.text, erledigt: Boolean(x.erledigt_am) })),
    b.id,
  );
  const t = p.termin;
  const pdf = await ablaufPdf(
    druck.id,
    {
      nummer: planNummer(p),
      titel: p.titel,
      fahrzeug: t?.fahrzeug ? [t.fahrzeug.kennzeichen, t.fahrzeug.marke_modell].filter(Boolean).join(", ") : "",
      kunde: t?.kunde?.name ?? "",
      termin: t?.beginn ? { beginn: t.beginn, ende: t.ende } : null,
      person: personName(p),
      hinweis: p.hinweis,
    },
    druck.seiten,
  );
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Ablaufplan-${p.nummer}.pdf"`, "cache-control": "no-store" },
  });
}
