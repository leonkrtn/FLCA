"use client";

import { Abschnitt } from "@/components/admin/ui";
import { useState, useTransition } from "react";
import { etikettenMarkieren } from "@/lib/aktionen/geraete";

type G = { id: string; name: string; inventarnummer: string; kategorie: string; qr_etikett: boolean };

/**
 * Geräte für den Etikettenbogen wählen. Vorgewählt ist, was noch kein Etikett hat. „Erstes freies Feld“ für
 * angebrauchte Bögen, damit nichts doppelt verklebt wird.
 */
export function EtikettenAuswahl({ geraete }: { geraete: G[] }) {
  const [gewaehlt, setGewaehlt] = useState(() => new Set(geraete.filter((g) => !g.qr_etikett).map((g) => g.id)));
  const [start, setStart] = useState(1);
  const [laeuft, starten] = useTransition();
  const [meldung, setMeldung] = useState("");
  const kategorien = [...new Set(geraete.map((g) => g.kategorie))];
  const umschalten = (ids: string[], an: boolean) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      for (const id of ids) {
        if (an) neu.add(id);
        else neu.delete(id);
      }
      return neu;
    });
  const href = `/admin/geraete/etiketten/pdf?start=${start}&ids=${[...gewaehlt].join(",")}`;
  return (
    <>
      <section className="kasten karte mb-6 flex flex-wrap items-end gap-2 bg-weiss p-4 md:p-5">
        <label className="block max-md:w-full">
          <span className="label">Erstes freies Feld</span>
          <select value={start} onChange={(e) => setStart(Number(e.target.value))} className="feld md:w-40">
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <div className="gleich max-md:w-full [&>.knopf]:max-md:px-1">
          <button type="button" className="knopf knopf-rahmen" onClick={() => umschalten(geraete.map((g) => g.id), true)}>
            Alle
          </button>
          <button type="button" className="knopf knopf-rahmen" onClick={() => setGewaehlt(new Set())}>
            Keine
          </button>
          <button type="button" className="knopf knopf-rahmen" onClick={() => setGewaehlt(new Set(geraete.filter((g) => !g.qr_etikett).map((g) => g.id)))}>
            Ohne Etikett
          </button>
        </div>
        <div className="gleich md:ml-auto">
          <button
            type="button"
            disabled={!gewaehlt.size || laeuft}
            title="Nach dem Aufkleben markieren, dann sind sie beim nächsten Mal nicht mehr vorgewählt."
            className="knopf knopf-rahmen"
            onClick={() =>
              starten(async () => {
                const r = await etikettenMarkieren([...gewaehlt]);
                setMeldung(r.meldung ?? "");
              })
            }
          >
            Als aufgeklebt markieren
          </button>
          {gewaehlt.size ? (
            <a href={href} target="_blank" rel="noreferrer" className="knopf knopf-rot">
              {gewaehlt.size} {gewaehlt.size === 1 ? "Etikett" : "Etiketten"} drucken
            </a>
          ) : (
            <span className="knopf knopf-rot opacity-45">Etiketten drucken</span>
          )}
        </div>
        <p role="status" className="w-full text-sm text-grau">{meldung || "Bogen A4 mit 3 × 8 Etiketten à 70 × 37 mm, z. B. Avery Zweckform 3474"}</p>
      </section>
      {kategorien.map((k) => {
        const zu = geraete.filter((g) => g.kategorie === k);
        const alle = zu.every((g) => gewaehlt.has(g.id));
        return (
          <Abschnitt
            key={k}
            titel={k}
            anzahl={zu.length}
            aktion={
              <button type="button" className="hover:underline" onClick={() => umschalten(zu.map((g) => g.id), !alle)}>
                {alle ? "keine" : "alle"}
              </button>
            }
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {zu.map((g) => (
                <label key={g.id} className="wahl-feld">
                  <input type="checkbox" checked={gewaehlt.has(g.id)} onChange={(e) => umschalten([g.id], e.target.checked)} />
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="zahlen shrink-0 font-normal text-grau">
                    {g.inventarnummer}
                    {g.qr_etikett ? " · klebt" : ""}
                  </span>
                </label>
              ))}
            </div>
          </Abschnitt>
        );
      })}
    </>
  );
}
