import type { Metadata } from "next";
import Link from "next/link";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { DatumKachel, Karte, ListenLink, Marke } from "@/components/site/konto-ui";
import { Stufen } from "@/components/site/stufen";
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

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Karte titel={naechster ? "Nächster Termin" : "Termine"} mehr={kommend.length ? { href: "/konto/termine", text: "Alle" } : undefined} className="md:col-span-2">
        {naechster ? (
          <Link href={`/t/${naechster.token}`} className="flex items-center gap-4 rounded-md transition-opacity hover:opacity-90 md:gap-6">
            <DatumKachel wert={naechster.beginn} gross />
            <span className="min-w-0">
              <span className="mb-1.5 block">
                <Marke hell={naechster.status === "angefragt"}>{terminStand(naechster, jetzt)}</Marke>
              </span>
              <span className="schmal block text-3xl md:text-4xl">{naechster.beginn ? `${zeit(naechster.beginn)} Uhr` : "Wir melden uns"}</span>
              <span className="block truncate">{naechster.leistung_name}</span>
              {naechster.fahrzeug ? <span className="block text-sm text-grau">{naechster.fahrzeug.kennzeichen}</span> : null}
            </span>
          </Link>
        ) : (
          <p className="text-grau">Gerade ist kein Termin geplant.</p>
        )}
        {danach.length ? (
          <ul className="mt-5 grid gap-2">
            {danach.slice(0, 2).map((t) => (
              <li key={t.id}>
                <ListenLink
                  href={`/t/${t.token}`}
                  titel={t.beginn ? `${kurz(t.beginn)}, ${zeit(t.beginn)} Uhr` : "Termin folgt"}
                  unter={`${t.leistung_name}${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`}
                  rechts={terminStand(t, jetzt)}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="knopfreihe knopfreihe-frei mt-6">
          <Link href="/termin" className="knopf knopf-rot">
            Termin anfragen
          </Link>
          <a href={telHref(e.firma.telefon)} className="knopf knopf-rahmen">
            Anrufen
          </a>
        </div>
      </Karte>

      {stand ? (
        <Karte titel="Punkte" mehr={{ href: "/konto/praemien", text: "Prämien" }}>
          <p className="zahlen schmal text-6xl leading-none">{stand.punkte.stand.toLocaleString("de-DE")}</p>
          {stand.punkte.baldVerfallend ? (
            <p className="mt-2 text-sm text-grau">{stand.punkte.baldVerfallend.toLocaleString("de-DE")} davon verfallen bald.</p>
          ) : null}
          <div className="mt-5 flex items-center gap-2">
            <Marke>{stand.stufe?.name ?? "Neukunde"}</Marke>
            <span className="text-sm text-grau">{besucheText(stand.besuche)}</span>
          </div>
          {stand.naechste ? (
            <>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-boden" aria-hidden>
                <div className="h-full rounded-full bg-tinte" style={{ width: `${Math.min(100, Math.round((stand.besuche / Math.max(1, stand.naechste.stufe.ab)) * 100))}%` }} />
              </div>
              <p className="mt-2 text-sm text-grau">
                Noch {besucheText(stand.naechste.fehlen)} bis {stand.naechste.stufe.name}
              </p>
            </>
          ) : null}
        </Karte>
      ) : null}

      {zuTun ? (
        <Karte titel="Wartet auf Sie" className="md:col-span-3">
          <ul className="grid gap-2 md:grid-cols-2">
            {offeneKvs.map((x) => (
              <li key={x.id}>
                <ListenLink href={`/k/${x.token}`} titel={`Kostenvoranschlag ${x.nummer}`} unter={euro(Number(x.summe_brutto_cent))} rechts="Ansehen" />
              </li>
            ))}
            {offen.map((r) => (
              <li key={r.id}>
                <DateiKnopf art="datei" href={`/r/${r.token}`} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-md bg-boden px-4 py-3 text-left">
                  <span className="min-w-0">
                    <span className="block font-semibold">Rechnung {r.nummer}</span>
                    <span className="block text-sm text-grau">offen {euro(r.offen)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-grau">PDF</span>
                </DateiKnopf>
              </li>
            ))}
            {fehlen.map((f) => (
              <li key={f.id}>
                <ListenLink href="/konto/fahrzeuge" titel={`Fahrzeugschein für ${f.kennzeichen}`} unter="Damit wir die richtigen Teile bestellen" rechts="Hochladen" />
              </li>
            ))}
          </ul>
        </Karte>
      ) : null}

      {stand ? (
        <div className="md:col-span-3">
          <Stufen stand={stand} anzahlungAktiv={e.anzahlung.aktiv} />
        </div>
      ) : null}
    </div>
  );
}
