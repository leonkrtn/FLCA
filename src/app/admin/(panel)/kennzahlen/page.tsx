import { Blaettern } from "@/components/admin/blaettern";
import Link from "@/components/ort-link";
import { Abschnitt, Kacheln, Kopf, Tabelle } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { euro, monatText } from "@/lib/format";
import { kennzahlenLaden, MONATE } from "@/lib/kennzahlen/daten";
import {
  ALTERSSTUFEN,
  anfragen,
  auslastung,
  kostenvoranschlaege,
  monateBis,
  offenePosten,
  termineErgebnis,
  umsatz,
  veraenderung,
} from "@/lib/kennzahlen/regeln";
import { berlinDatum, plusMonate, plusTage } from "@/lib/zeit";

export const metadata = { title: "Kennzahlen" };

const prozent = (n: number | null) => (n === null ? "–" : `${n} %`);

/** Umsatz, offene Posten, Auslastung und Quoten je Monat. Inhaber und Büro (Recht „rechnungen“). */
export default async function KennzahlenSeite({ searchParams }: { searchParams: Promise<{ monat?: string }> }) {
  await benutzerMitRecht("rechnungen");
  const sp = await searchParams;
  const heute = berlinDatum();
  const aktuell = heute.slice(0, 7);
  // Nur gültige Monate bis heute; Zukunft hat keine Rechnungen.
  const monat = sp.monat && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.monat) && sp.monat <= aktuell ? sp.monat : aktuell;
  const [daten, e] = await Promise.all([kennzahlenLaden(monat), einstellungen()]);
  const bisTag = (m: string) => (m === aktuell ? plusTage(heute, 1) : undefined);
  const zeile = (m: string) => ({
    monat: m,
    umsatz: umsatz(daten.rechnungen, m),
    auslastung: auslastung(daten.termine, m, e.oeffnungszeiten, e.buchung.kapazitaet, bisTag(m)),
    anfragen: anfragen(daten.termine, m),
    termine: termineErgebnis(daten.termine, m),
    kvs: kostenvoranschlaege(daten.kvs, m),
  });
  const zeilen = monateBis(monat, MONATE).map(zeile);
  const jetzt = zeilen[zeilen.length - 1];
  const vorher = zeilen[zeilen.length - 2];
  const posten = offenePosten(daten.offen, heute);
  const vormonat = plusMonate(`${monat}-01`, -1).slice(0, 7);
  const folgemonat = plusMonate(`${monat}-01`, 1).slice(0, 7);
  const diff = veraenderung(jetzt.umsatz.nettoCent, vorher.umsatz.nettoCent);

  const kacheln: { titel: string; wert: string; unter: string }[] = [
    {
      titel: "Umsatz netto",
      wert: euro(jetzt.umsatz.nettoCent),
      unter: diff === null ? "Vormonat ohne Umsatz" : `${diff > 0 ? "+" : ""}${diff} % zum Vormonat`,
    },
    { titel: "Rechnungen", wert: String(jetzt.umsatz.anzahl), unter: jetzt.umsatz.anzahl ? `im Schnitt ${euro(jetzt.umsatz.schnittCent)}` : "keine gestellt" },
    {
      titel: "Auslastung",
      wert: prozent(jetzt.auslastung.quote),
      unter: `${Math.round(jetzt.auslastung.belegtMin / 60)} von ${Math.round(jetzt.auslastung.moeglichMin / 60)} Std.${monat === aktuell ? " bis heute" : ""}`,
    },
    { titel: "Anfrage wird Termin", wert: prozent(jetzt.anfragen.quote), unter: `${jetzt.anfragen.angenommen} von ${jetzt.anfragen.gesamt - jetzt.anfragen.offen} Online-Anfragen${jetzt.anfragen.offen ? `, ${jetzt.anfragen.offen} offen` : ""}` },
    { titel: "KV angenommen", wert: prozent(jetzt.kvs.quote), unter: `${jetzt.kvs.angenommen} von ${jetzt.kvs.angenommen + jetzt.kvs.abgelehnt} beantworteten${jetzt.kvs.offen ? `, ${jetzt.kvs.offen} offen` : ""}` },
    { titel: "Nicht erschienen", wert: prozent(jetzt.termine.ausfallQuote), unter: `${jetzt.termine.nichtErschienen} von ${jetzt.termine.erledigt + jetzt.termine.nichtErschienen} Terminen` },
  ];
  const offenSumme = ALTERSSTUFEN.reduce((s, x) => s + posten[x.schluessel].cent, 0);

  return (
    <>
      <Kopf
        titel={`Kennzahlen ${monatText(`${monat}-01`)}`}
        band={
          <Blaettern
            zurueck={{ href: `/admin/kennzahlen?monat=${vormonat}`, text: monatText(`${vormonat}-01`) }}
            heute={{ href: "/admin/kennzahlen", text: "Dieser Monat" }}
            weiter={{ href: monat < aktuell && folgemonat !== aktuell ? `/admin/kennzahlen?monat=${folgemonat}` : "/admin/kennzahlen", text: monat < aktuell ? monatText(`${folgemonat}-01`) : "Dieser Monat" }}
          />
        }
      />

      <Kacheln eintraege={kacheln} />

      <Abschnitt titel="Offene Rechnungen heute" aktion={<Link href="/admin/rechnungen?status=gestellt" className="hover:underline">Alle ansehen</Link>}>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {ALTERSSTUFEN.map((s) => (
            <div key={s.schluessel}>
              <dt className="text-sm text-grau">{s.titel}</dt>
              <dd className={`zahlen text-xl font-semibold leading-8 ${s.schluessel === "ueber60" && posten.ueber60.anzahl ? "text-rot" : ""}`}>{euro(posten[s.schluessel].cent)}</dd>
              <dd className="text-sm text-grau">{posten[s.schluessel].anzahl === 1 ? "1 Rechnung" : `${posten[s.schluessel].anzahl} Rechnungen`}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-grau">Zusammen {euro(offenSumme)} brutto, nach Abzug von Anzahlungen und Teilzahlungen.</p>
      </Abschnitt>

      <Abschnitt titel={`Letzte ${MONATE} Monate`}>
        <Tabelle
          kopf={[
            "Monat",
            { text: "Umsatz netto", zahl: true },
            { text: "Rechnungen", zahl: true },
            { text: "Ø Rechnung", zahl: true },
            { text: "Auslastung", zahl: true },
            { text: "Anfrage → Termin", zahl: true },
            { text: "KV angenommen", zahl: true },
            { text: "Nicht erschienen", zahl: true },
          ]}
        >
          {[...zeilen].reverse().map((z) => (
            <tr key={z.monat} className={z.monat === monat ? "font-semibold" : undefined}>
              <td className="whitespace-nowrap">
                <Link href={z.monat === aktuell ? "/admin/kennzahlen" : `/admin/kennzahlen?monat=${z.monat}`} className="hover:underline">
                  {monatText(`${z.monat}-01`)}
                </Link>
              </td>
              <td className="zahl">{euro(z.umsatz.nettoCent)}</td>
              <td className="zahl">{z.umsatz.anzahl}</td>
              <td className="zahl">{z.umsatz.anzahl ? euro(z.umsatz.schnittCent) : "–"}</td>
              <td className="zahl">{prozent(z.auslastung.quote)}</td>
              <td className="zahl">{prozent(z.anfragen.quote)}</td>
              <td className="zahl">{prozent(z.kvs.quote)}</td>
              <td className="zahl">{prozent(z.termine.ausfallQuote)}</td>
            </tr>
          ))}
        </Tabelle>
        <p className="mt-4 text-sm text-grau">
          Umsatz nach Rechnungsdatum, Stornos ziehen ab, frühere Rechnungen aus der Datenübernahme zählen nicht. Auslastung: Dauer bestätigter und erledigter Termine geteilt durch Öffnungszeit mal {e.buchung.kapazitaet}{" "}
          {e.buchung.kapazitaet === 1 ? "Arbeitsplatz" : "Arbeitsplätze"}, ohne Feiertage und Urlaub. „Anfrage → Termin“: Online-Anfragen des Monats, die bestätigt wurden. „KV angenommen“: im Monat abgeschlossene Kostenvoranschläge, die der Kunde angenommen hat, von allen beantworteten.
        </p>
      </Abschnitt>
    </>
  );
}
