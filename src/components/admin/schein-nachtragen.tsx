"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { BildZoom } from "@/components/admin/bild-zoom";
import { DateiKnopf } from "@/components/mobil/datei-knopf";

/**
 * Fahrzeugschein und Felder nebeneinander: links das Bild (vergrößern, verschieben, drehen), rechts das Formular zum
 * Abtippen, am Handy untereinander. Das Formular (`children`) bleibt nach dem Schließen stehen, damit ein versehentliches
 * Escape nichts Getipptes verwirft. Ist der Schein gelöscht, verschwindet der Knopf und mit ihm das Fenster.
 */
export function ScheinNachtragen({ fahrzeugId, titel, offen = false, children }: { fahrzeugId: string; titel: string; offen?: boolean; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [geoeffnet, setGeoeffnet] = useState(offen);

  useEffect(() => {
    if (offen && !dialog.current?.open) dialog.current?.showModal();
  }, [offen]);

  const oeffnen = () => {
    setGeoeffnet(true);
    dialog.current?.showModal();
  };

  return (
    <>
      <button type="button" onClick={oeffnen} className="knopf knopf-dunkel knopf-klein">Ansehen und nachtragen</button>
      <dialog
        ref={dialog}
        aria-label="Fahrzeugschein nachtragen"
        className="m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-weiss p-0 text-tinte backdrop:bg-tinte/60 md:h-[calc(100dvh-3rem)] md:w-[calc(100vw-3rem)] md:max-w-[110rem] md:rounded-lg"
      >
        {geoeffnet ? (
          <div className="flex size-full flex-col">
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-linie px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:px-6">
              <h2 className="min-w-0 truncate text-lg font-semibold">
                Fahrzeugschein <span className="zahlen">{titel}</span>
              </h2>
              <button type="button" onClick={() => dialog.current?.close()} className="knopf knopf-rahmen knopf-klein shrink-0">Schließen</button>
            </header>
            <div className="grid min-h-0 flex-1 grid-rows-[45%_minmax(0,1fr)] lg:grid-cols-[minmax(0,3fr)_minmax(24rem,2fr)] lg:grid-rows-1">
              <div className="min-h-0 border-b border-linie bg-boden lg:border-b-0 lg:border-r">
                <ScheinBild adresse={`/admin/kunden/fahrzeugschein/${fahrzeugId}`} />
              </div>
              <div className="min-h-0 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:p-6">{children}</div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

/** Lädt den Schein: Fotos direkt, PDFs seitenweise als Bild gezeichnet, damit auch sie sich vergrößern lassen. */
function ScheinBild({ adresse }: { adresse: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [seite, setSeite] = useState(1);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    let bild: string | null = null;
    let geladen: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const antwort = await fetch(adresse);
        if (!antwort.ok) throw new Error("Der Fahrzeugschein konnte nicht geladen werden.");
        const blob = await antwort.blob();
        if (!aktiv) return;
        if (blob.type !== "application/pdf") {
          bild = URL.createObjectURL(blob);
          setUrl(bild);
          return;
        }
        const { pdfLaden } = await import("@/lib/pdf-anzeige");
        geladen = await pdfLaden(await blob.arrayBuffer());
        if (aktiv) setDoc(geladen);
        else void geladen.loadingTask.destroy();
      } catch {
        if (aktiv) setFehler("Der Fahrzeugschein lässt sich hier nicht anzeigen.");
      }
    })();
    return () => {
      aktiv = false;
      if (bild) URL.revokeObjectURL(bild);
      void geladen?.loadingTask.destroy();
    };
  }, [adresse]);

  useEffect(() => {
    if (!doc) return;
    let aktiv = true;
    let bild: string | null = null;
    (async () => {
      try {
        const { seiteZeichnen } = await import("@/lib/pdf-anzeige");
        // Breit genug, damit auch vergrößert die kleine Schrift im Schein scharf bleibt
        const blob = await seiteZeichnen(doc, seite, 3000);
        if (!aktiv) return;
        bild = URL.createObjectURL(blob);
        setUrl(bild);
      } catch {
        if (aktiv) setFehler("Diese Seite lässt sich hier nicht anzeigen.");
      }
    })();
    return () => {
      aktiv = false;
      if (bild) URL.revokeObjectURL(bild);
    };
  }, [doc, seite]);

  const datei = (
    <DateiKnopf art="datei" href={adresse} className="knopf knopf-rahmen knopf-klein">Datei öffnen</DateiKnopf>
  );
  if (fehler)
    return (
      <div className="grid size-full place-content-center justify-items-center gap-3 p-6 text-center">
        <p>{fehler}</p>
        {datei}
      </div>
    );
  if (!url) return <p role="status" className="grid size-full place-content-center text-grau">Wird geladen …</p>;
  return (
    <BildZoom
      key={url}
      src={url}
      alt="Fahrzeugschein"
      // HEIC-Fotos vom iPhone zeigt nur Safari
      onFehler={() => setFehler("Dieses Bildformat kann der Browser nicht anzeigen.")}
      zusatz={
        <>
          {doc && doc.numPages > 1 ? (
            <span className="flex items-center gap-2 text-sm">
              <button type="button" onClick={() => setSeite((s) => s - 1)} disabled={seite <= 1} className="knopf knopf-rahmen knopf-klein" aria-label="Vorige Seite">‹</button>
              <span className="zahlen">Seite {seite} von {doc.numPages}</span>
              <button type="button" onClick={() => setSeite((s) => s + 1)} disabled={seite >= doc.numPages} className="knopf knopf-rahmen knopf-klein" aria-label="Nächste Seite">›</button>
            </span>
          ) : null}
          {/* Am Handy kein Platz in der Leiste, und dort liegt das Bild schon groß da */}
          <span className="max-sm:hidden">{datei}</span>
        </>
      }
    />
  );
}
