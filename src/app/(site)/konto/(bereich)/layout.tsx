import { KontoNav } from "@/components/site/konto-nav";
import { einstellungen } from "@/lib/einstellungen";
import { kontoPflicht } from "@/lib/konto/sitzung";

/** Alle Seiten des Kontos außer der Anmeldung: nur angemeldet, mit Reitern. */
export default async function KontoBereich({ children }: { children: React.ReactNode }) {
  const [k, e] = await Promise.all([kontoPflicht(), einstellungen()]);
  return (
    <div className="rand pb-24 pt-8 md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Kundenkonto</p>
      <h1 className="schmal mb-6 text-4xl md:text-5xl">{k.kunde.name ? `Hallo ${k.kunde.name.split(" ")[0]}` : "Ihr Konto"}</h1>
      <KontoNav ohne={e.treue.aktiv ? [] : ["/konto/praemien"]} />
      {children}
    </div>
  );
}
