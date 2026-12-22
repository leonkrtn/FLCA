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
      <Kopf titel="Kostenvoranschläge" unter="Abschließen vergibt die Nummer, der Kunde nimmt über seinen Link an. Angenommene werden per Knopf zur Rechnung.">
        <Link href="/admin/kostenvoranschlaege/neu" className="knopf knopf-dunkel">Neuer Kostenvoranschlag</Link>
      </Kopf>
      <Reiter aktiv={`/admin/kostenvoranschlaege?status=${status}`} eintraege={ANSICHTEN.map(([k, t]) => ({ href: `/admin/kostenvoranschlaege?status=${k}`, text: t }))} />
      <form className="mb-4 max-w-sm">
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={q} placeholder="Suche: Nr., Name, Kennzeichen" className="feld" aria-label="Suche" />
      </form>
      {liste.length ? (
        <div className="bg-weiss p-4 md:p-6">
          <Tabelle liste kopf={["Nummer", "Datum", "Empfänger", "Kennzeichen", { text: "Gültig bis", vor: "gültig bis" }, "Status", { text: "Betrag", zahl: true }]}>
            {liste.map((k) => (
              <tr key={k.id} className="hover:bg-papier">
                <td className="font-semibold tabular-nums">
                  <Link href={`/admin/kostenvoranschlaege/${k.id}`} className="hover:underline">{k.nummer ?? "Entwurf"}</Link>
                </td>
                <td className="whitespace-nowrap tabular-nums">{datum(k.datum ?? k.erstellt_am)}</td>
                <td className="max-w-[16rem] truncate">{k.empfaenger?.firma || k.empfaenger?.name}</td>
                <td className="tabular-nums">{k.fahrzeug?.kennzeichen}</td>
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
        <div className="bg-weiss">
          <Leer>{suche ? "Nichts passt zur Suche." : "Keine Kostenvoranschläge."}</Leer>
        </div>
      )}
    </>
  );
}
