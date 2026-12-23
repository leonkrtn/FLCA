import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { Hinweis, Leer, Marke } from "@/components/admin/ui";
import { Inhalt, Karte, MobilKopf, MobilReiter, Zeile } from "@/components/mobil/teile";
import { personName, planNummer, plaeneListe } from "@/lib/ablauf/daten";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText } from "@/lib/format";

export const metadata = { title: "Ablaufpläne" };

/** Ablaufpläne in der Werkstatt-App: offene und abgeschlossene, ein Tipp öffnet den Plan (dort einscannen). */
export default async function AppAblaufplaene({ searchParams }: { searchParams: Promise<{ ansicht?: string; q?: string }> }) {
  await benutzerMitRecht("termine");
  const { ansicht: a = "offen", q = "" } = await searchParams;
  const ansicht = a === "erledigt" || a === "alle" ? a : "offen";
  const { plaene, unmigriert } = await plaeneListe(ansicht, q.trim());
  return (
    <>
      <MobilKopf titel="Ablaufpläne" zurueck="/app/mehr" />
      <Inhalt>
      <div className="grid gap-2">
      <Link href="/app/ablaufplaene/neu" className="knopf knopf-rot">Neuer Ablaufplan</Link>
      <MobilReiter
        aktiv={`/app/ablaufplaene?ansicht=${ansicht}`}
        eintraege={[
          { href: "/app/ablaufplaene?ansicht=offen", text: "Offen" },
          { href: "/app/ablaufplaene?ansicht=erledigt", text: "Abgeschlossen" },
          { href: "/app/ablaufplaene?ansicht=alle", text: "Alle" },
        ]}
      />
      <Suchfeld wert={q} text="Nr., Titel, Kennzeichen, Name" versteckt={{ ansicht }} />
      </div>
      {unmigriert ? <Hinweis>Für Ablaufpläne fehlt noch die Migration „ablaufplaene“.</Hinweis> : null}
      {plaene.length ? (
        <ul className="liste">
          {plaene.map((p) => (
            <Zeile
              key={p.id}
              href={`/app/ablaufplaene/${p.id}`}
              titel={p.titel}
              unter={[planNummer(p), p.termin?.beginn ? datumKurzText(p.termin.beginn) : p.termin ? "" : "ohne Termin", personName(p)].filter(Boolean).join(" · ")}
              rechts={
                <>
                  <span className="zahlen text-sm text-grau">
                    {p.gesamt - p.offen}/{p.gesamt}
                  </span>
                  {p.erledigt_am ? <Marke ton="ok">fertig</Marke> : p.offen < p.gesamt ? <Marke ton="warnung">in Arbeit</Marke> : <Marke ton="hell">offen</Marke>}
                </>
              }
            />
          ))}
        </ul>
      ) : unmigriert ? null : (
        <Karte>
          <Leer>{q ? "Nichts passt zur Suche." : ansicht === "offen" ? "Kein offener Ablaufplan." : "Noch keine Ablaufpläne."}</Leer>
        </Karte>
      )}
      </Inhalt>
    </>
  );
}
