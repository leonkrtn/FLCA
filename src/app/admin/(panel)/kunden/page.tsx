import { PRO_SEITE, seiteVon, Seitennavigation } from "@/components/admin/seitennavigation";
import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Feld, Kopf, Leer, Tabelle } from "@/components/admin/ui";
import { kundeSpeichern } from "@/lib/aktionen/kunden";
import { benutzerMitRecht } from "@/lib/auth";
import { datum } from "@/lib/format";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Kunden" };

export default async function KundenListe({ searchParams }: { searchParams: Promise<{ seite?: string; q?: string; neu?: string; geloescht?: string; name?: string; email?: string }> }) {
  await benutzerMitRecht("kunden");
  // `name` und `email` füllen „Kunde anlegen“ vor (aus einer Mail heraus)
  const { q = "", neu, geloescht, name: vorName, email: vorEmail, seite: nr } = await searchParams;
  const seite = seiteVon(nr);
  const { data, count } = await db().rpc("kunden_suchen", { suche: q.trim() }, { count: "exact" })
    .select("id, nummer, name, firma, telefon, email, ort, erstellt_am, fahrzeuge(kennzeichen)")
    .order("erstellt_am", { ascending: false }).order("id").range((seite - 1) * PRO_SEITE, seite * PRO_SEITE - 1);
  const kunden = (data ?? []) as { id: string; nummer: number; name: string; firma: string; telefon: string; email: string; ort: string; erstellt_am: string; fahrzeuge: { kennzeichen: string }[] }[];
  return (
    <>
      <Kopf titel="Kunden">
        <Link href="/admin/kunden?neu=1" className="knopf knopf-dunkel">Kunde anlegen</Link>
      </Kopf>
      {geloescht ? <p role="status" className="mb-4 text-sm font-semibold text-ok">Kunde gelöscht.</p> : null}
      {neu ? (
        <Abschnitt titel="Neuer Kunde">
          <Formular aktion={kundeSpeichern.bind(null, null)} className="grid gap-4 sm:grid-cols-3">
            <Feld label="Name" name="name" wert={vorName?.slice(0, 120)} required />
            <Feld label="Telefon" name="telefon" typ="tel" />
            <Feld label="E-Mail" name="email" typ="email" wert={vorEmail?.slice(0, 200)} />
            <div className="sm:col-span-3"><Senden vorab="Angelegt">Anlegen</Senden></div>
          </Formular>
        </Abschnitt>
      ) : null}
      <form className="mb-4 max-w-sm">
        <input name="q" defaultValue={q} placeholder="Name, Telefon, E-Mail oder Kennzeichen" className="feld" aria-label="Suche" />
      </form>
      {kunden.length ? (
        <div className="bg-weiss p-4 md:p-6">
          <Tabelle liste kopf={["Name", "Fahrzeuge", "Telefon", "Ort", { text: "Seit", vor: "seit" }, { text: "Nr.", zahl: true, vor: "Nr." }]}>
            {kunden.map((k) => (
              <tr key={k.id} className="hover:bg-papier">
                <td>
                  <Link href={`/admin/kunden/${k.id}`} className="font-semibold hover:underline">{k.name}</Link>
                  {k.firma ? <span className="block text-grau">{k.firma}</span> : null}
                </td>
                <td className="zahlen">{k.fahrzeuge.map((f) => f.kennzeichen).join(", ")}</td>
                <td>{k.telefon}</td>
                <td>{k.ort}</td>
                <td className="zahlen whitespace-nowrap">{datum(k.erstellt_am)}</td>
                <td className="zahl">{k.nummer}</td>
              </tr>
            ))}
          </Tabelle>
        </div>
      ) : (
        <Leer>{q ? "Nichts gefunden." : "Noch keine Kunden. Sie entstehen automatisch mit der ersten Anfrage."}</Leer>
      )}
      <Seitennavigation seite={seite} anzahl={count ?? 0} filter={{ q }} />
    </>
  );
}
