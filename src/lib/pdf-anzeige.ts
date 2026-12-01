import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * pdf.js für den PDF-Anzeiger der Handy-Apps (`src/components/mobil/pdf-anzeige.tsx`), nur im Browser und erst
 * beim ersten Öffnen geladen. Die „legacy“-Fassung läuft auch auf älteren iPhones, die nicht mehr jedes neue
 * Safari bekommen.
 */

let arbeiter: Worker | null = null;

function arbeiterStarten() {
  // Ein Worker für alle Dokumente; der Bundler legt die Datei als eigenes Skript unter 'self' ab (CSP worker-src).
  arbeiter ??= new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  GlobalWorkerOptions.workerPort = arbeiter;
}

export async function pdfLaden(daten: ArrayBuffer): Promise<PDFDocumentProxy> {
  arbeiterStarten();
  // Ohne WebAssembly: die CSP erlaubt es nicht, und unsere PDFs (Rechnungen, Scans als JPEG) brauchen es nicht.
  return getDocument({ data: new Uint8Array(daten), useWasm: false }).promise;
}

/** Zeichnet eine Seite in der gewünschten Breite (Bildpunkte) und gibt sie als Bild zurück. */
export async function seiteZeichnen(doc: PDFDocumentProxy, nummer: number, breite: number): Promise<Blob> {
  const seite = await doc.getPage(nummer);
  const eins = seite.getViewport({ scale: 1 });
  // Safari begrenzt eine Leinwand auf 16 Mio. Bildpunkte; darüber bliebe sie leer.
  const massstab = Math.min(breite / eins.width, Math.sqrt(16_000_000 / (eins.width * eins.height)));
  const viewport = seite.getViewport({ scale: massstab });
  const leinwand = document.createElement("canvas");
  leinwand.width = Math.floor(viewport.width);
  leinwand.height = Math.floor(viewport.height);
  try {
    await seite.render({ canvas: leinwand, viewport }).promise;
    return await new Promise<Blob>((ok, nein) => leinwand.toBlob((b) => (b ? ok(b) : nein(new Error("Seite ließ sich nicht zeichnen."))), "image/png"));
  } finally {
    // Leinwand sofort freigeben, sonst läuft Safari bei langen PDFs in sein Leinwand-Limit
    leinwand.width = 0;
    leinwand.height = 0;
    seite.cleanup();
  }
}
