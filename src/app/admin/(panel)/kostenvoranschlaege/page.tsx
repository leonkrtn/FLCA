import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, euro } from "@/lib/format";
import { kvStatusText, kvTon, type Kostenvoranschlag } from "@/lib/rechnung/kostenvoranschlaege";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Kostenvoranschläge" };

const ANSICHTEN = [["alle", "Alle"], ["entwurf", "Entwürfe"], ["offen", "Offen"], ["angenommen", "Angenommen"], ["abgelehnt", "Abgelehnt"]] as const;

export default async function KostenvoranschlagListe({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { status = "alle", q = "" } = await searchParams;
  const suche = q.trim();
  // Archivierte (Termin gelöscht) stehen unter Einstellungen → Archiv, nicht im Alltag.
  let abfrage = (suche ? db().rpc("kostenvoranschlaege_suchen", { suche }) : db().from("kostenvoranschlaege")).select("*").is("archiviert_am", null).order("erstellt_am", { ascending: false }).limit(300);
  if (status !== "alle") abfrage = abfrage.eq("status", status);
  const { data } = await abfrage;
  const liste = (data ?? []) as unknown as Kostenvoranschlag[];
  return (
    <>
      <Kopf titel="Kostenvoranschläge">
        <Link href="/admin/kostenvoranschlaege/neu" className="knopf knopf-rot">Neuer Kostenvoranschlag</Link>
      </Kopf>
      <Reiter aktiv={`/admin/kostenvoranschlaege?status=${status}`} eintraege={ANSICHTEN.map(([k, t]) => ({ href: `/admin/kostenvoranschlaege?status=${k}`, text: t }))} rechts={<Suchfeld wert={q} text="Nr., Name, Kennzeichen" versteckt={{ status }} />} />
      {liste.length ? (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Tabelle liste breiten={[17, 12.5, 15, 13, 13, 16, 13.5]} kopf={["Nummer", "Datum", "Empfänger", "Kennzeichen", { text: "Gültig bis", vor: "gültig bis" }, "Status", { text: "Betrag", zahl: true }]}>
            {liste.map((k) => (
              <tr key={k.id} className="hover:bg-papier">
                <td className="whitespace-nowrap font-semibold tabular-nums">
                  <Link href={`/admin/kostenvoranschlaege/${k.id}`} className="hover:underline">{k.nummer ?? "Entwurf"}</Link>
                </td>
                <td className="whitespace-nowrap tabular-nums">{datum(k.datum ?? k.erstellt_am)}</td>
                <td className="max-w-[16rem] truncate md:max-lg:max-w-36">{k.empfaenger?.firma || k.empfaenger?.name}</td>
                <td className="whitespace-nowrap tabular-nums">{k.fahrzeug?.kennzeichen}</td>
                <td className="whitespace-nowrap tabular-nums">{datum(k.gueltig_bis)}</td>
                <td>
                  <Marke ton={kvTon(k)}>{kvStatusText(k)}</Marke>
                  {k.rechnung_id ? <span className="ml-2 text-xs text-grau">Rechnung</span> : null}
                </td>
                <td className="zahl">{euro(k.summe_brutto_cent)}</td>
              </tr>
            ))}
          </Tabelle>
        </div>
      ) : (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Leer>{suche ? "Nichts passt zur Suche." : "Keine Kostenvoranschläge."}</Leer>
        </div>
      )}
    </>
  );
}
