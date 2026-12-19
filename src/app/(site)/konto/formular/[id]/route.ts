import { type NextRequest, NextResponse } from "next/server";
import { dateiAntwort } from "@/lib/konto/datei-antwort";
import { formularDatei, kontoTermine } from "@/lib/konto/daten";
import { aktuellesKonto } from "@/lib/konto/sitzung";

/** Ein für den Kunden freigegebenes Formular (Achsvermessung, AU …) aus seinem Konto. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const k = await aktuellesKonto();
  if (!k) return new NextResponse("Bitte anmelden", { status: 401 });
  const { id } = await params;
  const d = await formularDatei(id, (await kontoTermine(k.kunde.id)).map((t) => t.id));
  return d ? dateiAntwort(d) : new NextResponse("Nicht gefunden", { status: 404 });
}
