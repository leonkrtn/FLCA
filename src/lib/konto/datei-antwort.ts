import "server-only";
import { NextResponse } from "next/server";

/** Antwort für eine Datei an Kunden (Formular am Auftrag): inline, nie zwischengespeichert. */
export async function dateiAntwort(d: { daten: Blob; art: string }) {
  const typ = d.daten.type || "application/octet-stream";
  const endung = typ === "application/pdf" ? "pdf" : typ.split("/")[1] || "bin";
  const name = d.art.replace(/[^\wäöüÄÖÜß -]/g, "").trim() || "formular";
  return new NextResponse(new Uint8Array(await d.daten.arrayBuffer()), {
    headers: {
      "content-type": typ,
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${name}.${endung}`)}`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
