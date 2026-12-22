import type { Metadata } from "next";
import Link from "next/link";
import { AbmeldenKnopf, DatenFormular } from "@/components/site/konto-aktionen";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Meine Daten" };

export default async function KontoDaten() {
  const k = await kontoPflicht();
  const { name, telefon, strasse, plz, ort } = k.kunde;
  return (
    <div className="grid gap-10">
      <DatenFormular daten={{ name, telefon, strasse, plz, ort }} email={k.kunde.email || k.email} />
      <section className="grid max-w-xl gap-3 rounded-lg bg-flaeche p-5">
        <AbmeldenKnopf />
        <p className="text-sm text-grau">
          Konto löschen? Schreiben Sie uns eine kurze Mail. Rechnungen müssen wir gesetzlich aufbewahren, alles andere löschen wir. Mehr in der{" "}
          <Link href="/datenschutz" className="underline">
            Datenschutzerklärung
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
