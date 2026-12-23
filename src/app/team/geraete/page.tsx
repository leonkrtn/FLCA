import { Hinweis, Leer } from "@/components/admin/ui";
import { Suchfeld } from "@/components/admin/suchfeld";
import { notFound } from "next/navigation";
import { GeraetZeile, PflegeKarte } from "@/components/geraete/mobil";
import { Scanner } from "@/components/geraete/scanner";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { datum } from "@/lib/format";
import { ausgegebenAn, einrichtung, geraeteListe, pflegeFuer, unterweisungenFuer } from "@/lib/geraete/daten";

export const metadata = { title: "Geräte" };

/** Team-App: scannen, was ich habe, was zu pflegen ist, wo ich unterwiesen werden muss, alle Geräte. Ohne Preise. */
export default async function TeamGeraete({ searchParams }: { searchParams: Promise<{ q?: string; nicht?: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  if (!module.geraete) notFound();
  const sp = await searchParams;
  const [{ geraete }, pflege, unterweisung, { standorte }, beiMir] = await Promise.all([
    weich(geraeteListe(), { geraete: [], unmigriert: true }, "Geräte in der Team-App"),
    weich(pflegeFuer(b.id), [], "Pflege in der Team-App"),
    weich(unterweisungenFuer(b.id), [], "Unterweisungen in der Team-App"),
    einrichtung(),
    weich(ausgegebenAn(b.id), [], "Ausgegebene Geräte in der Team-App"),
  ]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const aktiv = geraete.filter((g) => !g.abgang_am);
  const meine = aktiv.filter((g) => beiMir.some((x) => x.id === g.id));
  const liste = aktiv.filter((g) => !q || [g.name, g.inventarnummer, g.hersteller, g.modell].some((x) => x.toLowerCase().includes(q)));
  const ort = (id: string | null) => standorte.find((s) => s.id === id)?.name ?? "";
  return (
    <>
      <MobilKopf titel="Geräte" zurueck="/team/mehr" />
      <Inhalt>
        <div className="grid gap-2">
          {sp.nicht ? <Hinweis>Zur Nummer „{sp.nicht}“ gibt es kein Gerät.</Hinweis> : null}
          <Karte>
            <Scanner />
          </Karte>
        </div>
        {pflege.length ? (
          <Gruppe titel="Pflege heute" anzahl={pflege.length}>
            <div className="gleich-hoch gap-2">
              {pflege.map((a) => (
                <PflegeKarte key={a.id} a={a} geraet={a.geraet} basis="/team/geraete" />
              ))}
            </div>
          </Gruppe>
        ) : null}
        {unterweisung.length ? (
          <Gruppe titel="Unterweisung nötig" anzahl={unterweisung.length}>
            <ul className="liste">
              {unterweisung.map((u) => (
                <Zeile key={u.geraet.id} href={`/team/geraete/${u.geraet.id}#unterweisung`} titel={u.geraet.name} unter={u.gueltigBis ? `abgelaufen am ${datum(u.gueltigBis)}` : "Betriebsanweisung lesen und bestätigen"} pfeil />
              ))}
            </ul>
          </Gruppe>
        ) : null}
        {meine.length ? (
          <Gruppe titel="Bei dir" anzahl={meine.length}>
            <ul className="liste">
              {meine.map((g) => (
                <GeraetZeile key={g.id} g={g} href={`/team/geraete/${g.id}`} unter={ort(g.standort_id)} />
              ))}
            </ul>
          </Gruppe>
        ) : null}
        <Gruppe titel="Alle Geräte" anzahl={liste.length}>
          <div className="grid gap-2">
            <Suchfeld wert={sp.q} text="Name oder Nummer" />
            {liste.length ? (
              <ul className="liste">
                {liste.map((g) => (
                  <GeraetZeile key={g.id} g={g} href={`/team/geraete/${g.id}`} unter={[ort(g.standort_id), g.bei ? `bei ${g.bei}` : ""].filter(Boolean).join(" · ")} />
                ))}
              </ul>
            ) : (
              <Karte>
                <Leer>{q ? "Nichts gefunden." : "Noch keine Geräte."}</Leer>
              </Karte>
            )}
          </div>
        </Gruppe>
      </Inhalt>
    </>
  );
}
