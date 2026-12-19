import type { TreueStand } from "@/lib/treue/daten";
import type { Stufe } from "@/lib/treue/regeln";

/** Was eine Stufe bringt, in einem Satz. */
export function vorteile(s: Stufe, anzahlungAktiv: boolean): string {
  const teile = [s.ohneAnzahlung && anzahlungAktiv ? "keine Anzahlung bei Online-Terminen" : "", s.rabattProzent ? `${s.rabattProzent} % auf Arbeitslohn` : ""].filter(Boolean);
  return teile.length ? teile.join(", ") : "Ihre Treue zählt";
}

/**
 * Stufen wie bei einem Buchungsportal: Fortschritt bis zur nächsten Stufe, darunter alle Stufen mit ihren
 * Vorteilen. Ein „nicht erschienen“ setzt die Besuche zurück; das steht dabei, damit es keine Überraschung ist.
 */
export function Stufen({ stand, anzahlungAktiv }: { stand: TreueStand; anzahlungAktiv: boolean }) {
  const stufen = [...stand.stufen].sort((a, b) => a.ab - b.ab);
  const ziel = stand.naechste?.stufe.ab ?? stufen.at(-1)?.ab ?? 1;
  const anteil = Math.min(100, Math.round((stand.besuche / Math.max(1, ziel)) * 100));
  return (
    <section className="rounded-lg bg-flaeche p-5 md:p-6" aria-labelledby="stufe-titel">
      <p className="text-sm text-grau">Ihre Stufe</p>
      <h2 id="stufe-titel" className="schmal text-3xl">
        {stand.stufe?.name ?? "Neukunde"}
      </h2>
      <p className="mt-1">{stand.stufe ? vorteile(stand.stufe, anzahlungAktiv) : "Mit jedem Besuch kommen Sie der ersten Stufe näher."}</p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-boden" role="progressbar" aria-valuemin={0} aria-valuemax={ziel} aria-valuenow={stand.besuche} aria-label="Besuche bis zur nächsten Stufe">
        <div className="h-full rounded-full bg-tinte" style={{ width: `${anteil}%` }} />
      </div>
      <p className="mt-2 text-sm">
        <span className="zahlen font-semibold">{stand.besuche}</span> {stand.besuche === 1 ? "Besuch" : "Besuche"}
        {stand.naechste ? ` · noch ${stand.naechste.fehlen} bis ${stand.naechste.stufe.name}` : " · höchste Stufe erreicht"}
      </p>
      <ol className="mt-5 grid gap-2">
        {stufen.map((s) => {
          const erreicht = stand.besuche >= s.ab;
          return (
            <li key={s.ab} className={`flex items-baseline justify-between gap-4 rounded-md px-3 py-2 ${erreicht ? "bg-boden" : ""}`}>
              <span className={erreicht ? "font-semibold" : "text-grau"}>
                {s.name} <span className="text-sm font-normal text-grau">ab {s.ab} Besuchen</span>
              </span>
              <span className={`text-right text-sm ${erreicht ? "" : "text-grau"}`}>{vorteile(s, anzahlungAktiv)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-grau">Es zählen erledigte Termine seit Ihrer Anmeldung. Erscheinen Sie zu einem Termin nicht, beginnt die Zählung von vorn.</p>
    </section>
  );
}
