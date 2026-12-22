import { Formular, Senden } from "@/components/admin/formular";
import { AuswahlFeld } from "@/components/auswahl-feld";
import { zuteilenAktion } from "@/lib/aktionen/termine";

/**
 * Termin einer Person geben. Passt es nicht (belegt, frei, darf die Arbeit nicht), nennt die Meldung den Grund und
 * bietet „Trotzdem speichern“ an, wie im Kalender der Verwaltung.
 */
export function Zuteilen({ terminId, person, team }: { terminId: string; person: string | null; team: { id: string; name: string }[] }) {
  return (
    <Formular aktion={zuteilenAktion.bind(null, terminId)}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <AuswahlFeld name="mitarbeiter" defaultValue={person ?? ""} className="feld" aria-label="Mitarbeiter">
          <option value="">niemand</option>
          {team.map((p) => (
            <option key={p.id} value={p.id}>{p.name || "ohne Namen"}</option>
          ))}
        </AuswahlFeld>
        <Senden art="rahmen" vorab="Zugeteilt">Zuteilen</Senden>
      </div>
    </Formular>
  );
}
