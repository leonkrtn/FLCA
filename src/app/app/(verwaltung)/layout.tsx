/**
 * Seiten der Verwaltung in der Werkstatt-App: dieselbe Seite wie unter /admin, ihr Kopf (`Kopf`) und ihre Links
 * (`OrtLink`) passen sich dem Ort an. „app-breit“ hebt die schmale Spalte der App auf (siehe Layout der App), damit
 * Tabellen und Kalender auf dem iPad den ganzen Platz bekommen.
 */
export default function VerwaltungLayout({ children }: { children: React.ReactNode }) {
  return <div className="app-breit px-4 pb-6 md:px-8">{children}</div>;
}
