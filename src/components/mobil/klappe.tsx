"use client";

import { useEffect, useRef, useState } from "react";
import { Unten } from "@/components/icons";

/**
 * Zugeklappter Bereich einer langen Seite: Zeile mit Namen und Stand, der Inhalt erst auf Tipp. Führt ein Link auf
 * die Seite mit `#id`, steht der Bereich offen im Bild; von selbst öffnet ihn nicht jeder Browser. Der Zustand liegt
 * hier statt am <details>, sonst klappt der Bereich nach jedem Speichern darin wieder zu.
 */
export function Klappe({ id, titel, text, stand, offen = false, children }: { id: string; titel: string; /** Unterzeile, wenn die Klappe für einen Datensatz steht (Fahrzeug, Person) */ text?: string; stand?: React.ReactNode; offen?: boolean; children: React.ReactNode }) {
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
    <details ref={ref} id={id} open={auf} onToggle={(e) => setAuf(e.currentTarget.open)} className="karte group scroll-mt-24 bg-weiss">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{titel}</span>
          {text ? <span className="zahlen block truncate text-sm text-grau">{text}</span> : null}
        </span>
        <span className="flex min-w-0 max-w-[60%] items-center gap-2 text-sm text-grau">
          {typeof stand === "string" ? <span className="zahlen truncate">{stand}</span> : stand}
          <Unten className="size-5 shrink-0 text-grau-hell transition-transform group-open:rotate-180" />
        </span>
      </summary>
      {/* Eine Liste darin geht bis an den Rand, sonst stünde Karte in Karte */}
      <div className="px-4 pb-4 [&>.liste]:-mx-4 [&>.liste]:-mb-2 [&>.liste]:rounded-none">{children}</div>
    </details>
  );
}
