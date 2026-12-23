import type { Metadata } from "next";
import Link from "next/link";
import { Marke } from "@/components/admin/ui";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import { DateiZeile, DatumKachel, KontoKarte, TerminMarke } from "@/components/site/konto-ui";
import { Fortschritt } from "@/components/site/stufen";
import { einstellungen } from "@/lib/einstellungen";
import { datumTeile, euro, telHref, zeit } from "@/lib/format";
import { kontoFahrzeuge, kontoKvs, kontoRechnungen, kontoTermine } from "@/lib/konto/daten";
import { besucheText, kommt, terminStand } from "@/lib/konto/regeln";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { treueStand } from "@/lib/treue/daten";
import { jetztMs } from "@/lib/zeit";

export const metadata: Metadata = { title: "Übersicht" };

/** „Do. 24. Dez.“ */
function kurz(wert: string): string {
  const t = datumTeile(wert);
  return `${t.wochentag} ${t.tag}. ${t.monat}`;
}

/** Was der Kunde wissen will, bevor er sucht: wann er kommt, worauf wir warten, wie viele Punkte er hat. */
export default async function KontoUebersicht() {
  const k = await kontoPflicht();
  const [e, termine, kvs, rechnungen, fahrzeuge, stand] = await Promise.all([
    einstellungen(),
    kontoTermine(k.kunde.id),
    kontoKvs(k.kunde.id),
    kontoRechnungen(k.kunde.id),
    kontoFahrzeuge(k.kunde.id),
    treueStand(k.kunde.id),
  ]);
  const jetzt = new Date(jetztMs());
  const kommend = termine.filter((t) => kommt(t, jetzt)).sort((a, b) => (a.beginn ?? "9").localeCompare(b.beginn ?? "9"));
  const [naechster, ...danach] = kommend;
  const offeneKvs = kvs.filter((x) => x.status === "offen");
  const offen = rechnungen.filter((r) => r.offen > 0);
  const fehlen = fahrzeuge.filter((f) => f.fehlt.length && !f.schein_pfad);
  const zuTun = offeneKvs.length + offen.length + fehlen.length;
  const anrufen = (
    <a href={telHref(e.firma.telefon)} className="knopf knopf-rahmen">
      Anrufen
    </a>
  );

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-6">
        <Gruppe
          titel={naechster ? "Nächster Termin" : "Termine"}
          rechts={
            naechster ? (
              <Link href="/termin" className="font-semibold text-tinte hover:underline">
                Termin anfragen
              </Link>
            ) : undefined
          }
        >
          <KontoKarte className="grid gap-4">
            {naechster ? (
              <>
                <Link href={`/t/${naechster.token}`} className="flex items-center gap-4" aria-label={`Termin ${naechster.leistung_name} ansehen`} data-nutzung="Termin ansehen">
                  <DatumKachel wert={naechster.beginn} />
                  <span className="grid min-w-0 justify-items-start gap-1">
                    <TerminMarke stand={terminStand(naechster, jetzt)} />
                    <span className="zahlen schmal text-2xl">{naechster.beginn ? `${zeit(naechster.beginn)} Uhr` : "Wir melden uns"}</span>
                    <span className="block max-w-full truncate">
                      {naechster.leistung_name}
                      {naechster.fahrzeug ? ` · ${naechster.fahrzeug.kennzeichen}` : ""}
                    </span>
                  </span>
                </Link>
                <div className="knopfreihe">
                  <Link href={`/t/${naechster.token}`} className="knopf knopf-rot">
                    Termin ansehen
                  </Link>
                  {anrufen}
                </div>
              </>
            ) : (
              <>
                <p className="text-grau">Gerade ist kein Termin geplant.</p>
                <div className="knopfreihe">
                  <Link href="/termin" className="knopf knopf-rot">
                    Termin anfragen
                  </Link>
                  {anrufen}
                </div>
              </>
            )}
          </KontoKarte>
          {danach.length ? (
            <ul className="liste mt-2">
              {danach.slice(0, 2).map((t) => (
                <Zeile
                  key={t.id}
                  href={`/t/${t.token}`}
                  nutzung="Termin"
                  titel={t.beginn ? `${kurz(t.beginn)}, ${zeit(t.beginn)} Uhr` : "Termin folgt"}
                  unter={`${t.leistung_name}${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`}
                  rechts={<TerminMarke stand={terminStand(t, jetzt)} />}
                  pfeil
                />
              ))}
            </ul>
          ) : null}
        </Gruppe>

        {zuTun ? (
          <Gruppe titel="Wartet auf Sie" anzahl={zuTun}>
            <ul className="liste">
              {offeneKvs.map((x) => (
                <Zeile key={x.id} href={`/k/${x.token}`} nutzung="Kostenvoranschlag" titel="Kostenvoranschlag" unter={`${x.nummer} · ${euro(Number(x.summe_brutto_cent))}`} rechts={<Marke ton="warnung">ansehen</Marke>} pfeil />
              ))}
              {offen.map((r) => (
                <DateiZeile key={r.id} href={`/r/${r.token}`} titel="Rechnung" unter={`${r.nummer} · ${euro(r.offen)}`} rechts={<Marke ton="warnung">offen</Marke>} />
              ))}
              {fehlen.map((f) => (
                <Zeile key={f.id} href="/konto/fahrzeuge" nutzung="Fahrzeugschein" titel="Fahrzeugschein" unter={`${f.kennzeichen} · für die richtigen Teile`} rechts={<Marke ton="warnung">hochladen</Marke>} pfeil />
              ))}
            </ul>
          </Gruppe>
        ) : null}
      </div>

      {stand ? (
        <Gruppe titel="Treue">
          <Link href="/konto/praemien" className="karte block bg-weiss p-4">
            <span className="flex items-baseline justify-between gap-3 text-sm text-grau">
              <span>Punkte</span>
              <span className="truncate">
                {stand.stufe?.name ?? "Neukunde"} · {besucheText(stand.besuche)}
              </span>
            </span>
            <span className="zahlen schmal mt-1 block text-4xl">{stand.punkte.stand.toLocaleString("de-DE")}</span>
            <Fortschritt stand={stand} />
            {stand.punkte.baldVerfallend ? <span className="mt-1 block text-sm text-grau">{stand.punkte.baldVerfallend.toLocaleString("de-DE")} Punkte verfallen bald</span> : null}
          </Link>
        </Gruppe>
      ) : null}
    </div>
  );
}
