"use client";

import { useState } from "react";
import { erSummen, KOSTENARTEN, type Kostenart } from "@/lib/geraete/regeln";
import { zahlAusText } from "@/lib/format";

export type ErZeile = { bezeichnung: string; netto: string; mwst_satz: number; kostenart: Kostenart; geraet_id: string; neu_name: string; konto: string };

const leer = (): ErZeile => ({ bezeichnung: "", netto: "", mwst_satz: 19, kostenart: "sonstiges", geraet_id: "", neu_name: "", konto: "" });
const eur = (cent: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cent / 100);

/**
 * Positionen einer Eingangsrechnung: Bezeichnung, Netto, Steuersatz, Kostenart, Gerät (oder ein neues anlegen),
 * abweichendes Konto. Geht als JSON im Feld „positionen“ an die Aktion. Am Handy je Position eine Karte, am
 * Rechner eine Zeile.
 */
export function ErPositionen({ start, geraete }: { start: ErZeile[]; geraete: { id: string; name: string; inventarnummer: string }[] }) {
  const [zeilen, setZeilen] = useState<ErZeile[]>(start.length ? start : [leer()]);
  const setze = (i: number, x: Partial<ErZeile>) => setZeilen((z) => z.map((y, j) => (j === i ? { ...y, ...x } : y)));
  const summe = erSummen(zeilen.map((z) => ({ netto_cent: Math.round((zahlAusText(z.netto) ?? 0) * 100), mwst_satz: z.mwst_satz })));
  return (
    <div className="@container">
      <input type="hidden" name="positionen" value={JSON.stringify(zeilen)} />
      <div className="grid gap-3">
        {zeilen.map((z, i) => (
          <div key={i} className="grid gap-3 rounded-lg border border-linie p-3 @3xl:grid-cols-[minmax(0,2fr)_8rem_6rem_minmax(0,1.3fr)_minmax(0,1.6fr)_auto] @3xl:items-end @3xl:border-0 @3xl:p-0">
            <label className="block min-w-0">
              <span className="label @3xl:sr-only">Bezeichnung</span>
              <input className="feld" value={z.bezeichnung} placeholder="z. B. Wartung Hebebühne" onChange={(e) => setze(i, { bezeichnung: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3 @3xl:contents">
              <label className="block">
                <span className="label @3xl:sr-only">Netto (€)</span>
                <input className="feld zahlen text-right" inputMode="decimal" value={z.netto} placeholder="0,00" onChange={(e) => setze(i, { netto: e.target.value })} />
              </label>
              <label className="block">
                <span className="label @3xl:sr-only">USt.</span>
                <select className="feld" value={z.mwst_satz} onChange={(e) => setze(i, { mwst_satz: Number(e.target.value) })}>
                  <option value={19}>19 %</option>
                  <option value={7}>7 %</option>
                  <option value={0}>0 %</option>
                </select>
              </label>
            </div>
            <label className="block min-w-0">
              <span className="label @3xl:sr-only">Kostenart</span>
              <select className="feld" value={z.kostenart} onChange={(e) => setze(i, { kostenart: e.target.value as Kostenart })}>
                {Object.entries(KOSTENARTEN).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid min-w-0 gap-2">
              <label className="block min-w-0">
                <span className="label @3xl:sr-only">Gerät</span>
                <select className="feld" value={z.geraet_id} onChange={(e) => setze(i, { geraet_id: e.target.value })}>
                  <option value="">ohne Gerät</option>
                  <option value="neu">Neues Gerät anlegen …</option>
                  {geraete.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.inventarnummer})
                    </option>
                  ))}
                </select>
              </label>
              {z.geraet_id === "neu" ? <input className="feld" value={z.neu_name} placeholder="Name des neuen Geräts" aria-label="Name des neuen Geräts" onChange={(e) => setze(i, { neu_name: e.target.value })} /> : null}
            </div>
            <button type="button" className="knopf knopf-gefahr max-md:w-full md:justify-self-start" onClick={() => setZeilen((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [leer()]))}>
              Entfernen
            </button>
            <details className="@3xl:col-span-6">
              <summary className="cursor-pointer text-sm text-grau">Abweichendes Konto{z.konto ? `: ${z.konto}` : ""}</summary>
              <input className="feld mt-2 max-w-40" inputMode="numeric" value={z.konto} placeholder="z. B. 4800" aria-label="Abweichendes Konto" onChange={(e) => setze(i, { konto: e.target.value.replace(/\D/g, "") })} />
            </details>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <button type="button" className="knopf knopf-rahmen max-md:w-full" onClick={() => setZeilen((x) => [...x, { ...leer(), mwst_satz: x.at(-1)?.mwst_satz ?? 19, kostenart: x.at(-1)?.kostenart ?? "sonstiges", geraet_id: x.at(-1)?.geraet_id === "neu" ? "" : (x.at(-1)?.geraet_id ?? "") }])}>
          Position hinzufügen
        </button>
        {/* Je Zeile Begriff und Betrag; die Linie über Brutto läuft durch (kein Spaltenabstand dazwischen) */}
        <dl className="zahlen ml-auto grid min-w-56 gap-1 text-sm">
          <div className="flex justify-between gap-6">
            <dt className="text-grau">Netto</dt>
            <dd>{eur(summe.netto)}</dd>
          </div>
          {summe.jeSatz
            .filter((s) => s.satz)
            .map((s) => (
              <div key={s.satz} className="flex justify-between gap-6">
                <dt className="text-grau">USt. {s.satz} %</dt>
                <dd>{eur(s.steuer)}</dd>
              </div>
            ))}
          <div className="flex justify-between gap-6 border-t border-tinte pt-1 font-semibold">
            <dt>Brutto</dt>
            <dd>{eur(summe.brutto)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
