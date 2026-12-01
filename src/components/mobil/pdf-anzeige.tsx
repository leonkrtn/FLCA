"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * Eigener Anzeiger für PDFs (und Bilder) in den Handy-Apps. Ohne ihn zeigte iOS die Datei im selben Fenster
 * an, ohne Kopf und ohne Zurück-Knopf; zurück kam man nur mit Wischen vom Rand. Hier liegt die Datei über der
 * Seite, oben steht „zurück“ wie in jedem App-Kopf und „Teilen“ (Drucken, Sichern, Mail, WhatsApp).
 *
 * Die Seiten zeichnet pdf.js als Bilder: Ein PDF in einem iframe zeigt iOS nur mit der ersten Seite und lässt
 * sich darin nicht blättern. Gezeichnet wird erst, wenn eine Seite in die Nähe des Bildschirms kommt, und das
 * Bild ersetzt die Leinwand, weil Safari den Speicher für Leinwände knapp hält (lange Scans).
 *
 * Öffnen legt einen Eintrag in den Verlauf: Die Zurück-Geste schließt den Anzeiger, statt die Seite darunter
 * zu verlassen.
 */
export function PdfAnzeige({ datei, onSchliessen }: { datei: File; onSchliessen: () => void }) {
  const pdf = istPdf(datei);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const bild = useRef<HTMLImageElement>(null);

  // Verlauf: ein Eintrag für den Anzeiger, Zurück (Geste, Knopf, Escape) nimmt ihn wieder heraus.
  const schliessen = useRef(onSchliessen);
  useEffect(() => {
    schliessen.current = onSchliessen;
  });
  // Nur ein Eintrag, auch wenn React den Effekt in der Entwicklung doppelt ausführt
  const eingetragen = useRef(false);
  useEffect(() => {
    if (!eingetragen.current) window.history.pushState(null, "", window.location.href);
    eingetragen.current = true;
    const zurueck = () => schliessen.current();
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.history.back();
    };
    window.addEventListener("popstate", zurueck);
    window.addEventListener("keydown", taste);
    // Die Seite darunter scrollt nicht mit
    const vorher = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", zurueck);
      window.removeEventListener("keydown", taste);
      document.documentElement.style.overflow = vorher;
    };
  }, []);

  // Bild direkt am Element setzen: Die Adresse lebt genau so lange wie die Anzeige.
  useEffect(() => {
    if (pdf || !bild.current) return;
    const url = URL.createObjectURL(datei);
    bild.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [datei, pdf]);

  useEffect(() => {
    if (!pdf) return;
    let aktiv = true;
    let geladen: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const { pdfLaden } = await import("@/lib/pdf-anzeige");
        geladen = await pdfLaden(await datei.arrayBuffer());
        if (aktiv) setDoc(geladen);
        else void geladen.loadingTask.destroy();
      } catch (f) {
        if (aktiv) setFehler(f instanceof Error ? f.message : String(f));
      }
    })();
    return () => {
      aktiv = false;
      void geladen?.loadingTask.destroy();
    };
  }, [datei, pdf]);

  const teilen = async () => {
    try {
      if (navigator.canShare?.({ files: [datei] })) await navigator.share({ files: [datei] });
      else window.open(URL.createObjectURL(datei), "_blank");
    } catch {
      // Abbrechen im Teilen-Menü ist kein Fehler
    }
  };

  const titel = datei.name.replace(/\.(pdf|jpe?g|png|webp|heic)$/i, "");
  const unter = !pdf ? "Bild" : doc ? `${doc.numPages} ${doc.numPages === 1 ? "Seite" : "Seiten"}` : fehler ? "" : "Wird geladen …";

  return createPortal(
    <div role="dialog" aria-modal aria-label={titel} className="fixed inset-0 z-[60] flex flex-col bg-boden text-tinte">
      <header className="shrink-0 border-b border-linie bg-grund px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <button type="button" onClick={() => window.history.back()} className="mb-1 inline-block text-sm text-grau">
          ← zurück
        </button>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="schmal flex h-8 items-center">
              <span className="truncate text-2xl leading-none">{titel}</span>
            </h1>
            <div className="zahlen h-5 truncate text-sm leading-5 text-grau">{unter}</div>
          </div>
          <button type="button" onClick={teilen} className="knopf knopf-rahmen knopf-klein shrink-0">
            Teilen
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
        {fehler ? (
          <div className="grid gap-3 px-2 py-10 text-center">
            <p>Die Datei lässt sich hier nicht anzeigen.</p>
            <p className="text-sm text-grau">Über „Teilen“ lässt sie sich trotzdem öffnen, drucken oder senden.</p>
          </div>
        ) : !pdf ? (
          // eslint-disable-next-line @next/next/no-img-element -- Datei aus dem Speicher, kein optimierbares Bild
          <img ref={bild} alt={titel} className="mx-auto block h-auto max-w-full bg-flaeche shadow-sm" />
        ) : doc ? (
          <div className="mx-auto grid max-w-3xl gap-2">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfSeite key={i} doc={doc} nummer={i + 1} />
            ))}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Eine Seite: Platzhalter im richtigen Seitenverhältnis, gezeichnet erst in der Nähe des Bildschirms. */
function PdfSeite({ doc, nummer }: { doc: PDFDocumentProxy; nummer: number }) {
  const huelle = useRef<HTMLDivElement>(null);
  const [verhaeltnis, setVerhaeltnis] = useState(Math.SQRT2);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    void doc.getPage(nummer).then((seite) => {
      const v = seite.getViewport({ scale: 1 });
      if (aktiv) setVerhaeltnis(v.height / v.width);
    });
    return () => {
      aktiv = false;
    };
  }, [doc, nummer]);

  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    let aktiv = true;
    let bild: string | null = null;
    const beobachter = new IntersectionObserver(
      async ([e]) => {
        if (!e?.isIntersecting) return;
        beobachter.disconnect();
        const { seiteZeichnen } = await import("@/lib/pdf-anzeige");
        // Scharf genug zum Heranzoomen mit zwei Fingern, aber nicht mehr, als Safari an Leinwand erlaubt
        const breite = el.clientWidth * Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        const blob = await seiteZeichnen(doc, nummer, breite).catch(() => null);
        if (!aktiv || !blob) return;
        bild = URL.createObjectURL(blob);
        setUrl(bild);
      },
      { rootMargin: "100% 0px" },
    );
    beobachter.observe(el);
    return () => {
      aktiv = false;
      beobachter.disconnect();
      if (bild) URL.revokeObjectURL(bild);
    };
  }, [doc, nummer]);

  return (
    <div ref={huelle} className="relative w-full bg-flaeche shadow-sm" style={{ aspectRatio: `1 / ${verhaeltnis}` }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- gezeichnete Seite aus dem Speicher
        <img src={url} alt={`Seite ${nummer}`} className="absolute inset-0 size-full" />
      ) : null}
    </div>
  );
}

export function istPdf(datei: File): boolean {
  // Der Typ vom Server gilt; die Endung nur, wenn er fehlt oder allgemein ist
  if (datei.type && datei.type !== "application/octet-stream") return datei.type === "application/pdf";
  return /\.pdf$/i.test(datei.name);
}

/** Was der Anzeiger zeigen kann; alles andere (XML, Word, …) geht wie bisher ins Teilen-Menü. */
export function anzeigbar(datei: File): boolean {
  return istPdf(datei) || /^image\/(jpeg|png|webp|gif)$/.test(datei.type);
}
