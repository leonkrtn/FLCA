/**
 * Angaben für Suchmaschinen (schema.org als JSON-LD): Werkstatt mit Anschrift, Telefon, Öffnungszeiten und den
 * Leistungen mit Preis. Google zeigt daraus Öffnungszeiten und Preise in Suche und Maps. Ohne Abhängigkeiten,
 * damit getestet; eingebunden im Layout der Website.
 *
 * Bewusst ohne Bewertungen (aggregateRating): Google wertet selbst eingetragene Sterne bei einem lokalen Betrieb
 * nicht aus und sieht darin eher einen Verstoß gegen seine Regeln. Die Sterne kommen aus dem Google-Profil.
 */

type Fenster = [string, string];

export type StrukturQuelle = {
  siteUrl: string;
  bildUrl?: string;
  firma: { name: string; strasse: string; plz: string; ort: string; telefon: string; email: string; instagram: string };
  oeffnungszeiten: Record<string, Fenster[]>;
  standort?: { lat: number | null; lng: number | null };
  leistungen: { slug: string; name: string; kurz: string; preis_cent: number | null; preis_ab: boolean }[];
};

const TAGE = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const betrag = (cent: number) => (cent / 100).toFixed(2);

export function werkstattDaten(q: StrukturQuelle): Record<string, unknown> {
  const url = q.siteUrl.replace(/\/+$/, "");
  const f = q.firma;
  const zeiten = TAGE.flatMap((tag, i) =>
    (q.oeffnungszeiten[String(i + 1)] ?? [])
      .filter(([von, bis]) => /^\d{2}:\d{2}$/.test(von) && /^\d{2}:\d{2}$/.test(bis) && von < bis)
      .map(([von, bis]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: `https://schema.org/${tag}`, opens: von, closes: bis })),
  );
  // Nur Leistungen mit Preis: „Preis auf Anfrage“ ist für die Suche keine Angabe.
  const angebote = q.leistungen
    .filter((l) => l.preis_cent !== null && l.preis_cent > 0)
    .map((l) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: l.name, ...(l.kurz.trim() && { description: l.kurz.trim() }), url: `${url}/leistungen/${l.slug}` },
      priceCurrency: "EUR",
      // „ab“-Preise als Mindestpreis, sonst Festpreis (Endpreis inkl. MwSt., wie auf der Website)
      ...(l.preis_ab
        ? { priceSpecification: { "@type": "PriceSpecification", minPrice: betrag(l.preis_cent!), priceCurrency: "EUR", valueAddedTaxIncluded: true } }
        : { price: betrag(l.preis_cent!) }),
    }));
  const insta = f.instagram.trim().replace(/^@/, "");
  return {
    "@context": "https://schema.org",
    "@type": "AutoRepair",
    "@id": `${url}/#werkstatt`,
    name: f.name,
    url: `${url}/`,
    ...(q.bildUrl && { image: q.bildUrl }),
    ...(f.telefon.trim() && { telephone: f.telefon.trim() }),
    ...(f.email.trim() && { email: f.email.trim() }),
    address: { "@type": "PostalAddress", streetAddress: f.strasse, postalCode: f.plz, addressLocality: f.ort, addressCountry: "DE" },
    ...(q.standort?.lat != null && q.standort?.lng != null && { geo: { "@type": "GeoCoordinates", latitude: q.standort.lat, longitude: q.standort.lng } }),
    ...(zeiten.length && { openingHoursSpecification: zeiten }),
    ...(insta && { sameAs: [`https://www.instagram.com/${insta}/`] }),
    ...(angebote.length && { hasOfferCatalog: { "@type": "OfferCatalog", name: "Leistungen", itemListElement: angebote } }),
  };
}

/** Für `<script type="application/ld+json">`: „<“ maskiert, damit ein Name wie „</script>“ das Skript nicht beendet. */
export function alsJsonLd(daten: unknown): string {
  return JSON.stringify(daten).replace(/</g, "\\u003c");
}
