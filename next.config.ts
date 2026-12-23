import type { NextConfig } from "next";
import { HALTBAR_SEKUNDEN } from "./src/lib/vorladen";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
const entwicklung = process.env.NODE_ENV === "development";
// Eigene Website-Adresse (NEXT_PUBLIC_SITE_URL). Das Logo der Mail-Signatur steht mit dieser Adresse in jeder Mail; zeigt
// sie auf die Domain ohne www, die nur weiterleitet, ist das nicht 'self' und das Logo fehlte in Postfach und Editor.
// Beide Schreibweisen (mit und ohne www), damit auch Mails von vor einem Wechsel der Adresse ihr Logo zeigen.
const website = (() => {
  const adresse = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!adresse.startsWith("https://")) return "";
  const host = new URL(adresse).host.replace(/^www\./, "");
  return `https://${host} https://www.${host}`;
})();

/**
 * Content-Security-Policy für alle Seiten. Supabase steht in connect-src, weil Uploads (Lebenslauf,
 * Bilder, Fotos) direkt aus dem Browser in den Speicher gehen.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${entwicklung ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase} ${website}`.trim(),
  `media-src 'self' blob: ${supabase}`.trim(),
  "font-src 'self'",
  `connect-src 'self' ${supabase}`.trim(),
  // Videos der Schulung (Team-App) sind eingebettete YouTube- bzw. Vimeo-Player
  "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Node-Pakete, die nicht gebündelt werden sollen (native Abhängigkeiten, große Schriftverarbeitung)
  serverExternalPackages: ["web-push", "@react-pdf/renderer"],
  experimental: {
    // Besuchte Seiten 30 s im Router-Cache halten (Standard seit Next 15: 0). Wer zwischen den Tabs der Handy-Apps
    // oder Liste und Detail hin- und herspringt, sieht die Seite sofort statt erst das Ladegerüst. Jede Aktion mit
    // revalidatePath leert den Cache ohnehin; was andere ändern, holt <Auffrischen> beim Zurückkommen in die App.
    // `static` gilt für Vorgeladenes (Standard 5 min), sonst zeigte <Vorladen> in den Handy-Apps so lange alte Daten. Gilt
    // überall: Auch Website, Verwaltung und Kundenkonto laden Gerüste und feste Seiten nach 30 s neu vor.
    staleTimes: { dynamic: HALTBAR_SEKUNDEN, static: HALTBAR_SEKUNDEN },
  },
  images: {
    // Ohne Vercels Bildoptimierung: Deren Kontingent im kostenlosen Tarif war erschöpft, Vercel lieferte jede noch nicht
    // zwischengespeicherte Größe mit „402 Payment Required“, und das Hallenfoto im Startbereich blieb leer. Die Fotos in
    // src/assets sind schon klein (150–400 KB) und werden so direkt ausgeliefert.
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabase ? [new URL(`${supabase}/storage/v1/object/public/website/**`)] : [],
  },
  // Schriften und Logo für die Rechnungs-PDFs werden zur Laufzeit vom Dateisystem gelesen.
  outputFileTracingIncludes: {
    "/**": ["./src/fonts/*.ttf", "./src/assets/logo-schwarz.png"],
  },
  // Erst „Artikel“, dann „Angebot“, jetzt „Preisliste“. Alte Lesezeichen landen weiter auf der richtigen Seite.
  async redirects() {
    return [
      { source: "/admin/artikel", destination: "/admin/preisliste", permanent: true },
      { source: "/admin/angebot", destination: "/admin/preisliste", permanent: true },
      { source: "/admin/angebot/:id", destination: "/admin/preisliste/:id", permanent: true },
      // Leistungen und Preise standen früher unter Website, jetzt in der Preisliste.
      { source: "/admin/website/leistung/:id", destination: "/admin/preisliste/:id", permanent: true },
      // „Team“ heißt in der Verwaltung jetzt „Mitarbeiter“ (die Team-App unter /team bleibt).
      { source: "/admin/team", destination: "/admin/mitarbeiter", permanent: true },
      // Die Suche der Werkstatt-App öffnet sich im Kopf; die frühere Seite steht noch in gemerkten Wegen („zurück“).
      { source: "/app/suche", destination: "/app", permanent: false },
      { source: "/admin/team/:id", destination: "/admin/mitarbeiter/:id", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Mikrofon für „Sprechen“ in der Werkstatt-App, Standort für „Stempeln nur vor Ort“ in der Team-App.
          // Gilt für die ganze Seite: Die Regel hängt am zuerst geladenen Dokument, und die Apps wechseln Seiten ohne Neuladen.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), browsing-topics=()" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
