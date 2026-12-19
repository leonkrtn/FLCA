import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { scheinHerunterladen } from "@/lib/fahrzeugschein";

const TYP: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };

/**
 * Fahrzeugschein eines Fahrzeugs ausliefern (über die eigene Adresse, damit „Teilen“ in der Web-App die Datei
 * laden kann). Nur wer Kunden sieht: Der Schein enthält Halterdaten.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("kunden");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Nicht gefunden", { status: 404 });
  const d = await scheinHerunterladen(id);
  if (!d) return new NextResponse("Kein Fahrzeugschein gespeichert", { status: 404 });
  const endung = d.pfad.split(".").pop() ?? "";
  return new NextResponse(new Uint8Array(await d.daten.arrayBuffer()), {
    headers: {
      "content-type": TYP[endung] ?? "application/octet-stream",
      "content-disposition": `inline; filename="fahrzeugschein.${endung}"`,
      "cache-control": "private, no-store",
    },
  });
}
