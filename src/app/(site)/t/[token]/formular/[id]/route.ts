import { type NextRequest, NextResponse } from "next/server";
import { dateiAntwort } from "@/lib/konto/datei-antwort";
import { formularDatei } from "@/lib/konto/daten";
import { terminPerToken } from "@/lib/termine";

/** Ein für den Kunden freigegebenes Formular über den Terminlink (ohne Login, nur zu diesem Termin). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const t = await terminPerToken(token);
  const d = t ? await formularDatei(id, [t.id]) : null;
  return d ? dateiAntwort(d) : new NextResponse("Nicht gefunden", { status: 404 });
}
