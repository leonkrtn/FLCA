import { AppSuche } from "@/components/mobil/app-suche";
import { Inhalt } from "@/components/mobil/teile";
import { Leer } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";

export const metadata = { title: "Suche" };

/** Suche für sich: hinter der Lupe im Kopf und der Ort, an den „zurück“ von einem Treffer führt. */
export default async function Suche() {
  await benutzerMitRecht("termine");
  return (
    <AppSuche>
      <Inhalt>
        <Leer>Name, Telefon, Kennzeichen, Auftrags- oder Rechnungsnummer eingeben. Auch bezahlte Rechnungen und alte Termine werden gefunden.</Leer>
      </Inhalt>
    </AppSuche>
  );
}
