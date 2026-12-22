import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { GeraetKarte, PflegeKarte } from "@/components/geraete/mobil";
import { Scanner } from "@/components/geraete/scanner";
import { Karte, MobilKopf } from "@/components/mobil/teile";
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
      <MobilKopf titel="Geräte" unter="Scannen, melden, pflegen" zurueck="/team/mehr" />
      <div className="grid gap-2 p-2">
        {sp.nicht ? <p className="bg-kreide px-4 py-3 font-semibold">Zur Nummer „{sp.nicht}“ gibt es kein Gerät.</p> : null}
        <Karte>
          <Scanner />
        </Karte>
        {pflege.length ? <h2 className="px-2 pt-4 font-semibold">Pflege heute</h2> : null}
        {pflege.map((a) => (
          <PflegeKarte key={a.id} a={a} geraet={a.geraet} basis="/team/geraete" />
        ))}
        {unterweisung.length ? <h2 className="px-2 pt-4 font-semibold">Unterweisung nötig</h2> : null}
        {unterweisung.map((u) => (
          <Karte key={u.geraet.id} href={`/team/geraete/${u.geraet.id}#unterweisung`} className="border-l-4 border-kreide">
            <span className="block font-semibold">{u.geraet.name}</span>
            <span className="block text-sm text-grau">{u.gueltigBis ? `abgelaufen am ${datum(u.gueltigBis)}` : "Betriebsanweisung lesen und bestätigen"}</span>
          </Karte>
        ))}
        {meine.length ? <h2 className="px-2 pt-4 font-semibold">Bei dir</h2> : null}
        {meine.map((g) => (
          <GeraetKarte key={g.id} g={g} href={`/team/geraete/${g.id}`} unter={ort(g.standort_id)} />
        ))}
        <h2 className="px-2 pt-4 font-semibold">Alle Geräte</h2>
        <form>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Name oder Nummer" className="feld" aria-label="Suche" type="search" />
        </form>
        {liste.map((g) => (
          <GeraetKarte key={g.id} g={g} href={`/team/geraete/${g.id}`} unter={[ort(g.standort_id), g.bei ? `bei ${g.bei}` : ""].filter(Boolean).join(" · ")} />
        ))}
        {!liste.length ? <p className="px-2 py-6 text-center text-grau">{q ? "Nichts gefunden." : "Noch keine Geräte."}</p> : null}
        <Link href="/team/mehr" className="knopf knopf-rahmen mt-2 w-full">
          Zurück zu Mehr
        </Link>
      </div>
    </>
  );
}
