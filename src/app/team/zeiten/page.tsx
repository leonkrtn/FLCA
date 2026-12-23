import { Leer } from "@/components/admin/ui";
import { Links, Rechts } from "@/components/icons";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { EigeneReiter } from "@/components/mobil/eigene-reiter";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { ZeitkontoKacheln } from "@/components/zeitkonto";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datumKurzText, monatText, zeit } from "@/lib/format";
import { zeitkonto } from "@/lib/mitarbeiter";
import { berlinDatum } from "@/lib/zeit";
import { monatszeiten, nettoMinuten, stunden } from "@/lib/zeiterfassung";

export const metadata = { title: "Zeiten" };

export default async function Zeiten({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  if (!module.zeiterfassung || !b.zeiterfassung) notFound();
  const { monat: m } = await searchParams;
  const monat = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : berlinDatum().slice(0, 7);
  const [{ eintraege, minuten }, konto] = await Promise.all([monatszeiten(b.id, monat), zeitkonto(b.id, monat)]);
  const vor = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)) - 2, 1)).toISOString().slice(0, 7);
  const nach = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)), 1)).toISOString().slice(0, 7);
  return (
    <>
      <MobilKopf
        titel={monatText(`${monat}-01`)}
        band={<EigeneReiter zeiten />}
        aktion={
          <>
            <Link href={`?monat=${vor}`} className="knopf knopf-rahmen knopf-zeichen" aria-label="Vormonat">
              <Links />
            </Link>
            <Link href={`?monat=${nach}`} className="knopf knopf-rahmen knopf-zeichen" aria-label="Nächster Monat">
              <Rechts />
            </Link>
          </>
        }
      />
      <Inhalt>
        <ZeitkontoKacheln k={konto} />
        <Gruppe titel="Einträge" anzahl={eintraege.length} rechts={<span className="zahlen">{stunden(minuten)}</span>}>
          {eintraege.length ? (
            <ul className="liste">
              {eintraege.map((z) => (
                <Zeile
                  key={z.id}
                  titel={datumKurzText(z.beginn)}
                  unter={[`${zeit(z.beginn)}–${z.ende ? zeit(z.ende) : "läuft"}`, z.pause_seit ? "Pause läuft" : z.pause_minuten ? `${z.pause_minuten} min Pause` : "", z.notiz].filter(Boolean).join(" · ")}
                  rechts={<span className="zahlen font-semibold">{stunden(nettoMinuten(z))}</span>}
                />
              ))}
            </ul>
          ) : (
            <Karte>
              <Leer>Keine Einträge in diesem Monat.</Leer>
            </Karte>
          )}
          <p className="mt-2 px-1 text-sm text-grau">Stimmt etwas nicht? Korrekturen trägt der Inhaber ein.</p>
        </Gruppe>
      </Inhalt>
    </>
  );
}
