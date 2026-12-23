import { Suchfeld } from "@/components/admin/suchfeld";
import { PRO_SEITE, seiteVon, Seitennavigation } from "@/components/admin/seitennavigation";
import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Feld, Hinweis, Kopf, Leer, Tabelle } from "@/components/admin/ui";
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
        <Link href="/admin/kunden?neu=1" className="knopf knopf-rot">Kunde anlegen</Link>
      </Kopf>
      {geloescht ? <Hinweis ton="ok" className="mb-4">Kunde gelöscht.</Hinweis> : null}
      {neu ? (
        <Abschnitt titel="Neuer Kunde">
          <Formular aktion={kundeSpeichern.bind(null, null)} className="hauptsache grid gap-4 sm:grid-cols-3">
            <Feld label="Name" name="name" wert={vorName?.slice(0, 120)} required />
            <Feld label="Telefon" name="telefon" typ="tel" />
            <Feld label="E-Mail" name="email" typ="email" wert={vorEmail?.slice(0, 200)} />
            <div className="sm:col-span-3"><Senden art="rot" vorab="Angelegt">Anlegen</Senden></div>
          </Formular>
        </Abschnitt>
      ) : null}
      <Suchfeld wert={q} text="Name, Telefon, E-Mail oder Kennzeichen" className="mb-4" />
      {kunden.length ? (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Tabelle liste breiten={[27, 20, 17, 15, 11, 10]} kopf={["Name", "Fahrzeuge", "Telefon", "Ort", { text: "Seit", vor: "seit", klasse: "max-lg:hidden" }, { text: "Nr.", zahl: true, vor: "Nr." }]}>
            {kunden.map((k) => (
              <tr key={k.id} className="hover:bg-papier">
                {/* Einzeilig, sonst sind die Zeilen je nach Name und Firma verschieden hoch */}
                <td className="max-w-64 truncate app:max-w-none">
                  <Link href={`/admin/kunden/${k.id}`} className="font-semibold hover:underline">{k.name}</Link>
                  {k.firma ? <span className="text-grau app:block"><span className="app:hidden"> · </span>{k.firma}</span> : null}
                </td>
                <td className="zahlen max-w-48 truncate app:max-w-none">{k.fahrzeuge.map((f) => f.kennzeichen).join(", ")}</td>
                <td className="whitespace-nowrap">{k.telefon}</td>
                <td className="max-w-40 truncate app:max-w-none">{k.ort}</td>
                <td className="zahlen whitespace-nowrap max-lg:hidden app:hidden">{datum(k.erstellt_am)}</td>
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
