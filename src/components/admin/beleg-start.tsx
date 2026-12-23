"use client";

import { useState, useTransition } from "react";
import { belegAnlegen, type BelegArt, type Ort } from "@/lib/aktionen/belege";
import type { KundenTreffer } from "@/lib/kunden";
import { KundenSuche } from "./kunden-suche";

/**
 * Erster Schritt einer neuen Rechnung bzw. eines Kostenvoranschlags: Kunde wählen (bei mehreren Autos danach
 * das Fahrzeug), dann öffnet sich der Entwurf mit Empfänger und Fahrzeug. „Ohne Kunde“ für Laufkundschaft, die nicht in der Kartei steht.
 */
export function BelegStart({ art, ort, zuletzt }: { art: BelegArt; ort: Ort; zuletzt: KundenTreffer[] }) {
  const [laeuft, starten] = useTransition();
  const [fehler, setFehler] = useState("");
  const [fahrzeugwahl, setFahrzeugwahl] = useState(false);
  const anlegen = (kundeId: string | null, fahrzeugId: string | null) =>
    starten(async () => {
      setFehler("");
      try {
        await belegAnlegen(art, ort, kundeId, fahrzeugId);
      } catch (e) {
        // Die Weiterleitung nach dem Anlegen kommt als Ausnahme an und muss durch.
        if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
        setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
      }
    });

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <KundenSuche zuletzt={zuletzt} autoFocus={ort === "admin"} gesperrt={laeuft} onWahl={(w) => anlegen(w.kunde.id, w.fahrzeug?.id ?? null)} onFahrzeugwahl={setFahrzeugwahl} />
      {/* Während der Fahrzeugwahl wäre „Ohne Kunde weiter“ neben „Ohne Fahrzeug weiter“ verwirrend. */}
      <div className={`flex flex-wrap items-center gap-3 ${fahrzeugwahl ? "hidden" : ""}`}>
        <button type="button" disabled={laeuft} onClick={() => anlegen(null, null)} className="knopf knopf-rahmen max-md:w-full">
          Ohne Kunde weiter
        </button>
        {/* Früher ein Link zu „Kunde anlegen“: Wer dort einen Kunden anlegte, kam nicht zur Rechnung zurück.
            Ohne Kunde weiter und Empfänger eintragen; beim Stellen fragt der Beleg, ob er in die Kartei kommt. */}
        <span className="text-sm text-grau">Neuer Kunde? Ohne Kunde weiter und Empfänger eintragen, beim Stellen kommt die Frage nach der Kartei.</span>
        {laeuft ? <span className="text-sm text-grau" role="status">{art === "rechnung" ? "Rechnung" : "Kostenvoranschlag"} wird angelegt …</span> : null}
      </div>
      {fehler ? <p className="text-sm font-semibold text-rot">{fehler}</p> : null}
    </div>
  );
}
