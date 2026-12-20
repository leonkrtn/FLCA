import type { Metadata } from "next";
import Link from "next/link";
import { AbmeldenKnopf } from "@/components/site/konto-aktionen";
import { Karte, ListenLink } from "@/components/site/konto-ui";
import { einstellungen } from "@/lib/einstellungen";
import { telHref, whatsappHref } from "@/lib/format";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Mehr" };

/**
 * Am Handy hat die Leiste unten nur Platz für vier Bereiche; der Rest, Kontakt und Abmelden stehen hier.
 * Am Rechner führen die Reiter oben ohnehin überall hin, die Seite schadet dort aber nicht.
 */
export default async function KontoMehr() {
  const [k, e] = await Promise.all([kontoPflicht(), einstellungen()]);
  const bereiche: [string, string, string][] = [
    ["/konto/rechnungen", "Rechnungen", "Alle Rechnungen als PDF"],
    ["/konto/einlagerung", "Einlagerung", "Ihre Räder bei uns, mit Profiltiefe und Fotos"],
    ...(e.treue.aktiv ? ([["/konto/praemien", "Prämien", "Punkte einlösen, Ihre Stufe"]] as [string, string, string][]) : []),
    ["/konto/daten", "Meine Daten", k.kunde.email || k.email],
    // Widerrufsfunktion (§ 356a BGB) auch dort, wo Kunden ihre Verträge sehen
    ["/vertrag-widerrufen", "Vertrag widerrufen", "Online geschlossenen Vertrag in 14 Tagen widerrufen"],
  ];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Karte titel="Bereiche">
        <ul className="grid gap-2">
          {bereiche.map(([href, titel, unter]) => (
            <li key={href}>
              <ListenLink href={href} titel={titel} unter={unter} />
            </li>
          ))}
        </ul>
      </Karte>
      <Karte titel="Kontakt">
        <p className="mb-4 text-grau">
          {e.firma.strasse}, {e.firma.plz} {e.firma.ort}
        </p>
        <div className="knopfreihe">
          <Link href="/termin" className="knopf knopf-rot">
            Termin anfragen
          </Link>
        </div>
        <div className="knopfreihe mt-3">
          <a href={telHref(e.firma.telefon)} className="knopf knopf-rahmen">
            Anrufen
          </a>
          <a href={whatsappHref(e.firma.whatsapp, "Hallo, ich hätte eine Frage zu meinem Auto:")} className="knopf knopf-rahmen" rel="noopener noreferrer">
            WhatsApp
          </a>
        </div>
      </Karte>
      <div className="grid justify-items-start gap-3 md:col-span-2">
        <AbmeldenKnopf />
      </div>
    </div>
  );
}
