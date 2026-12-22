import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { EigeneReiter } from "@/components/mobil/eigene-reiter";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { ZeitkontoKacheln } from "@/components/zeitkonto";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datumKurzText, zeit } from "@/lib/format";
import { zeitkonto } from "@/lib/mitarbeiter";
import { berlinDatum } from "@/lib/zeit";
import { monatszeiten, nettoMinuten, stunden } from "@/lib/zeiterfassung";

export const metadata = { title: "Zeiten" };

export default async function Zeiten({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  if (!module.zeiterfassung || !b.zeiterfassung) notFound();
  const { monat: m } = await searchParams;
  const monat = m && /^\d{4}-\d{2}$/.test(m) ? m : berlinDatum().slice(0, 7);
  const [{ eintraege, minuten }, konto] = await Promise.all([monatszeiten(b.id, monat), zeitkonto(b.id, monat)]);
  const vor = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)) - 2, 1)).toISOString().slice(0, 7);
  const nach = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)), 1)).toISOString().slice(0, 7);
  return (
    <>
      <MobilKopf
        titel={`${monat.slice(5)}/${monat.slice(0, 4)}: ${stunden(minuten)}`}
        unter="Korrekturen trägt der Inhaber ein"
        aktion={
          <div className="flex gap-1">
            <Link href={`?monat=${vor}`} className="knopf knopf-rahmen knopf-klein w-10 px-0" aria-label="Vormonat">←</Link>
            <Link href={`?monat=${nach}`} className="knopf knopf-rahmen knopf-klein w-10 px-0" aria-label="Nächster Monat">→</Link>
          </div>
        }
      />
      <EigeneReiter zeiten />
      <div className="p-2">
        <Karte>
          <ZeitkontoKacheln k={konto} />
        </Karte>
      </div>
      <div className="grid grid-cols-1 gap-px bg-linie">
        {eintraege.map((z) => (
          <Karte key={z.id}>
            <div className="zahlen grid grid-cols-[6rem_minmax(0,1fr)_auto] gap-3">
              <span className="font-sans">{datumKurzText(z.beginn)}</span>
              <span>{zeit(z.beginn)}–{z.ende ? zeit(z.ende) : "läuft"}</span>
              <span className="text-right">{stunden(nettoMinuten(z))}</span>
            </div>
            {z.pause_minuten || z.pause_seit ? <p className="text-xs text-grau">ohne {z.pause_minuten ?? 0} min Pause{z.pause_seit ? " (Pause läuft)" : ""}</p> : null}
            {z.notiz ? <p className="text-xs text-grau">{z.notiz}</p> : null}
          </Karte>
        ))}
      </div>
      {!eintraege.length ? <p className="px-4 py-10 text-center text-grau">Keine Einträge.</p> : null}
    </>
  );
}
