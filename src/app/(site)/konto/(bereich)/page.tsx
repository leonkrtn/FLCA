import type { Metadata } from "next";
import Link from "next/link";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Stufen } from "@/components/site/stufen";
import { einstellungen } from "@/lib/einstellungen";
import { datumLangText, euro, zeit } from "@/lib/format";
import { kontoFahrzeuge, kontoKvs, kontoRechnungen, kontoTermine } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { treueStand } from "@/lib/treue/daten";
import { jetztMs } from "@/lib/zeit";

export const metadata: Metadata = { title: "Übersicht" };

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
  const jetzt = jetztMs();
  const kommend = termine
    .filter((t) => ["angefragt", "bestaetigt", "ungeplant"].includes(t.status) && (!t.beginn || new Date(t.beginn).getTime() > jetzt - 12 * 3600000))
    .sort((a, b) => (a.beginn ?? "9").localeCompare(b.beginn ?? "9"));
  const offeneKvs = kvs.filter((x) => x.status === "offen");
  const offen = rechnungen.filter((r) => r.offen > 0);
  const fehlen = fahrzeuge.filter((f) => f.fehlt.length);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-lg bg-flaeche p-5 md:p-6">
        <h2 className="schmal mb-3 text-2xl">Nächste Termine</h2>
        {kommend.length ? (
          <ul className="grid gap-3">
            {kommend.slice(0, 3).map((t) => (
              <li key={t.id}>
                <Link href={`/t/${t.token}`} className="block hover:underline">
                  <span className="font-semibold">{t.beginn ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "Termin folgt"}</span>
                  <span className="block text-sm text-grau">
                    {t.leistung_name}
                    {t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}
                    {t.status === "angefragt" ? " · angefragt" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-grau">Kein Termin geplant.</p>
        )}
        <Link href="/termin" className="knopf knopf-rot mt-5">
          Termin anfragen
        </Link>
      </section>

      {stand ? (
        <section className="rounded-lg bg-flaeche p-5 md:p-6">
          <h2 className="schmal mb-1 text-2xl">Punkte</h2>
          <p className="zahlen schmal text-5xl">{stand.punkte.stand.toLocaleString("de-DE")}</p>
          {stand.punkte.baldVerfallend ? (
            <p className="mt-1 text-sm text-grau">
              {stand.punkte.baldVerfallend.toLocaleString("de-DE")} Punkte verfallen am {stand.punkte.baldAm ? datumLangText(stand.punkte.baldAm) : "bald"}.
            </p>
          ) : null}
          <p className="mt-3">
            {stand.stufe?.name ?? "Neukunde"}
            {stand.naechste ? <span className="text-grau"> · noch {stand.naechste.fehlen} {stand.naechste.fehlen === 1 ? "Besuch" : "Besuche"} bis {stand.naechste.stufe.name}</span> : null}
          </p>
          <Link href="/konto/praemien" className="knopf knopf-rahmen mt-5">
            Prämien ansehen
          </Link>
        </section>
      ) : null}

      {offeneKvs.length || offen.length || fehlen.length ? (
        <section className="rounded-lg bg-flaeche p-5 md:col-span-2 md:p-6">
          <h2 className="schmal mb-3 text-2xl">Offen</h2>
          <ul className="grid gap-3">
            {offeneKvs.map((x) => (
              <li key={x.id}>
                <Link href={`/k/${x.token}`} className="hover:underline">
                  Kostenvoranschlag {x.nummer} über {euro(Number(x.summe_brutto_cent))}
                </Link>
                <span className="text-sm text-grau"> · wartet auf Ihre Antwort</span>
              </li>
            ))}
            {offen.map((r) => (
              <li key={r.id}>
                <DateiKnopf art="datei" href={`/r/${r.token}`} className="hover:underline">
                  Rechnung {r.nummer}
                </DateiKnopf>
                <span className="text-sm text-grau"> · offen {euro(r.offen)}</span>
              </li>
            ))}
            {fehlen.map((f) => (
              <li key={f.id}>
                <Link href="/konto/fahrzeuge" className="hover:underline">
                  {f.kennzeichen}: Fahrzeugschein fehlt noch
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {stand ? (
        <div className="md:col-span-2">
          <Stufen stand={stand} anzahlungAktiv={e.anzahlung.aktiv} />
        </div>
      ) : null}
    </div>
  );
}
