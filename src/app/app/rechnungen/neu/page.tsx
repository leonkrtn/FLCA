import { BelegStart } from "@/components/admin/beleg-start";
import { Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { kundenSuchen } from "@/lib/kunden";

export const metadata = { title: "Neue Rechnung" };

export default async function AppNeueRechnung() {
  await benutzerMitRecht("rechnungen");
  const zuletzt = await kundenSuchen("", 8);
  return (
    <>
      <MobilKopf titel="Neue Rechnung" zurueck="/app/rechnungen" />
      <Inhalt>
        <Karte>
          <BelegStart art="rechnung" ort="app" zuletzt={zuletzt} />
        </Karte>
      </Inhalt>
    </>
  );
}
