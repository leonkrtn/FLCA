import { KontoKopf, KontoLeiste } from "@/components/site/konto-nav";
import { einstellungen } from "@/lib/einstellungen";
import { kontoPflicht } from "@/lib/konto/sitzung";

/**
 * Alle Seiten des Kontos außer der Anmeldung: nur angemeldet. Am Rechner Reiter unter dem Titel, am Telefon eigener Kopf
 * und eine Leiste unten (dafür bleibt unten Platz frei). `konto-bereich` blendet am Telefon Kopf und Fuß der Website aus;
 * deren Pflichtlinks stehen dann unter „Mehr“.
 */
export default async function KontoBereich({ children }: { children: React.ReactNode }) {
  const [k, e] = await Promise.all([kontoPflicht(), einstellungen()]);
  return (
    <div className="konto-bereich min-h-dvh pb-[calc(var(--leiste-h)+env(safe-area-inset-bottom)+2rem)] md:rand md:min-h-0 md:pb-24">
      <KontoKopf vorname={k.kunde.name.split(" ")[0] ?? ""} treue={e.treue.aktiv} />
      <div className="px-4 pt-4 md:px-0 md:pt-0">{children}</div>
      <KontoLeiste treue={e.treue.aktiv} />
    </div>
  );
}
