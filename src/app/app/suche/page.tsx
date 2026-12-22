import { AppSuche } from "@/components/mobil/app-suche";
import { MobilKopf } from "@/components/mobil/teile";
import { HerkunftMerken } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";

export const metadata = { title: "Suche" };

/** Suche für sich: von „Mehr“ aus und der Ort, an den „zurück“ von einem Treffer führt. */
export default async function Suche() {
  await benutzerMitRecht("termine");
  return (
    <>
      <MobilKopf titel="Suche" unter="Kunden, Fahrzeuge, Termine, Belege" zurueck="/app" />
      <HerkunftMerken href="/app/suche" />
      <AppSuche wiederholen>
        <p className="px-4 py-10 text-center text-grau">Name, Telefon, Kennzeichen, Auftrags- oder Rechnungsnummer eingeben. Auch bezahlte Rechnungen und alte Termine werden gefunden.</p>
      </AppSuche>
    </>
  );
}
