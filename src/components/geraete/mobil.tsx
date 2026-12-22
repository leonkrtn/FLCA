import Link from "@/components/ort-link";
import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { Karte } from "@/components/mobil/teile";
import { StatusMarke } from "@/components/geraete/teile";
import { aufgabeErledigen } from "@/lib/aktionen/geraete";
import { datum } from "@/lib/format";
import type { Aufgabe, Geraet, ListenGeraet } from "@/lib/geraete/daten";
import { intervallText } from "@/lib/geraete/regeln";

/** Gerät als Karte in den Handy-Apps. */
export function GeraetKarte({ g, href, unter }: { g: ListenGeraet; href: string; unter?: string }) {
  return (
    <Karte href={href}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{g.name}</span>
        <span className="zahlen shrink-0 text-sm text-grau">{g.inventarnummer}</span>
      </span>
      {unter ? <span className="block truncate text-sm text-grau">{unter}</span> : null}
      {g.status !== "in_betrieb" || !g.pruefgerecht ? (
        <span className="mt-1.5 block">
          <StatusMarke status={g.status} pruefgerecht={g.pruefgerecht} />
        </span>
      ) : null}
    </Karte>
  );
}

/** Fällige Pflege mit „Erledigt“: verschwindet sofort, die nächste Fälligkeit setzt der Server. */
export function PflegeKarte({ a, geraet, mitGeraet = true, basis }: { a: Aufgabe; geraet: Pick<Geraet, "id" | "name" | "inventarnummer">; mitGeraet?: boolean; basis: string }) {
  return (
    <Ausblenden>
      <Karte>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">{a.name}</p>
            {mitGeraet ? (
              <Link href={`${basis}/${geraet.id}`} className="block truncate text-sm text-grau underline">
                {geraet.name}
              </Link>
            ) : null}
            <p className="text-sm text-grau">
              {intervallText(a.intervall_wert, a.intervall_einheit)} · fällig {datum(a.naechste_am)}
            </p>
            {a.beschreibung ? <p className="mt-1 text-sm">{a.beschreibung}</p> : null}
          </div>
        </div>
        <Formular aktion={aufgabeErledigen.bind(null, a.id)} ausblenden className="mt-3">
          <Senden className="w-full" vorab="Erledigt">
            Erledigt
          </Senden>
        </Formular>
      </Karte>
    </Ausblenden>
  );
}

/** Aufklappbarer Abschnitt in einer Handy-Akte: Titel groß genug zum Tippen, Inhalt erst auf Wunsch. */
export function MobilBereich({ titel, offen = false, zusatz, children }: { titel: string; offen?: boolean; zusatz?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details open={offen || undefined} className="group bg-weiss">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">{titel}</span>
        <span className="flex items-center gap-2 text-sm text-grau">
          {zusatz}
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </span>
      </summary>
      <div className="border-t border-linie px-4 py-4">{children}</div>
    </details>
  );
}
