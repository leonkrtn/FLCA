import { AbschnittSkelett, KopfSkelett, Laedt, S, TabelleSkelett } from "@/components/skelett";

/** Kopf mit Monatsknöpfen, sechs Kacheln, offene Rechnungen, Tabelle der Monate (wie die Seite). */
export default function Laden() {
  return (
    <Laedt>
      <KopfSkelett />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="bg-weiss p-4 md:p-6">
            <S className="h-4 w-32" />
            <S className="mt-2 h-9 w-28" />
            <S className="mt-2 h-4 w-40" />
          </div>
        ))}
      </div>
      <AbschnittSkelett zeilen={2} />
      <TabelleSkelett zeilen={12} spalten={7} />
    </Laedt>
  );
}
