import { NachTastatur } from "@/components/nach-tastatur";
import type { Viewport } from "next";
import { CookieHinweis } from "@/components/site/cookie-hinweis";
import { Fuss } from "@/components/site/fuss";
import { Kopf } from "@/components/site/kopf";
import { MobilLeiste } from "@/components/site/mobil-leiste";
import halle from "@/assets/halle-lancia.jpg";
import { einstellungen } from "@/lib/einstellungen";
import { ENV } from "@/lib/env";
import { weich } from "@/lib/fehler";
import { oeffentlicheLeistungen } from "@/lib/inhalte";
import { alsJsonLd, werkstattDaten } from "@/lib/strukturdaten";

export const viewport: Viewport = { themeColor: "#0b0b0c" };

/** Öffentliche Website im dunklen Design (Klasse „dunkel“ dreht die Farbwerte, siehe globals.css). */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [e, leistungen] = await Promise.all([einstellungen(), weich(oeffentlicheLeistungen(), [], "Website: Leistungen für Strukturdaten")]);
  // Angaben für Google (Öffnungszeiten, Preise, Anschrift) auf jeder Seite: Die Suche liest sie von der Seite,
  // auf der sie landet. Bild und Adresse stets absolut.
  const strukturdaten = werkstattDaten({
    siteUrl: ENV.siteUrl,
    bildUrl: new URL(halle.src, ENV.siteUrl).toString(),
    firma: e.firma,
    oeffnungszeiten: e.oeffnungszeiten,
    standort: e.standort,
    leistungen,
  });
  return (
    <div className="dunkel min-h-dvh">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: alsJsonLd(strukturdaten) }} />
      <Kopf module={e.module} konto={e.kundenkonto.aktiv} telefon={e.firma.telefon} oeffnungszeiten={e.oeffnungszeiten} />
      <main>{children}</main>
      <Fuss e={e} />
      <NachTastatur />
      <CookieHinweis />
      <MobilLeiste telefon={e.firma.telefon} whatsapp={e.firma.whatsapp} />
    </div>
  );
}
