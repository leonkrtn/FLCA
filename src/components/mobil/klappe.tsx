"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Zugeklappter Bereich einer langen Seite: Zeile mit Namen und Stand, der Inhalt erst auf Tipp. Führt ein Link auf
 * die Seite mit `#id`, steht der Bereich offen im Bild; von selbst öffnet ihn nicht jeder Browser. Der Zustand liegt
 * hier statt am <details>, sonst klappt der Bereich nach jedem Speichern darin wieder zu.
 */
export function Klappe({ id, titel, stand, offen = false, children }: { id: string; titel: string; stand?: React.ReactNode; offen?: boolean; children: React.ReactNode }) {
  const [auf, setAuf] = useState(offen);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const pruefen = () => {
      if (window.location.hash !== `#${id}`) return;
      setAuf(true);
      // Erst nach dem Aufklappen: Am Seitenende gibt es sonst noch nichts, wohin gescrollt werden könnte
      requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "start" }));
    };
    pruefen();
    window.addEventListener("hashchange", pruefen);
    return () => window.removeEventListener("hashchange", pruefen);
  }, [id]);
  return (
    <details ref={ref} id={id} open={auf} onToggle={(e) => setAuf(e.currentTarget.open)} className="karte group scroll-mt-28 bg-weiss">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">{titel}</span>
        <span className="flex min-w-0 items-center gap-2 text-sm text-grau">
          {stand ? <span className="zahlen truncate">{stand}</span> : null}
          <span aria-hidden className="shrink-0 transition-transform group-open:rotate-90">›</span>
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
