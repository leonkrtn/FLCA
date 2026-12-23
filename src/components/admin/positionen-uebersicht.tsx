import { euro, euroGenau } from "@/lib/format";
import { berechne, einzelpreisAnzeige, type Position, rabattText, zeilenbetrag } from "@/lib/rechnung/berechnung";

/** Positionen und Summen eines abgeschlossenen Belegs, schmal genug fürs Handy. */
export function PositionenUebersicht({ positionen }: { positionen: Position[] }) {
  const s = berechne(positionen);
  return (
    <div>
      <ul className="divide-y divide-linie">
        {positionen.map((p, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
            <span className="min-w-0 break-words">
              {p.rabatt ? rabattText(p) : p.text}
              {p.rabatt ? null : (
                <span className="block text-sm text-grau">
                  {String(p.menge).replace(".", ",")} {p.einheit} × {euroGenau(einzelpreisAnzeige(p, s, i))}
                  {s.preisart === "netto" ? " netto" : ""}
                  {p.lohnart ? ` · ${p.lohnart}` : ""}
                </span>
              )}
            </span>
            <span className="zahlen text-right">{euro(zeilenbetrag(s, i))}</span>
          </li>
        ))}
      </ul>
      <dl className="zahlen mt-3 grid items-center grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-t-2 border-tinte pt-2 text-right">
        <dt className="font-sans text-grau">Netto</dt>
        <dd>{euro(s.netto)}</dd>
        <dt className="font-sans text-grau">MwSt.</dt>
        <dd>{euro(s.steuer)}</dd>
        <dt className="font-sans font-semibold">Gesamt</dt>
        <dd className="text-lg font-semibold leading-6">{euro(s.brutto)}</dd>
      </dl>
    </div>
  );
}
