import type { Metadata } from "next";
import Link from "next/link";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import { AbmeldenKnopf } from "@/components/site/konto-aktionen";
import { einstellungen } from "@/lib/einstellungen";
import { telHref, whatsappHref } from "@/lib/format";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Mehr" };

/**
 * Am Handy hat die Leiste unten nur Platz für vier Bereiche; der Rest, Kontakt, Abmelden und die Pflichtlinks aus dem
 * Seitenfuß (dort ausgeblendet) stehen hier. Am Rechner führen die Reiter oben ohnehin überall hin.
 */
export default async function KontoMehr() {
  const [k, e] = await Promise.all([kontoPflicht(), einstellungen()]);
  const liste = (eintraege: [string, string][]) => (
    <ul className="liste">
      {eintraege.map(([href, titel]) => (
        <Zeile key={href} href={href} titel={titel} pfeil />
      ))}
    </ul>
  );
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <Gruppe titel="Ihr Konto">
        {liste([...(e.treue.aktiv ? ([["/konto/rechnungen", "Rechnungen"]] as [string, string][]) : []), ["/konto/einlagerung", "Einlagerung"], ["/konto/daten", "Meine Daten"]])}
      </Gruppe>
      <Gruppe titel="Werkstatt">
        <div className="knopfreihe [--knopf-b:45%]">
          <Link href="/termin" className="knopf knopf-rot col-span-full">
            Termin anfragen
          </Link>
          <a href={telHref(e.firma.telefon)} className="knopf knopf-rahmen">
            Anrufen
          </a>
          <a href={whatsappHref(e.firma.whatsapp, "Hallo, ich hätte eine Frage zu meinem Auto:")} className="knopf knopf-rahmen" rel="noopener noreferrer">
            WhatsApp
          </a>
        </div>
        <p className="mt-2 px-1 text-sm text-grau">
          {e.firma.strasse}, {e.firma.plz} {e.firma.ort}
        </p>
      </Gruppe>
      <Gruppe titel="Rechtliches">
        {liste([
          // Widerrufsfunktion (§ 356a BGB) auch dort, wo Kunden ihre Verträge sehen
          ["/vertrag-widerrufen", "Vertrag widerrufen"],
          ["/widerruf", "Widerrufsbelehrung"],
          ["/agb", "AGB"],
          ["/datenschutz", "Datenschutz"],
          ["/impressum", "Impressum"],
        ])}
      </Gruppe>
      <Gruppe titel="Anmeldung">
        <p className="mb-2 truncate px-1 text-sm text-grau">Angemeldet als {k.kunde.email || k.email}</p>
        <AbmeldenKnopf />
      </Gruppe>
    </div>
  );
}
