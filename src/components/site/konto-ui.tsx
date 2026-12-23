import { ZeilenPfeil } from "@/components/mobil/teile";
import { Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { datumTeile } from "@/lib/format";
import { berlinDatum } from "@/lib/zeit";

/**
 * Bausteine, die es nur im Kundenkonto gibt. Alles andere (Überschriften, Listen, Knöpfe, Stände) sind dieselben wie in
 * den Apps (`Gruppe`, `Zeile`, `Angaben`, `Marke`); dunkel werden sie über die Farbwerte von `.konto-app`.
 * Ohne "use client", damit Seiten sie direkt nutzen können.
 */

/** Karte auf dem dunklen Grund. `voll`: so hoch wie die Karte daneben. */
export function KontoKarte({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`karte bg-weiss p-4 ${className}`}>{children}</div>;
}

/** Stand eines Termins in der passenden Farbe: grün zugesagt, gelb wartet noch, sonst ruhig. */
export function TerminMarke({ stand }: { stand: string }) {
  return <Marke ton={stand === "Bestätigt" || stand === "In Arbeit" ? "ok" : stand === "Angefragt" || stand === "Termin folgt" ? "warnung" : "hell"}>{stand}</Marke>;
}

/** Datum als helle Kachel: Wochentag, große Tageszahl, Monat (Jahr nur, wenn es nicht das laufende ist). Immer gleich groß. */
export function DatumKachel({ wert }: { wert: string | null }) {
  const kachel = "grid h-24 w-[4.5rem] shrink-0 place-content-center justify-items-center rounded text-center leading-none";
  if (!wert) {
    return (
      <div className={`${kachel} bg-boden text-sm font-semibold leading-tight text-grau`}>
        Termin
        <br />
        folgt
      </div>
    );
  }
  const t = datumTeile(wert);
  const anderesJahr = t.jahr !== berlinDatum().slice(0, 4);
  return (
    <div className={`${kachel} bg-tinte text-boden`}>
      <span className="text-sm">{t.wochentag.replace(".", "")}</span>
      <span className="zahlen schmal my-1 text-4xl">{t.tag}</span>
      <span className="text-sm">
        {t.monat.replace(".", "")}
        {anderesJahr ? ` ${t.jahr.slice(2)}` : ""}
      </span>
    </div>
  );
}

/** Zeile einer Liste, die eine Datei öffnet (Rechnung); sieht aus wie `Zeile`. */
export function DateiZeile({ href, titel, unter, rechts }: { href: string; titel: React.ReactNode; unter?: React.ReactNode; rechts?: React.ReactNode }) {
  return (
    <li>
      <DateiKnopf art="datei" href={href} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-papier active:bg-papier">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{titel}</span>
          {unter ? <span className="zahlen block truncate text-sm text-grau">{unter}</span> : null}
        </span>
        {rechts ? <span className="flex shrink-0 items-center gap-2">{rechts}</span> : null}
        <ZeilenPfeil />
      </DateiKnopf>
    </li>
  );
}

export function KontoLeer({ children }: { children: React.ReactNode }) {
  return <p className="karte bg-weiss px-4 py-8 text-center text-grau">{children}</p>;
}
