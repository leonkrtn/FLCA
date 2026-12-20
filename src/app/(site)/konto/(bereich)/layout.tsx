import { KontoLeiste, KontoNav, KontoTitel } from "@/components/site/konto-nav";
import { einstellungen } from "@/lib/einstellungen";
import { kontoPflicht } from "@/lib/konto/sitzung";

/**
 * Alle Seiten des Kontos außer der Anmeldung: nur angemeldet. Am Rechner Reiter oben, am Telefon eine Leiste
 * unten (dafür bleibt unten Platz frei).
 */
export default async function KontoBereich({ children }: { children: React.ReactNode }) {
  const [k, e] = await Promise.all([kontoPflicht(), einstellungen()]);
  return (
    <div className="rand pb-32 pt-8 md:pb-24 md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Kundenkonto</p>
      <KontoTitel vorname={k.kunde.name.split(" ")[0] ?? ""} />
      <KontoNav treue={e.treue.aktiv} />
      {children}
      <KontoLeiste treue={e.treue.aktiv} />
    </div>
  );
}
