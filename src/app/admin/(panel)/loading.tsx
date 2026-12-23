import { AbschnittSkelett, KachelnSkelett, KopfSkelett, Laedt } from "@/components/skelett";

/**
 * Übersicht der Verwaltung. Die Seitenleiste bleibt stehen, rechts erscheinen sofort die Kästen in ihrer
 * späteren Anordnung. Listen- und Detailseiten haben eigene Platzhalter in ihren Ordnern.
 */
export default function Laden() {
  return (
    <Laedt>
      <KopfSkelett />
      <div className="mb-6">
        <KachelnSkelett zahl={5} className="lg:grid-cols-3" />
      </div>
      <div className="spalten">
        <div>
          <AbschnittSkelett zeilen={4} />
          <AbschnittSkelett zeilen={3} />
        </div>
        <div>
          <AbschnittSkelett zeilen={1} />
          <AbschnittSkelett zeilen={2} />
        </div>
      </div>
    </Laedt>
  );
}
