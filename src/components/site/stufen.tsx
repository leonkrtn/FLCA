import { Marke } from "@/components/admin/ui";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import { besucheText } from "@/lib/konto/regeln";
import type { TreueStand } from "@/lib/treue/daten";
import type { Stufe } from "@/lib/treue/regeln";

/** Was eine Stufe bringt, in einem Satz. */
export function vorteile(s: Stufe, anzahlungAktiv: boolean): string {
  const teile = [s.rabattProzent ? `${s.rabattProzent} % auf Arbeitslohn` : "", s.ohneAnzahlung && anzahlungAktiv ? "keine Anzahlung" : ""].filter(Boolean);
  return teile.length ? teile.join(", ") : "Ihre Treue zählt";
}

/** Balken bis zur nächsten Stufe, auf der Übersicht und bei den Prämien derselbe. */
export function Fortschritt({ stand }: { stand: TreueStand }) {
  const ziel = stand.naechste?.stufe.ab ?? [...stand.stufen].sort((a, b) => a.ab - b.ab).at(-1)?.ab ?? 1;
  const anteil = Math.min(100, Math.round((stand.besuche / Math.max(1, ziel)) * 100));
  return (
    <span className="mt-3 block">
      <span className="block h-1.5 overflow-hidden rounded-full bg-boden" role="progressbar" aria-valuemin={0} aria-valuemax={ziel} aria-valuenow={stand.besuche} aria-label="Besuche bis zur nächsten Stufe">
        <span className="block h-full rounded-full bg-tinte" style={{ width: `${anteil}%` }} />
      </span>
      <span className="mt-2 block text-sm text-grau">{stand.naechste ? `Noch ${besucheText(stand.naechste.fehlen)} bis ${stand.naechste.stufe.name}` : "Höchste Stufe erreicht"}</span>
    </span>
  );
}

/**
 * Alle Stufen mit ihren Vorteilen. Ein „nicht erschienen“ setzt die Besuche zurück; das steht dabei, damit es keine
 * Überraschung ist.
 */
export function Stufen({ stand, anzahlungAktiv }: { stand: TreueStand; anzahlungAktiv: boolean }) {
  const stufen = [...stand.stufen].sort((a, b) => a.ab - b.ab);
  return (
    <Gruppe titel="Stufen">
      <ul className="liste">
        {stufen.map((s) => (
          <Zeile
            key={s.ab}
            titel={s.name}
            unter={vorteile(s, anzahlungAktiv)}
            rechts={
              s.ab === stand.stufe?.ab ? <Marke ton="ok">Ihre Stufe</Marke> : <span className="zahlen text-sm text-grau">ab {besucheText(s.ab, true)}</span>
            }
          />
        ))}
      </ul>
      <p className="mt-2 px-1 text-sm text-grau">Es zählen erledigte Termine seit Ihrer Anmeldung. Erscheinen Sie zu einem Termin nicht, beginnt die Zählung von vorn.</p>
    </Gruppe>
  );
}
