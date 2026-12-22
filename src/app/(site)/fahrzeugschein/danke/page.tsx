import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Fahrzeugschein erhalten", robots: { index: false, follow: false } };

/**
 * Bestätigung nach dem Hochladen über den Link aus der Mail. Eigene Seite, weil der Link mit dem Absenden ungültig
 * wird: Auf seiner Seite stünde dann „nicht mehr gültig“ statt des Danks, spätestens beim Neuladen.
 */
export default function ScheinDanke() {
  return (
    <div className="rand pb-24 pt-8 *:max-w-2xl md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Fahrzeugschein erhalten</p>
      <h1 className="schmal mb-4 text-4xl md:text-5xl">Vielen Dank!</h1>
      <p className="mb-4 text-lg">Wir haben Ihren Fahrzeugschein erhalten und tragen die fehlenden Angaben für Sie nach. Sie müssen nichts weiter tun.</p>
      <p className="mb-8 text-grau">Sobald die Angaben übernommen sind, löschen wir die Datei.</p>
      <Link href="/" className="knopf knopf-rahmen">Zur Startseite</Link>
    </div>
  );
}
