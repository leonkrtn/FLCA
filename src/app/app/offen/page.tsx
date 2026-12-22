import { MeldungZeile } from "@/components/admin/werkstatt-meldungen";
import { Marke } from "@/components/admin/ui";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { HerkunftMerken } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { euro } from "@/lib/format";
import { zusatzOffen } from "@/lib/uebersicht/daten";
import { offeneMeldungen } from "@/lib/werkstatt";
import { ZUSATZ_TEXT, ZUSATZ_TON } from "@/lib/zusatz/regeln";

export const metadata = { title: "Aus der Werkstatt" };

/** Was die Werkstatt meldet und was beim Kunden liegt: Befunde, Teile und Zusatzarbeiten über alle Aufträge. */
export default async function Offen() {
  await benutzerMitRecht("termine");
  const [meldungen, zusatz] = await Promise.all([offeneMeldungen(), zusatzOffen()]);
  return (
    <>
      <MobilKopf titel="Aus der Werkstatt" unter="Befunde, Teile und Zusatzarbeiten" zurueck="/app" />
      <HerkunftMerken href="/app/offen" />
      <div className="grid gap-2 p-2">
        <h2 className="px-2 pt-2 font-semibold">Befunde und Teile</h2>
        {meldungen.length ? (
          <Karte>
            <ul className="divide-y divide-linie">
              {meldungen.map((m) => (
                <MeldungZeile key={m.id} m={m} mitTermin basis="/app" />
              ))}
            </ul>
          </Karte>
        ) : (
          <p className="px-2 py-4 text-grau">Nichts gemeldet.</p>
        )}
        <h2 id="zusatz" className="scroll-mt-28 px-2 pt-4 font-semibold">Zusatzarbeiten</h2>
        {zusatz.map((z) => (
          <Karte key={z.id} href={`/app/termine/${z.termin?.id}#zusatz`}>
            <span className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{z.titel}</span>
                <span className="block truncate text-sm text-grau">{[z.termin?.fahrzeug?.kennzeichen, z.termin?.kunde?.name].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="zahlen block">{euro(Number(z.summe_brutto_cent))}</span>
                <Marke ton={ZUSATZ_TON[z.status]}>{ZUSATZ_TEXT[z.status]}</Marke>
              </span>
            </span>
          </Karte>
        ))}
        {!zusatz.length ? <p className="px-2 py-4 text-grau">Keine offenen Zusatzarbeiten.</p> : null}
      </div>
    </>
  );
}
