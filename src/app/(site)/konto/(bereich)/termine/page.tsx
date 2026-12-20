import type { Metadata } from "next";
import Link from "next/link";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { TerminKnoepfe } from "@/components/site/konto-aktionen";
import { DatumKachel, Karte, Leer, ListenLink, Marke } from "@/components/site/konto-ui";
import { einstellungen } from "@/lib/einstellungen";
import { datum, euro, zeit } from "@/lib/format";
import { kontoKvs, kontoTermine, kundenFormulare } from "@/lib/konto/daten";
import { aenderbar, kommt, terminStand } from "@/lib/konto/regeln";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { jetztMs } from "@/lib/zeit";

export const metadata: Metadata = { title: "Termine" };

export default async function KontoTermine() {
  const k = await kontoPflicht();
  const [e, termine, kvs] = await Promise.all([einstellungen(), kontoTermine(k.kunde.id), kontoKvs(k.kunde.id)]);
  const formulare = await kundenFormulare(termine.map((t) => t.id));
  const jetzt = new Date(jetztMs());
  const kommend = termine.filter((t) => kommt(t, jetzt)).sort((a, b) => (a.beginn ?? "9").localeCompare(b.beginn ?? "9"));
  const frueher = termine.filter((t) => !kommend.includes(t));

  return (
    <div className="grid gap-10">
      <section className="grid gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="schmal text-3xl">Kommend</h2>
          <Link href="/termin" className="knopf knopf-rot knopf-klein">
            Termin anfragen
          </Link>
        </div>
        {kommend.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {kommend.map((t) => {
              const offenFuerAenderung = aenderbar(t, jetzt, e.buchung.stornoFristStd);
              return (
                <li key={t.id} className="grid content-start gap-5 rounded-lg bg-flaeche p-5">
                  <Link href={`/t/${t.token}`} className="flex items-center gap-4" aria-label={`Termin ${t.leistung_name} ansehen`}>
                    <DatumKachel wert={t.beginn} />
                    <div className="min-w-0">
                      <Marke hell={t.status === "angefragt"}>{terminStand(t, jetzt)}</Marke>
                      <p className="schmal mt-1 text-2xl">{t.beginn ? `${zeit(t.beginn)} Uhr` : "Wir melden uns"}</p>
                      <p className="truncate">{t.leistung_name}</p>
                      {t.fahrzeug ? <p className="text-sm text-grau">{t.fahrzeug.kennzeichen}</p> : null}
                    </div>
                    <span className="ml-auto shrink-0 self-start text-sm font-semibold text-grau">Ansehen</span>
                  </Link>
                  <TerminKnoepfe terminId={t.id} href={`/t/${t.token}`} aenderbar={offenFuerAenderung} />
                  {!offenFuerAenderung && t.beginn && ["angefragt", "bestaetigt"].includes(t.status) ? (
                    <p className="text-sm text-grau">Weniger als {e.buchung.stornoFristStd} Stunden vorher ändern Sie den Termin bitte telefonisch.</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <Leer>Gerade ist kein Termin geplant.</Leer>
        )}
      </section>

      {kvs.length ? (
        <Karte titel="Kostenvoranschläge">
          <ul className="grid gap-2">
            {kvs.map((x) => (
              <li key={x.id}>
                <ListenLink
                  href={`/k/${x.token}`}
                  titel={x.nummer}
                  unter={`${euro(Number(x.summe_brutto_cent))}${x.datum ? ` · vom ${datum(x.datum)}` : ""}`}
                  rechts={x.status === "offen" ? <Marke hell>Antwort fehlt</Marke> : "angenommen"}
                />
              </li>
            ))}
          </ul>
        </Karte>
      ) : null}

      {frueher.length ? (
        <Karte titel="Frühere Termine">
          <ul className="grid gap-2">
            {frueher.map((t) => {
              const eigene = formulare.filter((f) => f.termin_id === t.id);
              return (
                <li key={t.id} className="rounded-md bg-boden">
                  <Link href={`/t/${t.token}`} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold">{t.leistung_name}</span>
                      <span className="block text-sm text-grau">
                        {t.beginn ? datum(t.beginn) : "ohne Termin"}
                        {t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-grau">{terminStand(t, jetzt)}</span>
                  </Link>
                  {eigene.length ? (
                    <div className="flex flex-wrap gap-2 px-4 pb-3">
                      {eigene.map((f) => (
                        <DateiKnopf key={f.id} art="datei" href={`/konto/formular/${f.id}`} className="rounded-md bg-flaeche px-3 py-1.5 text-sm font-semibold">
                          {f.art}
                        </DateiKnopf>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Karte>
      ) : null}
    </div>
  );
}
