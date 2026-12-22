"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Mehr } from "@/components/icons";

/**
 * Knopfzeile unter dem Kopf einer App-Seite: höchstens zwei Knöpfe, alles Weitere (`mehr`) hinter „•••“ in einem Blatt
 * von unten. Immer genau eine Zeile über die volle Breite, nie umgebrochen und nie seitlich zu schieben
 * (Wunsch des Betreibers, Fehlerbuch „Kundenakte in der App: sechs Knöpfe in drei Zeilen“).
 *
 * In `mehr` gehören Links, Dateien und Formulare, die auf eine andere Seite führen oder selbst nachfragen; dieselben
 * Knöpfe wie sonst, das Blatt zeigt sie als Zeilen (`.aktionsblatt`). Was auf der Seite bleibt und eine Meldung zeigt
 * („Bezahlt“), gehört nicht hinein: Das Blatt läge darüber.
 */
export function Aktionen({ children, mehr }: { children?: React.ReactNode; mehr?: React.ReactNode }) {
  const [offen, setOffen] = useState(false);
  const id = useId();
  const knopf = useRef<HTMLButtonElement>(null);
  const blatt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!offen) return;
    const ausloeser = knopf.current;
    blatt.current?.focus({ preventScroll: true });
    // Die Seite darunter scrollt nicht mit
    const vorher = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const taste = (e: KeyboardEvent) => {
      // Liegt darüber noch ein Dialog („Kunde löschen?“), schließt Escape nur den
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOffen(false);
    };
    addEventListener("keydown", taste);
    return () => {
      removeEventListener("keydown", taste);
      document.documentElement.style.overflow = vorher;
      ausloeser?.focus({ preventScroll: true });
    };
  }, [offen]);

  return (
    <div className="aktionszeile">
      {children}
      {mehr ? (
        <button
          ref={knopf}
          type="button"
          onClick={() => setOffen(true)}
          aria-haspopup="dialog"
          aria-expanded={offen}
          aria-controls={offen ? id : undefined}
          aria-label="Weitere Aktionen"
          className="knopf knopf-rahmen aktionen-mehr"
        >
          <Mehr className="size-5" />
        </button>
      ) : null}
      {offen ? (
        // Kein <dialog>: Der PDF-Anzeiger (z-60) muss sich darüberlegen können, über ein natives Fenster käme er nicht.
        <div className="fixed inset-0 z-50">
          <div aria-hidden className="abdunkeln absolute inset-0 bg-black/45" onClick={() => setOffen(false)} />
          <div
            ref={blatt}
            id={id}
            role="dialog"
            aria-modal
            aria-label="Weitere Aktionen"
            tabIndex={-1}
            onClick={(e) => {
              // Links zu einer anderen Seite, Telefon und Mail schließen das Blatt. Dateien (neuer Tab) nicht: Sie
              // zeigen dort „Wird geladen …“ und öffnen ihren Anzeiger darüber.
              if (e.target instanceof Element && e.target.closest("a:not([target='_blank'])")) setOffen(false);
            }}
            className="hochfahren absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-lg bg-weiss pb-[env(safe-area-inset-bottom)] text-tinte shadow-xl outline-none"
          >
            <div className="aktionsblatt">{mehr}</div>
            <button type="button" onClick={() => setOffen(false)} className="flex min-h-14 w-full items-center justify-center bg-papier font-semibold text-grau active:bg-boden">
              Schließen
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
