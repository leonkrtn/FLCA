import { AbschnittSkelett, KachelnSkelett, KopfSkelett, Laedt } from "@/components/skelett";

/** Fahrzeugakte: Kennzahlen oben, links die Historie, rechts die schmalen Kästen. */
export default function Laden() {
  return (
    <Laedt>
      <KopfSkelett zurueck />
      <div className="mb-6">
        <KachelnSkelett />
      </div>
      <div className="spalten">
        <AbschnittSkelett zeilen={8} />
        <div>
          <AbschnittSkelett zeilen={2} />
          <AbschnittSkelett zeilen={3} />
        </div>
      </div>
    </Laedt>
  );
}
