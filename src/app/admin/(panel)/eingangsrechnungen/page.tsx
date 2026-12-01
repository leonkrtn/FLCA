import Link from "next/link";
import { Abschnitt, Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, euro } from "@/lib/format";
import { type Eingangsrechnung, erNummer } from "@/lib/geraete/daten";
import { erStand } from "@/lib/geraete/regeln";
import { dbRoh } from "@/lib/supabase/admin";
import { berlinDatum, plusMonate } from "@/lib/zeit";

export const metadata = { title: "Eingangsrechnungen" };

type Zeile = Eingangsrechnung & { partner: { name: string } | null };

export default async function Eingangsrechnungen({ searchParams }: { searchParams: Promise<{ ansicht?: string; monat?: string; q?: string }> }) {
  await benutzerMitRecht("rechnungen");
  const sp = await searchParams;
  const heute = berlinDatum();
  const ansicht = sp.ansicht === "alle" ? "alle" : "offen";
  const monat = /^\d{4}-\d{2}$/.test(sp.monat ?? "") ? sp.monat! : heute.slice(0, 7);
  let q = dbRoh().from("eingangsrechnungen").select("*, partner:partner(name)").order("rechnungsdatum", { ascending: false }).limit(500);
  if (ansicht === "offen") q = q.is("bezahlt_am", null);
  else q = q.gte("rechnungsdatum", `${monat}-01`).lt("rechnungsdatum", plusMonate(`${monat}-01`, 1));
  const { data, error } = await q;
  if (error) {
    return (
      <>
        <Kopf titel="Eingangsrechnungen" />
        <Abschnitt titel="Noch nicht eingerichtet">
          <p>Bitte im Supabase SQL-Editor die Migration <span className="font-semibold">20261208100000_geraete.sql</span> ausführen.</p>
        </Abschnitt>
      </>
    );
  }
  const s = (sp.q ?? "").trim().toLowerCase();
  const liste = ((data ?? []) as Zeile[]).filter((r) => !s || [r.partner?.name ?? "", r.rechnungsnummer, erNummer(r.nummer), r.notiz].some((x) => x.toLowerCase().includes(s)));
  const summe = liste.reduce((x, r) => x + r.summe_brutto_cent, 0);
  const ueberfaellig = liste.filter((r) => erStand(r, heute) === "ueberfaellig");
  const monate = Array.from({ length: 24 }, (_, i) => plusMonate(`${heute.slice(0, 7)}-01`, -i).slice(0, 7));
  const r = (a: string) => `/admin/eingangsrechnungen${a === "offen" ? "" : `?ansicht=${a}`}`;
  return (
    <>
      <Kopf titel="Eingangsrechnungen" unter={ansicht === "offen" ? `${liste.length} offen · ${euro(summe)}` : `${liste.length} im ${monat.slice(5)}/${monat.slice(0, 4)} · ${euro(summe)}`}>
        <Link href="/admin/eingangsrechnungen/neu" className="knopf knopf-dunkel">
          Rechnung erfassen
        </Link>
      </Kopf>
      <Reiter
        aktiv={r(ansicht)}
        eintraege={[
          { href: r("offen"), text: "Offen", anzahl: ansicht === "offen" ? ueberfaellig.length : undefined },
          { href: r("alle"), text: "Nach Monat" },
        ]}
      />
      <form className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
        {ansicht === "alle" ? <input type="hidden" name="ansicht" value="alle" /> : null}
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Partner, Nummer, Notiz" className="feld" aria-label="Suche" />
        {ansicht === "alle" ? (
          <select name="monat" defaultValue={monat} className="feld" aria-label="Monat">
            {monate.map((m) => (
              <option key={m} value={m}>
                {m.slice(5)}/{m.slice(0, 4)}
              </option>
            ))}
          </select>
        ) : (
          <span className="hidden sm:block" />
        )}
        <button type="submit" className="knopf knopf-rahmen">
          Anzeigen
        </button>
      </form>
      {ansicht === "alle" ? (
        <p className="mb-4 text-sm">
          <a href={`/admin/eingangsrechnungen/export?monat=${monat}`} className="knopf knopf-rahmen knopf-klein">
            DATEV-Export {monat.slice(5)}/{monat.slice(0, 4)} (ZIP mit Belegen)
          </a>
          <span className="ml-3 text-grau">Geht auch automatisch mit dem Monatsexport an den Steuerberater.</span>
        </p>
      ) : null}
      {liste.length ? (
        <>
          <ul className="grid gap-2 md:hidden">
            {liste.map((x) => {
              const st = erStand(x, heute);
              return (
                <li key={x.id}>
                  <Link href={`/admin/eingangsrechnungen/${x.id}`} className="block rounded-lg bg-weiss px-4 py-3 active:bg-papier">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{x.partner?.name ?? "ohne Partner"}</span>
                      <span className="zahlen shrink-0 font-semibold">{euro(x.summe_brutto_cent)}</span>
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-3 text-sm text-grau">
                      <span className="zahlen truncate">
                        {erNummer(x.nummer)} · {datum(x.rechnungsdatum)}
                        {x.rechnungsnummer ? ` · ${x.rechnungsnummer}` : ""}
                      </span>
                      <StandMarke st={st} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="hidden bg-weiss p-4 md:block md:p-6">
            <Tabelle kopf={["Beleg", "Datum", "Partner", "Rechnungsnr.", "Fällig", { text: "Brutto", zahl: true }, "Stand"]}>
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
          </div>
        </>
      ) : (
        <Leer>{ansicht === "offen" ? "Keine offenen Eingangsrechnungen." : "Keine Eingangsrechnungen in diesem Monat."}</Leer>
      )}
    </>
  );
}

function StandMarke({ st, bezahlt }: { st: ReturnType<typeof erStand>; bezahlt?: string | null }) {
  return <Marke ton={st === "bezahlt" ? "ok" : st === "ueberfaellig" ? "rot" : "warnung"}>{st === "bezahlt" ? `bezahlt${bezahlt ? ` ${datum(bezahlt)}` : ""}` : st === "ueberfaellig" ? "überfällig" : "offen"}</Marke>;
}
