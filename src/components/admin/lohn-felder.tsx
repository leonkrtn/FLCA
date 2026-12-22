"use client";

import { useState } from "react";
import type { Lohnart } from "@/lib/personalkosten/regeln";
import { Feld } from "./ui";

const ARTEN: [Lohnart, string][] = [
  ["monat", "Monatsgehalt"],
  ["stunde", "Stundenlohn"],
];

/** Monatsgehalt oder Stundenlohn: Es zählt immer nur eins, deshalb ist auch nur ein Betragsfeld zu sehen. */
export function LohnFelder({ lohnart, gehalt, stundenlohn }: { lohnart: Lohnart; gehalt: string; stundenlohn: string }) {
  const [art, setArt] = useState(lohnart);
  const stunde = art === "stunde";
  return (
    <>
      <input type="hidden" name="lohnart" value={art} />
      <div>
        <p className="label" id="lohnart">Bezahlung</p>
        <div className="grid min-h-12 grid-cols-2 gap-1 rounded-sm bg-boden p-1" role="radiogroup" aria-labelledby="lohnart">
          {ARTEN.map(([w, t]) => (
            <button key={w} type="button" role="radio" aria-checked={art === w} onClick={() => setArt(w)} className={`rounded-sm text-sm font-semibold ${art === w ? "bg-flaeche text-tinte shadow-sm" : "text-grau"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {/* Eigener key je Art: Sonst bliebe der Monatsbetrag im Feld für den Stundenlohn stehen */}
      <Feld
        key={art}
        label={stunde ? "Bruttolohn je Stunde (€)" : "Bruttogehalt im Monat (€)"}
        name="lohn"
        wert={stunde ? stundenlohn : gehalt}
        inputMode="decimal"
        placeholder={stunde ? "z. B. 18,50" : "z. B. 3.200"}
        hilfe="Leer lassen, um nichts zu hinterlegen"
      />
    </>
  );
}
