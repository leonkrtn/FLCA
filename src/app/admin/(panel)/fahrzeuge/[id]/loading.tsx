import { AbschnittSkelett, KopfSkelett, Laedt, S } from "@/components/skelett";

/** Fahrzeugakte: Kennzahlen oben, links die Historie, rechts die schmalen Kästen. */
export default function Laden() {
  return (
    <Laedt>
      <KopfSkelett />
      <S className="mb-8 h-24 w-full" />
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <AbschnittSkelett zeilen={8} />
        <div>
          <AbschnittSkelett zeilen={2} />
          <AbschnittSkelett zeilen={3} />
        </div>
      </div>
    </Laedt>
  );
}
