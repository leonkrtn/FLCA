"use client";

import { useState, useTransition } from "react";
import { KundenSuche } from "./kunden-suche";
import { type Ergebnis, LEER } from "@/lib/forms";
import type { KundenTreffer } from "@/lib/kunden";
import { abgesichert } from "@/lib/verbindung";

/**
 * Bestehenden Termin an einen anderen (oder überhaupt einen) Kunden aus der Kartei hängen. Gespeichert wird
 * sofort beim Wählen; Mails gehen dafür keine raus.
 */
export function TerminKundeAendern({
  zuletzt,
  aktion,
}: {
  zuletzt: KundenTreffer[];
  aktion: (kundeId: string, fahrzeugId: string | null) => Promise<Ergebnis>;
}) {
  const [laeuft, starten] = useTransition();
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);

  return (
    <div className="grid gap-2">
      <KundenSuche
        zuletzt={zuletzt}
        gesperrt={laeuft}
        onWahl={(w) =>
          starten(async () => {
            setErgebnis(await abgesichert(() => aktion(w.kunde.id, w.fahrzeug?.id ?? null))(LEER, new FormData()));
          })
        }
      />
      {ergebnis?.meldung && !laeuft ? (
        <p role="status" className={`text-sm font-semibold ${ergebnis.status === "fehler" ? "text-rot" : "text-ok"}`}>
          {ergebnis.meldung}
        </p>
      ) : null}
    </div>
  );
}
