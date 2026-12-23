import { Suchfeld } from "@/components/admin/suchfeld";
import { AuswahlFeld } from "@/components/auswahl-feld";
import { PRO_SEITE, seiteVon, Seitennavigation } from "@/components/admin/seitennavigation";
import Link from "@/components/ort-link";
import { Abschnitt, Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, euro } from "@/lib/format";
import { type Eingangsrechnung, erNummer } from "@/lib/geraete/daten";
import { erStand } from "@/lib/geraete/regeln";
import { db } from "@/lib/supabase/admin";
import { berlinDatum, plusMonate } from "@/lib/zeit";

export const metadata = { title: "Eingangsrechnungen" };

type Zeile = Eingangsrechnung & { partner: { name: string } | null };

export default async function Eingangsrechnungen({ searchParams }: { searchParams: Promise<{ seite?: string; ansicht?: string; monat?: string; q?: string }> }) {
  await benutzerMitRecht("rechnungen");
  const sp = await searchParams;
  const heute = berlinDatum();
  const ansicht = sp.ansicht === "alle" ? "alle" : "offen";
  const monat = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.monat ?? "") ? sp.monat! : heute.slice(0, 7);
  const seite = seiteVon(sp.seite);
  const { data } = await db().rpc("belege_suchen", {
    suche: sp.q?.trim() ?? "", monat: ansicht === "alle" ? `${monat}-01` : null, heute,
    ab: (seite - 1) * PRO_SEITE, anzahl: PRO_SEITE,
  });
  const { liste, anzahl, summe, ueberfaellig } = data as { liste: Zeile[]; anzahl: number; summe: number; ueberfaellig: number };
  const monate = Array.from({ length: 24 }, (_, i) => plusMonate(`${heute.slice(0, 7)}-01`, -i).slice(0, 7));
  const r = (a: string) => `/admin/eingangsrechnungen${a === "offen" ? "" : `?ansicht=${a}`}`;
  return (
    <>
      <Kopf titel="Eingangsrechnungen">
        {/* Geht auch automatisch mit dem Monatsexport an den Steuerberater */}
        {ansicht === "alle" ? (
          <DateiKnopf art="datei" href={`/admin/eingangsrechnungen/export?monat=${monat}`} className="knopf knopf-rahmen">
            DATEV-Export {monat.slice(5)}/{monat.slice(0, 4)}
          </DateiKnopf>
        ) : null}
        <Link href="/admin/eingangsrechnungen/neu" className="knopf knopf-rot">
          Rechnung erfassen
        </Link>
      </Kopf>
      <Reiter
        aktiv={r(ansicht)}
        eintraege={[
          { href: r("offen"), text: "Offen", anzahl: ansicht === "offen" ? ueberfaellig : undefined },
          { href: r("alle"), text: "Nach Monat" },
        ]}
        rechts={
          <Suchfeld wert={sp.q} text="Partner, Nummer, Notiz" versteckt={{ ansicht: ansicht === "alle" ? "alle" : undefined }}>
            {ansicht === "alle" ? (
              <AuswahlFeld name="monat" defaultValue={monat} className="feld md:w-40" aria-label="Monat">
                {monate.map((m) => (
                  <option key={m} value={m}>
                    {m.slice(5)}/{m.slice(0, 4)}
                  </option>
                ))}
              </AuswahlFeld>
            ) : null}
          </Suchfeld>
        }
      />
      {liste.length ? (
          <Abschnitt titel={ansicht === "offen" ? "Offen" : `${monat.slice(5)}/${monat.slice(0, 4)}`} anzahl={anzahl} aktion={<span className="zahlen font-semibold text-tinte">{euro(summe)}</span>}>
            <Tabelle liste breiten={[12, 13, 20, 14, 13, 13, 15]} kopf={["Beleg", "Datum", "Partner", { text: "Rechnungsnr.", vor: "Nr." }, { text: "Fällig", vor: "fällig" }, { text: "Brutto", zahl: true }, "Stand"]}>
              {liste.map((x) => (
                <tr key={x.id} className="hover:bg-papier">
                  <td className="zahlen font-semibold">
                    <Link href={`/admin/eingangsrechnungen/${x.id}`} className="hover:underline">
                      {erNummer(x.nummer)}
                    </Link>
                  </td>
                  <td className="zahlen whitespace-nowrap">{datum(x.rechnungsdatum)}</td>
                  <td>{x.partner?.name ?? ""}</td>
                  <td>{x.rechnungsnummer}</td>
                  <td className="zahlen whitespace-nowrap">{x.bezahlt_am ? "" : datum(x.faellig_am)}</td>
                  <td className="zahl">{euro(x.summe_brutto_cent)}</td>
                  <td>
                    <StandMarke st={erStand(x, heute)} bezahlt={x.bezahlt_am} />
                  </td>
                </tr>
              ))}
            </Tabelle>
          </Abschnitt>
      ) : (
        <Leer>{ansicht === "offen" ? "Keine offenen Eingangsrechnungen." : "Keine Eingangsrechnungen in diesem Monat."}</Leer>
      )}
      <Seitennavigation seite={seite} anzahl={anzahl} filter={{ q: sp.q ?? "", ansicht, monat }} />
    </>
  );
}

function StandMarke({ st, bezahlt }: { st: ReturnType<typeof erStand>; bezahlt?: string | null }) {
  return <Marke ton={st === "bezahlt" ? "ok" : st === "ueberfaellig" ? "rot" : "warnung"}>{st === "bezahlt" ? `bezahlt${bezahlt ? ` ${datum(bezahlt)}` : ""}` : st === "ueberfaellig" ? "überfällig" : "offen"}</Marke>;
}
