/** Web-App-Manifest je Bereich. Eigenes Icon, eigener Name, eigene Startseite auf dem Home-Bildschirm. */
const TEXTE = {
  app: { name: "FLC Werkstatt", kurz: "Werkstatt", beschreibung: "Termine, Anfragen und Rechnungen von FLC Automotive", farbe: "#191817" },
  team: { name: "FLC Team", kurz: "FLC Team", beschreibung: "Arbeitszeiten, Aufträge und Urlaub bei FLC Automotive", farbe: "#191817" },
  // Kundenkonto im dunklen Stil der Website
  konto: { name: "FLC Automotive", kurz: "FLC Konto", beschreibung: "Ihre Termine, Rechnungen, Fahrzeuge und Punkte bei FLC Automotive", farbe: "#262423" },
};

export function manifest(art: "app" | "team" | "konto") {
  const t = TEXTE[art];
  return Response.json(
    {
      name: t.name,
      short_name: t.kurz,
      description: t.beschreibung,
      id: `/${art}`,
      start_url: `/${art}`,
      // Bereich ist die ganze Seite, nicht nur /app bzw. /team: Führt ein Link aus dem Bereich heraus
      // (Verwaltung, Login nach abgelaufener Sitzung, Push-Ziel unter /admin), blendet iOS sonst ein
      // Safari-Fenster mit Adressleiste und „Fertig“ ein, und man kommt nicht mehr in die App zurück.
      // Die beiden Apps bleiben über id und start_url getrennt.
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      // Wie der Seitengrund und der Kopf der App, damit Statusleiste und Startbild nahtlos anschließen
      // (schwarzer Kopf, im Kundenkonto etwas heller). Wirkt auf dem iPhone erst nach Neuinstallation.
      background_color: t.farbe,
      theme_color: t.farbe,
      lang: "de",
      icons: [
        { src: `/icons/${art}-192.png`, sizes: "192x192", type: "image/png" },
        { src: `/icons/${art}-512.png`, sizes: "512x512", type: "image/png" },
        { src: `/icons/${art}-maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } },
  );
}
