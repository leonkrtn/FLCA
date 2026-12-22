"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useOrt } from "@/components/ort-link";

/**
 * Reiter und Filter am Handy als Auswahlfeld: Mehr als drei passen nicht nebeneinander, und eine Leiste zum seitlichen
 * Schieben will der Betreiber nicht. Die Wahl steht sofort da, die Seite folgt.
 */
export function ReiterWahl({ eintraege, aktiv, label, className = "" }: { eintraege: { href: string; text: string; anzahl?: number }[]; aktiv: string; label: string; className?: string }) {
  const router = useRouter();
  const { ziel } = useOrt();
  const [gewaehlt, vorab] = useOptimistic(aktiv);
  const [laedt, starten] = useTransition();
  return (
    <select
      aria-label={label}
      aria-busy={laedt || undefined}
      value={gewaehlt}
      onChange={(e) => {
        const href = e.target.value;
        starten(() => {
          vorab(href);
          router.push(ziel(href));
        });
      }}
      className={`feld font-semibold ${className}`}
    >
      {eintraege.map((e) => (
        <option key={e.href} value={e.href}>
          {e.text}
          {e.anzahl ? ` (${e.anzahl})` : ""}
        </option>
      ))}
    </select>
  );
}
