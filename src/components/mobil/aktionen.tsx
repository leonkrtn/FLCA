"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAusklang } from "@/components/bewegung";
import { Mehr } from "@/components/icons";
import { useOrt } from "@/components/ort-link";

/**
 * Knopfzeile einer Seite: höchstens zwei Knöpfe, genau gleich breit, alles Weitere (`mehr`) hinter „•••“. In der App
 * eine Zeile über die volle Breite, nie umgebrochen und nie seitlich zu schieben, und „•••“ öffnet ein Blatt von unten;
 * am Rechner steht sie im Kopf und „•••“ klappt eine Liste darunter auf (Wunsch des Betreibers, Fehlerbuch
 * „Kundenakte in der App: sechs Knöpfe in drei Zeilen“).
 *
 * In `mehr` gehören Links, Dateien und Formulare, die auf eine andere Seite führen oder selbst nachfragen; dieselben
 * Knöpfe wie sonst, das Blatt zeigt sie als Zeilen (`.aktionsblatt`). Was auf der Seite bleibt und eine Meldung zeigt
 * („Bezahlt“), gehört nicht hinein: Das Blatt läge darüber.
 */
export function Aktionen({ children, mehr }: { children?: React.ReactNode; mehr?: React.ReactNode }) {
  const { app } = useOrt();
  const [offen, setOffen] = useState(false);
  const { da, geht } = useAusklang(offen);
  const id = useId();
  const knopf = useRef<HTMLButtonElement>(null);
  const blatt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!offen) return;
    const ausloeser = knopf.current;
    blatt.current?.focus({ preventScroll: true });
    // Unter dem Blatt der App scrollt die Seite nicht mit; am Rechner ist es nur eine kleine Liste
    const vorher = document.documentElement.style.overflow;
    if (app) document.documentElement.style.overflow = "hidden";
    // Liegt darüber noch ein Dialog („Kunde löschen?“), schließen Escape und Klicks nur den
    const zu = () => !document.querySelector("dialog[open]") && setOffen(false);
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") zu();
    };
    const daneben = (e: Event) => {
      if (!app && e.target instanceof Node && !blatt.current?.contains(e.target) && !ausloeser?.contains(e.target)) zu();
    };
    addEventListener("keydown", taste);
    addEventListener("pointerdown", daneben);
    return () => {
      removeEventListener("keydown", taste);
      removeEventListener("pointerdown", daneben);
      document.documentElement.style.overflow = vorher;
      ausloeser?.focus({ preventScroll: true });
    };
  }, [offen, app]);

  // Links zu einer anderen Seite, Telefon und Mail schließen das Blatt. Dateien (neuer Tab) nicht: Sie zeigen dort
  // „Wird geladen …“ und öffnen ihren Anzeiger darüber.
  const nachWahl = (e: React.MouseEvent) => {
    if (e.target instanceof Element && e.target.closest("a:not([target='_blank'])")) setOffen(false);
  };
  const fenster = { ref: blatt, id, role: "dialog", "aria-label": "Weitere Aktionen", tabIndex: -1, onClick: nachWahl, inert: geht } as const;
  const ausloeser = mehr ? (
    <button
      ref={knopf}
      type="button"
      onClick={() => setOffen(!offen)}
      aria-haspopup="dialog"
      aria-expanded={offen}
      aria-controls={offen ? id : undefined}
      aria-label="Weitere Aktionen"
      title={app ? undefined : "Weitere Aktionen"}
      className="knopf knopf-rahmen knopf-zeichen aktionen-mehr"
    >
      <Mehr className="size-5" />
    </button>
  ) : null;

  if (!app)
    return (
      <div className="relative flex shrink-0 gap-2">
        {children ? <div className="gleich">{children}</div> : null}
        {ausloeser}
        {da ? (
          // „hell“ dreht die Farben des schwarzen Kopfs für die weiße Liste zurück
          <div {...fenster} className={`hell aufklappen ${geht ? "geht" : ""} absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-lg bg-weiss text-tinte shadow-xl outline-none`}>
            <div className="aktionsblatt">{mehr}</div>
          </div>
        ) : null}
      </div>
    );

  return (
    <div className={children ? "aktionszeile" : "flex"}>
      {children}
      {ausloeser}
      {da ? createPortal(
        // Kein <dialog>: Der PDF-Anzeiger (z-60) muss sich darüberlegen können, über ein natives Fenster käme er nicht.
        // Ganz außen eingehängt, weil „•••“ auch im klebenden schwarzen Kopf stehen kann (eigene Ebene, helle Schrift).
        <div className={`fixed inset-0 z-50 ${geht ? "geht" : ""}`}>
          <div aria-hidden className={`abdunkeln ${geht ? "geht" : ""} absolute inset-0 bg-black/45`} onClick={() => setOffen(false)} />
          <div {...fenster} aria-modal className={`blatt-auf ${geht ? "geht" : ""} absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-xl bg-weiss pb-[env(safe-area-inset-bottom)] text-tinte shadow-xl outline-none`}>
            <div className="aktionsblatt">{mehr}</div>
            <button type="button" onClick={() => setOffen(false)} className="flex h-14 w-full items-center justify-center bg-boden font-semibold text-grau active:bg-linie">
              Schließen
            </button>
          </div>
        </div>,
        document.querySelector(".handy-app") ?? document.body,
      ) : null}
    </div>
  );
}
