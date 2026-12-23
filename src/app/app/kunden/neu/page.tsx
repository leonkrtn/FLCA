import { KundeNeuFormular } from "@/components/mobil/kunde-neu";
import { Inhalt, MobilKopf } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { fahrzeugTypen } from "@/lib/kunden";

export const metadata = { title: "Neuer Kunde" };

export default async function AppNeuerKunde() {
  await benutzerMitRecht("kunden");
  const typen = await fahrzeugTypen();
  return (
    <>
      <MobilKopf titel="Neuer Kunde" zurueck="/app" />
      <Inhalt>
        <KundeNeuFormular typen={typen} />
      </Inhalt>
    </>
  );
}
