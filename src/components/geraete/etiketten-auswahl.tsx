"use client";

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
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">Erstes freies Feld</span>
          <select value={start} onChange={(e) => setStart(Number(e.target.value))} className="feld w-28">
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <div className="knopfreihe knopfreihe-frei">
          <button type="button" className="knopf knopf-rahmen knopf-klein" onClick={() => umschalten(geraete.map((g) => g.id), true)}>
            Alle
          </button>
          <button type="button" className="knopf knopf-rahmen knopf-klein" onClick={() => setGewaehlt(new Set())}>
            Keine
          </button>
          <button type="button" className="knopf knopf-rahmen knopf-klein" onClick={() => setGewaehlt(new Set(geraete.filter((g) => !g.qr_etikett).map((g) => g.id)))}>
            Ohne Etikett
          </button>
        </div>
        {gewaehlt.size ? (
          <a href={href} target="_blank" rel="noreferrer" className="knopf knopf-dunkel ml-auto">
            {gewaehlt.size} {gewaehlt.size === 1 ? "Etikett" : "Etiketten"} als PDF
          </a>
        ) : (
          <span className="knopf knopf-dunkel ml-auto opacity-45">Etiketten als PDF</span>
        )}
      </div>
      {kategorien.map((k) => {
        const zu = geraete.filter((g) => g.kategorie === k);
        const alle = zu.every((g) => gewaehlt.has(g.id));
        return (
          <fieldset key={k}>
            <legend className="mb-2 flex w-full items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-grau">{k}</span>
              <button type="button" className="text-sm text-grau underline" onClick={() => umschalten(zu.map((g) => g.id), !alle)}>
                {alle ? "keine" : "alle"}
              </button>
            </legend>
            <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
              {zu.map((g) => (
                <label key={g.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-linie">
                  <input type="checkbox" checked={gewaehlt.has(g.id)} onChange={(e) => umschalten([g.id], e.target.checked)} className="size-5 shrink-0 accent-tinte" />
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="zahlen shrink-0 text-sm text-grau">
                    {g.inventarnummer}
                    {g.qr_etikett ? " · klebt" : ""}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-3 border-t border-linie pt-4">
        <button
          type="button"
          disabled={!gewaehlt.size || laeuft}
          className="knopf knopf-rahmen knopf-klein"
          onClick={() =>
            starten(async () => {
              const r = await etikettenMarkieren([...gewaehlt]);
              setMeldung(r.meldung ?? "");
            })
          }
        >
          Gewählte als aufgeklebt markieren
        </button>
        <span className="text-sm text-grau">{meldung || "Nach dem Aufkleben markieren, dann sind sie beim nächsten Mal nicht mehr vorgewählt."}</span>
      </div>
    </div>
  );
}
