import { NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { fahrzeugakteLaden, ohnePreise } from "@/lib/fahrzeugakte/daten";
import { historieAntwort, historiePdf } from "@/lib/fahrzeugakte/pdf";
import { darf } from "@/lib/rollen";

/** Fahrzeughistorie als PDF, mit `?preise=1` samt Beträgen und Rechnungsnummern. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("kunden");
  const { id } = await params;
  const a = /^[0-9a-f-]{36}$/i.test(id) ? await fahrzeugakteLaden(id) : null;
  if (!a) return new NextResponse("Nicht gefunden", { status: 404 });
  const preise = new URL(req.url).searchParams.get("preise") === "1" && darf(b.rolle, "rechnungen");
  return historieAntwort(await historiePdf(preise ? a : ohnePreise(a), (await einstellungen()).firma), a.fahrzeug.kennzeichen);
}
