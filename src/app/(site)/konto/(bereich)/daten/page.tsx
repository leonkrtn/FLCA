import type { Metadata } from "next";
import Link from "next/link";
import { AbmeldenKnopf, DatenFormular } from "@/components/site/konto-aktionen";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Meine Daten" };

export default async function KontoDaten({ searchParams }: { searchParams: Promise<{ neu?: string }> }) {
  const [k, { neu }] = await Promise.all([kontoPflicht(), searchParams]);
  const { name, telefon, strasse, plz, ort } = k.kunde;
  return (
    <div className="grid gap-10">
      {neu ? <p className="max-w-xl text-lg">Willkommen. Bitte ergänzen Sie kurz Ihre Angaben, dann geht es weiter.</p> : null}
      <DatenFormular daten={{ name, telefon, strasse, plz, ort }} email={k.kunde.email || k.email} neu={Boolean(neu)} />
      {neu ? null : (
        <section className="grid max-w-xl gap-3 border-t border-linie pt-6">
          <AbmeldenKnopf />
          <p className="text-sm text-grau">
            Konto löschen? Schreiben Sie uns eine kurze Mail. Rechnungen müssen wir gesetzlich aufbewahren, alles andere löschen wir. Mehr in der{" "}
            <Link href="/datenschutz" className="underline">
              Datenschutzerklärung
            </Link>
            .
          </p>
        </section>
      )}
    </div>
  );
}
