import Link from "next/link";
import { Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { personName, planNummer, plaeneListe } from "@/lib/ablauf/daten";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText } from "@/lib/format";

export const metadata = { title: "Ablaufpläne" };

const ANSICHTEN = { offen: "Offen", erledigt: "Abgeschlossen", alle: "Alle" } as const;

/**
 * Alle Ablaufpläne: am Termin und ohne Termin. Von hier aus neue Pläne ohne Termin anlegen und ausgefüllte
 * Blätter einscannen (die Haken werden übernommen).
 */
export default async function AblaufListe({ searchParams }: { searchParams: Promise<{ ansicht?: string; q?: string }> }) {
  await benutzerMitRecht("termine");
  const { ansicht: a = "offen", q = "" } = await searchParams;
  const ansicht = (a in ANSICHTEN ? a : "offen") as keyof typeof ANSICHTEN;
  const { plaene, unmigriert } = await plaeneListe(ansicht);
  const s = q.toLowerCase();
  const liste = s ? plaene.filter((p) => [planNummer(p), p.titel, p.termin?.fahrzeug?.kennzeichen, p.termin?.kunde?.name, personName(p)].some((x) => x?.toLowerCase().includes(s))) : plaene;

  return (
    <>
      <Kopf titel="Ablaufpläne" unter="Was in der Werkstatt zu tun ist, zum Abhaken in der Team-App oder auf Papier.">
        <div className="knopfreihe">
          <Link href="/admin/ablaufplaene/scan" className="knopf knopf-rahmen">Blätter einscannen</Link>
          <Link href="/admin/ablaufplaene/neu" className="knopf knopf-dunkel">Neuer Ablaufplan</Link>
        </div>
      </Kopf>
      {unmigriert ? (
        <Leer>Für Ablaufpläne fehlt noch die Migration „ablaufplaene“ (Supabase, SQL-Editor).</Leer>
      ) : (
        <>
          <Reiter aktiv={`/admin/ablaufplaene?ansicht=${ansicht}`} eintraege={Object.entries(ANSICHTEN).map(([k, t]) => ({ href: `/admin/ablaufplaene?ansicht=${k}`, text: t }))} />
          <form className="mb-4 max-w-sm">
            <input type="hidden" name="ansicht" value={ansicht} />
            <input name="q" defaultValue={q} placeholder="Suche: Nr., Titel, Kennzeichen, Name" className="feld" aria-label="Suche" />
          </form>
          {liste.length ? (
            <div className="bg-weiss p-4 md:p-6">
              <Tabelle kopf={["Nr.", "Titel", "Termin", "Mitarbeiter", { text: "Erledigt", zahl: true }, "Stand"]}>
                {liste.map((p) => (
                  <tr key={p.id} className="hover:bg-papier">
                    <td className="zahlen whitespace-nowrap">
                      <Link href={`/admin/ablaufplaene/${p.id}`} className="font-semibold hover:underline">{planNummer(p)}</Link>
                    </td>
                    <td>
                      <Link href={`/admin/ablaufplaene/${p.id}`} className="hover:underline">{p.titel}</Link>
                    </td>
                    <td className="zahlen whitespace-nowrap">
                      {p.termin ? (p.termin.beginn ? datumKurzText(p.termin.beginn) : <span className="font-sans text-grau">ohne Zeit</span>) : <span className="font-sans text-grau">ohne Termin</span>}
                    </td>
                    <td>{personName(p) ?? <span className="text-grau">niemand</span>}</td>
                    <td className="zahl">{p.gesamt - p.offen} / {p.gesamt}</td>
                    <td>{p.erledigt_am ? <Marke ton="ok">abgeschlossen</Marke> : p.offen < p.gesamt ? <Marke ton="warnung">in Arbeit</Marke> : <Marke ton="hell">offen</Marke>}</td>
                  </tr>
                ))}
              </Tabelle>
            </div>
          ) : (
            <Leer>
              {q ? "Nichts passt zur Suche." : ansicht === "offen" ? "Kein offener Ablaufplan. Am Termin unter „Ablaufplan“ oder hier mit „Neuer Ablaufplan“ anlegen." : "Keine Ablaufpläne."}
            </Leer>
          )}
        </>
      )}
    </>
  );
}
