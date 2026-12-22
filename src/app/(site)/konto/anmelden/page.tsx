import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KontoAnmeldung } from "@/components/site/konto-anmeldung";
import { einstellungen } from "@/lib/einstellungen";
import { angemeldet } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Anmelden" };

export default async function Anmelden({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  const [{ weiter }, e, konto] = await Promise.all([searchParams, einstellungen(), angemeldet()]);
  const ziel = weiter?.startsWith("/") && !weiter.startsWith("//") ? weiter : "/konto";
  if (konto) redirect(konto.kunde?.name.trim() ? ziel : `/konto/anlegen?weiter=${encodeURIComponent(ziel)}`);
  return (
    <div className="rand pb-24 pt-8 *:max-w-md md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Kundenkonto</p>
      <h1 className="schmal mb-4 text-4xl md:text-5xl">Anmelden</h1>
      {e.kundenkonto.aktiv ? (
        <>
          <p className="mb-8 text-lg">
            Ihre Termine, Rechnungen, Fahrzeuge und Punkte an einem Ort. Ohne Passwort: Wir schicken Ihnen einen Code per E-Mail. Sind Sie schon Kunde bei uns, nehmen Sie
            die Adresse, die wir von Ihnen haben. Sind Sie neu, fragen wir danach nur noch nach Name und Anschrift.
          </p>
          <KontoAnmeldung weiter={ziel} />
        </>
      ) : (
        <p className="text-lg">Das Kundenkonto ist gerade nicht verfügbar.</p>
      )}
    </div>
  );
}
