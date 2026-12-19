import type { Metadata } from "next";
import Link from "next/link";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { TerminAbsagen, TerminVerschieben } from "@/components/site/konto-aktionen";
import { einstellungen } from "@/lib/einstellungen";
import { datumLangText, euro, zeit } from "@/lib/format";
import { kontoKvs, kontoTermine, kundenFormulare } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { jetztMs } from "@/lib/zeit";

export const metadata: Metadata = { title: "Termine" };

const STAND: Record<string, string> = {
  ungeplant: "Termin folgt",
  angefragt: "Angefragt",
  bestaetigt: "Bestätigt",
  abgelehnt: "Nicht möglich",
  storniert: "Abgesagt",
  erledigt: "Erledigt",
  nicht_erschienen: "Nicht erschienen",
};

export default async function KontoTermine() {
  const k = await kontoPflicht();
  const [e, termine, kvs] = await Promise.all([einstellungen(), kontoTermine(k.kunde.id), kontoKvs(k.kunde.id)]);
  const formulare = await kundenFormulare(termine.map((t) => t.id));
  const jetzt = jetztMs();
  const frist = e.buchung.stornoFristStd * 3600000;
  const kommend = termine.filter((t) => ["angefragt", "bestaetigt", "ungeplant"].includes(t.status)).sort((a, b) => (a.beginn ?? "9").localeCompare(b.beginn ?? "9"));
  const frueher = termine.filter((t) => !kommend.includes(t));

  return (
    <div className="grid gap-10">
      <section>
        <h2 className="schmal mb-4 text-3xl">Kommend</h2>
        {kommend.length ? (
          <ul className="grid gap-3">
            {kommend.map((t) => {
              // Online ändern geht bis zur Frist vor der Abgabe, danach nur am Telefon
              const aenderbar = t.beginn !== null && ["angefragt", "bestaetigt"].includes(t.status) && new Date(t.beginn).getTime() - jetzt >= frist;
              return (
                <li key={t.id} className="grid gap-4 rounded-lg bg-flaeche p-5">
                  <div>
                    <p className="text-sm text-grau">{STAND[t.status] ?? t.status}</p>
                    <p className="text-lg font-semibold">{t.beginn ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "Termin wird noch vereinbart"}</p>
                    <p>
                      {t.leistung_name}
                      {t.fahrzeug ? <span className="text-grau"> · {t.fahrzeug.kennzeichen}</span> : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-3">
                    <Link href={`/t/${t.token}`} className="knopf knopf-dunkel">
                      Ansehen
                    </Link>
                    {aenderbar ? (
                      <>
                        <TerminVerschieben terminId={t.id} />
                        <TerminAbsagen terminId={t.id} />
                      </>
                    ) : null}
                  </div>
                  {!aenderbar && t.beginn && ["angefragt", "bestaetigt"].includes(t.status) ? (
                    <p className="text-sm text-grau">Weniger als {e.buchung.stornoFristStd} Stunden vorher ändern Sie den Termin bitte telefonisch.</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-grau">Kein Termin geplant.</p>
        )}
        <Link href="/termin" className="knopf knopf-rot mt-5">
          Termin anfragen
        </Link>
      </section>

      {kvs.length ? (
        <section>
          <h2 className="schmal mb-4 text-3xl">Kostenvoranschläge</h2>
          <ul className="grid gap-2">
            {kvs.map((x) => (
              <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-3 rounded-lg bg-flaeche px-5 py-4">
                <Link href={`/k/${x.token}`} className="font-semibold hover:underline">
                  {x.nummer}
                </Link>
                <span className="text-sm text-grau">{x.status === "offen" ? "wartet auf Ihre Antwort" : "angenommen"}</span>
                <span className="zahlen font-semibold">{euro(Number(x.summe_brutto_cent))}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {frueher.length ? (
        <section>
          <h2 className="schmal mb-4 text-3xl">Frühere Termine</h2>
          <ul className="grid gap-2">
            {frueher.map((t) => {
              const eigene = formulare.filter((f) => f.termin_id === t.id);
              return (
                <li key={t.id} className="rounded-lg bg-flaeche px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <Link href={`/t/${t.token}`} className="font-semibold hover:underline">
                      {t.beginn ? datumLangText(t.beginn) : "ohne Termin"} · {t.leistung_name}
                    </Link>
                    <span className="text-sm text-grau">
                      {STAND[t.status] ?? t.status}
                      {t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}
                    </span>
                  </div>
                  {eigene.length ? (
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {eigene.map((f) => (
                        <DateiKnopf key={f.id} art="datei" href={`/konto/formular/${f.id}`} className="underline">
                          {f.art}
                        </DateiKnopf>
                      ))}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
