import Link from "@/components/ort-link";
import { Marke } from "@/components/admin/ui";
import { datum } from "@/lib/format";
import { type Faelligkeit, type GeraetStatus, STATUS_TEXT, type Stufe } from "@/lib/geraete/regeln";

const TON: Record<GeraetStatus, "ok" | "rot" | "warnung" | "hell"> = { in_betrieb: "ok", defekt: "rot", schaden: "warnung", ausgemustert: "hell" };

export function StatusMarke({ status, pruefgerecht = true }: { status: GeraetStatus; pruefgerecht?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Marke ton={TON[status]}>{STATUS_TEXT[status]}</Marke>
      {!pruefgerecht && status !== "ausgemustert" ? <Marke ton="rot">Prüfung überfällig</Marke> : null}
    </span>
  );
}

const STUFE_TEXT: Record<Stufe, string> = { ueberfaellig: "überfällig", bald: "bald", spaeter: "später" };

export function StufeMarke({ stufe }: { stufe: Stufe }) {
  return <Marke ton={stufe === "ueberfaellig" ? "rot" : stufe === "bald" ? "warnung" : "hell"}>{STUFE_TEXT[stufe]}</Marke>;
}

/** Liste der Fälligkeiten: am Handy Karten, ab md eine dichte Zeile. `basis` = Pfad zur Geräteakte. */
export function FaelligListe({ liste, basis, leer = "Nichts fällig." }: { liste: Faelligkeit[]; basis: string; leer?: string }) {
  if (!liste.length) return <p className="py-6 text-center text-grau">{leer}</p>;
  return (
    <ul className="divide-y divide-linie">
      {liste.map((f) => {
        const ziel = f.geraetId ? `${basis}/${f.geraetId}${f.art === "aufgabe" ? "?bereich=instandhaltung" : f.art === "kuendigung" || f.art === "vertragsende" ? "?bereich=vertraege" : f.art === "update" ? "?bereich=software" : f.art === "unterweisung" ? "?bereich=dokumente" : f.art === "leasing" ? "?bereich=finanzen" : ""}` : null;
        const inhalt = (
          <>
            <span className="zahlen hidden w-24 shrink-0 text-sm font-semibold sm:block">{datum(f.datum)}</span>
            <span className="min-w-0 flex-1">
              {/* Am Handy steht das Datum über dem Titel, sonst bliebe für den Titel nur eine schmale Spalte */}
              <span className="zahlen block text-xs font-semibold text-grau sm:hidden">{datum(f.datum)}</span>
              <span className="block font-semibold">{f.titel}</span>
              {f.detail ? <span className="block truncate text-sm text-grau">{f.detail}</span> : null}
            </span>
            <StufeMarke stufe={f.stufe} />
          </>
        );
        return (
          <li key={f.schluessel}>
            {ziel ? (
              <Link href={ziel} className="flex min-h-14 items-center gap-3 py-2.5 hover:bg-papier">
                {inhalt}
              </Link>
            ) : (
              <div className="flex min-h-14 items-center gap-3 py-2.5">{inhalt}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Begriff und Wert untereinander (Kopfdaten einer Akte); leere Werte fallen weg. */
export function Daten({ eintraege, spalten = 2 }: { eintraege: [string, React.ReactNode][]; spalten?: 2 | 3 }) {
  const liste = eintraege.filter(([, w]) => w !== null && w !== undefined && w !== "" && w !== false);
  if (!liste.length) return null;
  return (
    <dl className={`grid gap-x-6 gap-y-3 ${spalten === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"}`}>
      {liste.map(([k, w]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-grau">{k}</dt>
          <dd className="mt-0.5 break-words">{w}</dd>
        </div>
      ))}
    </dl>
  );
}
