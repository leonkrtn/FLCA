import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KontoAnlegen } from "@/components/site/konto-anlegen";
import { angemeldet } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Konto anlegen" };

/** Nach dem ersten Code: Name und Anschrift. Erst mit dem Absenden entsteht der Kunde in der Kartei. */
export default async function Anlegen({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  const [{ weiter }, konto] = await Promise.all([searchParams, angemeldet()]);
  const ziel = weiter?.startsWith("/") && !weiter.startsWith("//") ? weiter : "/konto";
  if (!konto) redirect("/konto/anmelden");
  if (konto.kunde?.name.trim()) redirect(ziel);
  return (
    <div className="rand pb-24 pt-8 *:max-w-xl md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Kundenkonto</p>
      <h1 className="schmal mb-4 text-4xl md:text-5xl">Konto anlegen</h1>
      <p className="mb-8 text-lg">Willkommen! Bitte noch Name und Anschrift, dann ist Ihr Konto fertig. Wir brauchen beides für Aufträge und Rechnungen.</p>
      <KontoAnlegen email={konto.email} weiter={ziel} />
    </div>
  );
}
