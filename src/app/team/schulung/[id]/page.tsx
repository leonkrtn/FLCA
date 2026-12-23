import { Hinweis } from "@/components/admin/ui";
import { notFound } from "next/navigation";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { LektionInhalt } from "@/components/schulung/lektion";
import { benutzerMitRecht } from "@/lib/auth";
import { darf } from "@/lib/rollen";
import { bildAdressen, lektionLaden, schulungLaden, sichtbar } from "@/lib/schulung/daten";
import { dauerText } from "@/lib/schulung/inhalt";

export const metadata = { title: "Lektion" };

/** Woher man kam, darf nur eine Seite der Team-App sein (kein Sprung nach außen über den Link). */
const zurueckNach = (von: string | undefined) => (von && /^\/team(\/[\w-]+)*$/.test(von) ? von : "/team/schulung");

/**
 * Eine Lektion in der Team-App. Erreichbar aus der Schulung und als „Anleitung“ vom Auftrag, deshalb reist
 * „zurück“ als `?von=` mit. Entwürfe und archivierte Lektionen sehen nur, wer die Schulung pflegt (Vorschau).
 */
export default async function TeamLektion({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ von?: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  const { von } = await searchParams;
  const l = await lektionLaden(id);
  const pflegt = darf(b.rolle, "schulung");
  if (!l || (!sichtbar(l) && !pflegt)) notFound();
  const [bilder, { lektionen }] = await Promise.all([bildAdressen(l.inhalt), schulungLaden()]);
  // „Siehe auch“ in der gewählten Reihenfolge; gelöschte, archivierte und Entwürfe fallen heraus
  const siehe = l.siehe_auch.map((x) => lektionen.find((y) => y.id === x)).filter((x) => x && sichtbar(x)) as typeof lektionen;
  const zurueck = zurueckNach(von);

  return (
    <>
      <MobilKopf titel={l.titel} zurueck={zurueck} />
      <Inhalt>
        {!sichtbar(l) ? (
          <Hinweis>
            <span className="font-semibold">{l.archiviert_am ? "Archiviert." : "Entwurf."}</span> Das Team sieht diese Lektion noch nicht.
          </Hinweis>
        ) : null}
        <Karte className="py-4">
          <LektionInhalt l={l} bilder={bilder} ohneTitel />
        </Karte>
        {siehe.length ? (
          <Gruppe titel="Siehe auch">
            <ul className="liste">
              {siehe.map((x) => (
                <Zeile
                  key={x.id}
                  href={`/team/schulung/${x.id}${zurueck !== "/team/schulung" ? `?von=${encodeURIComponent(zurueck)}` : ""}`}
                  titel={x.titel}
                  rechts={<span className="zahlen text-sm text-grau">{[x.video_url ? "Video" : "", dauerText(x.dauer_min)].filter(Boolean).join(" · ")}</span>}
                  pfeil
                />
              ))}
            </ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
