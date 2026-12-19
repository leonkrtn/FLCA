import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { einloesungBearbeiten } from "@/lib/aktionen/praemien";
import { datum } from "@/lib/format";
import type { Einloesung } from "@/lib/treue/daten";

/** Offene Prämie eines Kunden mit „Ausgegeben“ und „Stornieren“ (Kundenakte, Termin, Prämienliste). */
export function OffenePraemie({ e, kunde }: { e: Einloesung; kunde?: React.ReactNode }) {
  return (
    <Ausblenden als="li" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {e.name} <span className="ml-2 font-normal tabular-nums text-grau">Code {e.code}</span>
        </p>
        <p className="text-sm text-grau">
          {kunde ? <>{kunde} · </> : null}
          <span className="tabular-nums">{e.punkte.toLocaleString("de-DE")} Punkte</span> · eingelöst am {datum(e.erstellt_am)}
        </p>
      </div>
      <div className="knopfreihe shrink-0">
        <Formular aktion={einloesungBearbeiten.bind(null, e.id, "eingeloest")} ausblenden>
          <Senden klein vorab="Ausgegeben">
            Ausgegeben
          </Senden>
        </Formular>
        <Formular aktion={einloesungBearbeiten.bind(null, e.id, "storniert")} ausblenden bestaetigen={`„${e.name}“ stornieren? Die ${e.punkte} Punkte gehen zurück an den Kunden.`}>
          <Senden klein art="rahmen" vorab="Storniert">
            Stornieren
          </Senden>
        </Formular>
      </div>
    </Ausblenden>
  );
}
