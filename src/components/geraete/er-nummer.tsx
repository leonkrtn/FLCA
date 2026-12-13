"use client";

import { useEffect, useRef, useState } from "react";
import { Feld } from "@/components/admin/ui";
import { erNummerPruefen } from "@/lib/aktionen/eingangsrechnungen";
import { datum as datumText } from "@/lib/format";
import type { ErGleicheNummer } from "@/lib/geraete/daten";

/**
 * Rechnungsnummer und Rechnungsdatum einer Eingangsrechnung. Steht dieselbe Nummer im Jahr des Rechnungsdatums
 * schon in einer anderen Eingangsrechnung (gleich von welchem Partner), erscheint darunter ein Hinweis mit
 * Verweis darauf. Nur ein Hinweis: Speichern bleibt möglich, weil verschiedene Lieferanten dieselbe Nummer
 * vergeben können. Beide Felder hier, weil das Jahr aus dem Datum kommt und sich mit ihm ändert.
 */
export function ErNummerDatum({ id, nummer, datum }: { id: string | null; nummer: string; datum: string }) {
  const [wert, setWert] = useState({ nummer, datum });
  const [treffer, setTreffer] = useState<{ fuer: string; liste: ErGleicheNummer[] } | null>(null);
  const lauf = useRef(0);

  // Kurz nach dem letzten Tastendruck prüfen; nur die Antwort auf die letzte Eingabe zählt. Beim Öffnen einer
  // vorhandenen Rechnung gleich mit, damit ein schon gespeichertes Doppel auffällt. Vom Datum zählt nur das Jahr.
  const gesucht = wert.nummer.trim();
  const jahr = /^\d{4}-\d{2}-\d{2}$/.test(wert.datum) ? wert.datum.slice(0, 4) : "";
  const schluessel = `${gesucht}|${jahr}`;
  useEffect(() => {
    const nr = ++lauf.current;
    if (!gesucht) return;
    const t = setTimeout(async () => {
      try {
        // Ohne gültiges Datum nimmt der Server das laufende Jahr, wie beim Speichern
        const liste = await erNummerPruefen(gesucht, jahr ? `${jahr}-01-01` : "", id);
        if (nr === lauf.current) setTreffer({ fuer: schluessel, liste });
      } catch {
        // Ohne Antwort kein Hinweis; das Speichern prüft Doppel je Partner ohnehin noch einmal.
        if (nr === lauf.current) setTreffer({ fuer: schluessel, liste: [] });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [gesucht, jahr, schluessel, id]);

  const liste = gesucht && treffer?.fuer === schluessel ? treffer.liste : [];

  return (
    <>
      <div>
        <Feld
          label="Rechnungsnummer des Lieferanten"
          name="rechnungsnummer"
          wert={nummer}
          onChange={(e) => {
            const nummer = e.currentTarget.value;
            setWert((w) => ({ ...w, nummer }));
          }}
          aria-describedby={liste.length ? "er-nummer-doppelt" : undefined}
        />
        {liste.length ? (
          <div id="er-nummer-doppelt" role="status" className="mt-1 text-sm">
            <p className="font-semibold text-rot">
              Diese Nummer ist {jahr || "dieses Jahr"} schon {liste.length > 1 ? `${liste.length}-mal ` : ""}erfasst:
            </p>
            <ul className="mt-1 grid gap-0.5">
              {liste.slice(0, 5).map((r) => (
                <li key={r.id} className="text-grau">
                  {/* Neuer Tab, damit die Eingaben in diesem Formular stehen bleiben */}
                  <a href={`/admin/eingangsrechnungen/${r.id}`} target="_blank" rel="noreferrer" className="zahlen -my-1 inline-block py-1 font-semibold text-tinte underline">
                    {r.nummer}
                  </a>{" "}
                  vom {datumText(r.rechnungsdatum)}
                  {r.partner ? `, ${r.partner}` : ", ohne Partner"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <Feld
        label="Rechnungsdatum"
        name="rechnungsdatum"
        typ="date"
        wert={datum}
        onChange={(e) => {
          const datum = e.currentTarget.value;
          setWert((w) => ({ ...w, datum }));
        }}
      />
    </>
  );
}
