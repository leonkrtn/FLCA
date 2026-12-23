import { Marke } from "@/components/admin/ui";
import Link from "@/components/ort-link";
import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { Karte, Zeile } from "@/components/mobil/teile";
import { StatusMarke } from "@/components/geraete/teile";
import { aufgabeErledigen } from "@/lib/aktionen/geraete";
import { datum } from "@/lib/format";
import type { Aufgabe, Geraet, ListenGeraet } from "@/lib/geraete/daten";
import { intervallText } from "@/lib/geraete/regeln";

/** Gerät als Zeile einer Liste in den Handy-Apps. Eine Marke gibt es nur, wenn etwas ist. */
export function GeraetZeile({ g, href, unter }: { g: ListenGeraet; href: string; unter?: string }) {
  return (
    <Zeile
      href={href}
      titel={g.name}
      unter={[g.inventarnummer, unter].filter(Boolean).join(" · ")}
      rechts={
        g.status !== "in_betrieb" ? (
          <StatusMarke status={g.status} pruefgerecht />
        ) : !g.pruefgerecht ? (
          <Marke ton="rot">Prüfung überfällig</Marke>
        ) : null
      }
      pfeil
    />
  );
}

/** Fällige Pflege mit „Erledigt“: verschwindet sofort, die nächste Fälligkeit setzt der Server. */
export function PflegeKarte({ a, geraet, mitGeraet = true, basis }: { a: Aufgabe; geraet: Pick<Geraet, "id" | "name" | "inventarnummer">; mitGeraet?: boolean; basis: string }) {
  return (
    <Ausblenden className="grid">
      <Karte className="grid content-between">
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
