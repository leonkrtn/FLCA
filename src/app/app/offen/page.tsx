import { MeldungZeile } from "@/components/admin/werkstatt-meldungen";
import { Leer, Marke } from "@/components/admin/ui";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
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
      <MobilKopf titel="Aus der Werkstatt" zurueck="/app" />
      <Inhalt>
        <Gruppe titel="Befunde und Teile" anzahl={meldungen.length}>
          {meldungen.length ? (
            <ul className="liste">
              {meldungen.map((m) => (
                <MeldungZeile key={m.id} m={m} mitTermin basis="/app" />
              ))}
            </ul>
          ) : (
            <Karte>
              <Leer>Nichts gemeldet.</Leer>
            </Karte>
          )}
        </Gruppe>
        <Gruppe titel="Zusatzarbeiten" anzahl={zusatz.length} id="zusatz">
          {zusatz.length ? (
            <ul className="liste">
              {zusatz.map((z) => (
                <Zeile
                  key={z.id}
                  href={`/app/termine/${z.termin?.id}#zusatz`}
                  titel={z.titel}
                  unter={[z.termin?.fahrzeug?.kennzeichen, z.termin?.kunde?.name, euro(Number(z.summe_brutto_cent))].filter(Boolean).join(" · ")}
                  rechts={<Marke ton={ZUSATZ_TON[z.status]}>{ZUSATZ_TEXT[z.status]}</Marke>}
                />
              ))}
            </ul>
          ) : (
            <Karte>
              <Leer>Keine offenen Zusatzarbeiten.</Leer>
            </Karte>
          )}
        </Gruppe>
      </Inhalt>
    </>
  );
}
