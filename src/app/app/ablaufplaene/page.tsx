import { Marke } from "@/components/admin/ui";
import { Karte, MobilKopf, MobilReiter } from "@/components/mobil/teile";
import { personName, planNummer, plaeneListe } from "@/lib/ablauf/daten";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText } from "@/lib/format";

export const metadata = { title: "Ablaufpläne" };

/** Ablaufpläne in der Werkstatt-App: offene und abgeschlossene, ein Tipp öffnet den Plan (dort einscannen). */
export default async function AppAblaufplaene({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  await benutzerMitRecht("termine");
  const ansicht = (await searchParams).ansicht === "erledigt" ? "erledigt" : "offen";
  const { plaene, unmigriert } = await plaeneListe(ansicht);
  return (
    <>
      <MobilKopf titel="Ablaufpläne" unter={`${plaene.length} ${ansicht === "offen" ? "offen" : "abgeschlossen"}`} zurueck="/app/mehr" />
      <MobilReiter
        aktiv={`/app/ablaufplaene?ansicht=${ansicht}`}
        eintraege={[
          { href: "/app/ablaufplaene?ansicht=offen", text: "Offen" },
          { href: "/app/ablaufplaene?ansicht=erledigt", text: "Abgeschlossen" },
        ]}
      />
      {unmigriert ? <p className="p-4 text-grau">Für Ablaufpläne fehlt noch die Migration „ablaufplaene“.</p> : null}
      <div className="grid grid-cols-1 gap-px bg-linie">
        {plaene.map((p) => (
          <Karte key={p.id} href={`/app/ablaufplaene/${p.id}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.titel}</span>
                <span className="zahlen block truncate text-sm text-grau">
                  {[planNummer(p), p.termin?.beginn ? datumKurzText(p.termin.beginn) : p.termin ? "" : "ohne Termin", personName(p)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="zahlen block text-sm text-grau">
                  {p.gesamt - p.offen} / {p.gesamt}
                </span>
                {p.erledigt_am ? <Marke ton="ok">fertig</Marke> : p.offen < p.gesamt ? <Marke ton="warnung">in Arbeit</Marke> : <Marke ton="hell">offen</Marke>}
              </span>
            </div>
          </Karte>
        ))}
      </div>
      {!plaene.length && !unmigriert ? <p className="px-4 py-8 text-center text-grau">{ansicht === "offen" ? "Kein offener Ablaufplan. Am Termin „Ablaufplan anlegen“." : "Noch keiner abgeschlossen."}</p> : null}
    </>
  );
}
