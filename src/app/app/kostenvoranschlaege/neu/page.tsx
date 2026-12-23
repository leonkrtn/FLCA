import { BelegStart } from "@/components/admin/beleg-start";
import { Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { kundenSuchen } from "@/lib/kunden";

export const metadata = { title: "Neuer Kostenvoranschlag" };

export default async function AppNeuerKostenvoranschlag() {
  await benutzerMitRecht("rechnungen");
  const zuletzt = await kundenSuchen("", 8);
  return (
    <>
      <MobilKopf titel="Kostenvoranschlag" zurueck="/app/kostenvoranschlaege" />
      <Inhalt>
        <Karte>
          <BelegStart art="kostenvoranschlag" ort="app" zuletzt={zuletzt} />
        </Karte>
      </Inhalt>
    </>
  );
}
