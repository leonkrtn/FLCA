import type { Metadata } from "next";
import Link from "next/link";
import { Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import { TerminKnoepfe } from "@/components/site/konto-aktionen";
import { DatumKachel, KontoKarte, KontoLeer, TerminMarke } from "@/components/site/konto-ui";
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
    <div className="grid gap-6">
      <Gruppe titel="Kommend">
        {kommend.length ? (
          <ul className="gleich-hoch gap-2 md:grid-cols-2">
            {kommend.map((t) => {
              const offenFuerAenderung = aenderbar(t, jetzt, e.buchung.stornoFristStd);
              return (
                <li key={t.id}>
                  <KontoKarte className="flex h-full flex-col gap-4">
                    <Link href={`/t/${t.token}`} className="flex items-center gap-4" aria-label={`Termin ${t.leistung_name} ansehen`} data-nutzung="Termin ansehen">
                      <DatumKachel wert={t.beginn} />
                      <span className="grid min-w-0 flex-1 justify-items-start gap-1">
                        <TerminMarke stand={terminStand(t, jetzt)} />
                        <span className="zahlen schmal text-2xl">{t.beginn ? `${zeit(t.beginn)} Uhr` : "Wir melden uns"}</span>
                        <span className="block max-w-full truncate">
                          {t.leistung_name}
                          {t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}
                        </span>
                      </span>
                    </Link>
                    <div className="mt-auto grid gap-2">
                      {!offenFuerAenderung && t.beginn && ["angefragt", "bestaetigt"].includes(t.status) ? (
                        <p className="text-sm text-grau">Weniger als {e.buchung.stornoFristStd} Stunden vorher ändern Sie den Termin bitte telefonisch.</p>
                      ) : null}
                      <TerminKnoepfe terminId={t.id} href={`/t/${t.token}`} aenderbar={offenFuerAenderung} />
                    </div>
                  </KontoKarte>
                </li>
              );
            })}
          </ul>
        ) : (
          <KontoLeer>Gerade ist kein Termin geplant.</KontoLeer>
        )}
        <div className="knopfreihe knopfreihe-frei mt-2">
          <Link href="/termin" className="knopf knopf-rot">
            Termin anfragen
          </Link>
        </div>
      </Gruppe>

      {kvs.length ? (
        <Gruppe titel="Kostenvoranschläge" anzahl={kvs.length}>
          <ul className="liste">
            {kvs.map((x) => (
              <Zeile
                key={x.id}
                href={`/k/${x.token}`}
                nutzung="Kostenvoranschlag"
                titel={euro(Number(x.summe_brutto_cent))}
                unter={`${x.nummer}${x.datum ? ` · ${datum(x.datum)}` : ""}`}
                rechts={x.status === "offen" ? <Marke ton="warnung">Antwort fehlt</Marke> : <Marke ton="ok">angenommen</Marke>}
                pfeil
              />
            ))}
          </ul>
        </Gruppe>
      ) : null}

      {frueher.length ? (
        <Gruppe titel="Frühere Termine">
          <ul className="liste">
            {frueher.map((t) => {
              const eigene = formulare.filter((f) => f.termin_id === t.id);
              return [
                <Zeile
                  key={t.id}
                  href={`/t/${t.token}`}
                  nutzung="Früherer Termin"
                  titel={t.leistung_name}
                  unter={`${t.beginn ? datum(t.beginn) : "ohne Termin"}${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`}
                  rechts={<TerminMarke stand={terminStand(t, jetzt)} />}
                  pfeil
                />,
                // Protokolle zum Termin (Übergabe, Prüfblatt) gleich darunter, eingerückt
                ...eigene.map((f) => (
                  <li key={f.id}>
                    <DateiKnopf art="datei" href={`/konto/formular/${f.id}`} className="flex min-h-14 w-full items-center px-4 pl-8 text-left font-semibold hover:bg-papier">
                      {f.art}
                    </DateiKnopf>
                  </li>
                )),
              ];
            })}
          </ul>
        </Gruppe>
      ) : null}
    </div>
  );
}
