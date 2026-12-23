import type { Metadata } from "next";
import Link from "next/link";
import { Gruppe } from "@/components/mobil/teile";
import { AbmeldenKnopf, DatenFormular } from "@/components/site/konto-aktionen";
import { KontoKarte } from "@/components/site/konto-ui";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Meine Daten" };

export default async function KontoDaten() {
  const k = await kontoPflicht();
  const { name, telefon, strasse, plz, ort } = k.kunde;
  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
      <Gruppe titel="Name und Anschrift">
        <KontoKarte>
          <DatenFormular daten={{ name, telefon, strasse, plz, ort }} email={k.kunde.email || k.email} />
        </KontoKarte>
      </Gruppe>
      <Gruppe titel="Konto">
        <AbmeldenKnopf />
        <p className="mt-2 px-1 text-sm text-grau">
          Konto löschen? Schreiben Sie uns eine kurze Mail. Rechnungen müssen wir gesetzlich aufbewahren, alles andere löschen wir. Mehr in der{" "}
          <Link href="/datenschutz" className="underline">
            Datenschutzerklärung
          </Link>
          .
        </p>
      </Gruppe>
    </div>
  );
}
