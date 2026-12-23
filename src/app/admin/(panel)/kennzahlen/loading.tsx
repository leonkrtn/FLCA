import { AbschnittSkelett, KachelnSkelett, KopfSkelett, Laedt, TabelleSkelett } from "@/components/skelett";

/** Kopf mit Monatsknöpfen, sechs Kacheln, offene Rechnungen, Tabelle der Monate (wie die Seite). */
export default function Laden() {
  return (
    <Laedt>
      <KopfSkelett band knopf={false} />
      <div className="mb-6">
        <KachelnSkelett zahl={6} className="lg:grid-cols-3" />
      </div>
      <AbschnittSkelett zeilen={2} />
      <TabelleSkelett zeilen={12} spalten={7} />
    </Laedt>
  );
}
