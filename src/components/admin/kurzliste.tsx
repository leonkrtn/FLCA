"use client";

import { Children, useState } from "react";
import { Leer } from "./ui";

/** So viele Zeilen stehen sofort da, der Rest kommt auf Tipp dazu. */
const SOFORT = 5;

/**
 * Lange Liste in einer Akte (Termine, Rechnungen, Mails eines Kunden): zuerst die jüngsten fünf, darunter „alle
 * anzeigen“. Bei einem Stammkunden stünden sonst fünfzig Termine über den Rechnungen.
 */
export function Kurzliste({ children, leer = "" }: { children: React.ReactNode; leer?: string }) {
  const [alle, setAlle] = useState(false);
  const zeilen = Children.toArray(children);
  if (!zeilen.length) return <Leer>{leer}</Leer>;
  // Eine einzige versteckte Zeile spart keinen Platz, der Knopf bräuchte genauso viel
  const kurz = !alle && zeilen.length > SOFORT + 1;
  return (
    <ul className="liste">
      {kurz ? zeilen.slice(0, SOFORT) : zeilen}
      {kurz ? (
        <li>
          <button type="button" onClick={() => setAlle(true)} className="flex min-h-14 w-full items-center px-4 font-semibold text-grau hover:bg-papier hover:text-tinte">
            alle {zeilen.length} anzeigen
          </button>
        </li>
      ) : null}
    </ul>
  );
}
