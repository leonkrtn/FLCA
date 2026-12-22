import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { GeraetKarte } from "@/components/geraete/mobil";
import { Scanner } from "@/components/geraete/scanner";
import { Marke } from "@/components/admin/ui";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datum } from "@/lib/format";
import { einrichtung, faelligLaden, geraeteListe } from "@/lib/geraete/daten";

export const metadata = { title: "Geräte" };

/** Werkstatt-App (Inhaber, Büro): scannen, was ansteht, alle Geräte mit Suche. */
export default async function AppGeraete({ searchParams }: { searchParams: Promise<{ q?: string; nicht?: string }> }) {
  await benutzerMitRecht("geraete");
  const { module } = await einstellungen();
  if (!module.geraete) notFound();
  const sp = await searchParams;
  const [{ geraete, unmigriert }, f, { kategorien, standorte }] = await Promise.all([geraeteListe(), faelligLaden(false), einrichtung()]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const aktiv = geraete.filter((g) => !g.abgang_am);
  const liste = aktiv.filter((g) => !q || [g.name, g.inventarnummer, g.hersteller, g.modell, g.seriennummer].some((x) => x.toLowerCase().includes(q)));
  const dringend = f.liste.filter((x) => x.stufe !== "spaeter").slice(0, 8);
  const unter = (g: (typeof geraete)[number]) => [kategorien.find((k) => k.id === g.kategorie_id)?.name, standorte.find((s) => s.id === g.standort_id)?.name, g.bei ? `bei ${g.bei}` : ""].filter(Boolean).join(" · ");
  return (
    <>
      <MobilKopf titel="Geräte" unter={`${aktiv.length} im Bestand`} zurueck="/app/mehr" />
      <div className="grid gap-2 p-2">
        {unmigriert ? <Karte>Die Geräteverwaltung ist noch nicht eingerichtet (Migration fehlt).</Karte> : null}
        {sp.nicht ? <p className="bg-kreide px-4 py-3 font-semibold">Zur Nummer „{sp.nicht}“ gibt es kein Gerät.</p> : null}
        <Karte>
          <Scanner />
        </Karte>
        {f.stoerungen.length || dringend.length ? <h2 className="px-2 pt-4 font-semibold">Steht an</h2> : null}
        {f.stoerungen.map((s) => (
          <Karte key={s.id} href={`/app/geraete/${s.geraet.id}`} className={s.art === "defekt" ? "border-l-4 border-rot" : "border-l-4 border-kreide"}>
            <span className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-semibold">{s.geraet.name}</span>
              <Marke ton={s.art === "defekt" ? "rot" : "warnung"}>{s.art === "defekt" ? "Defekt" : "Schaden"}</Marke>
            </span>
            <span className="block truncate text-sm text-grau">{s.beschreibung}</span>
          </Karte>
        ))}
        {dringend.map((x) => (
          <Karte key={x.schluessel} href={x.geraetId ? `/app/geraete/${x.geraetId}` : undefined}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">{x.titel}</span>
              <span className={`zahlen shrink-0 text-sm ${x.stufe === "ueberfaellig" ? "font-semibold text-rot" : "text-grau"}`}>{datum(x.datum)}</span>
            </span>
            <span className="block truncate text-sm text-grau">{x.detail}</span>
          </Karte>
        ))}
        <h2 className="px-2 pt-4 font-semibold">Alle Geräte</h2>
        <form className="px-0">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Name, Nummer, Seriennummer" className="feld" aria-label="Suche" type="search" />
        </form>
        {liste.map((g) => (
          <GeraetKarte key={g.id} g={g} href={`/app/geraete/${g.id}`} unter={unter(g)} />
        ))}
        {!liste.length ? <p className="px-2 py-6 text-center text-grau">{q ? "Nichts gefunden." : "Noch keine Geräte."}</p> : null}
        <Link href="/app/geraete/alle?neu=1" className="knopf knopf-rahmen mt-2 w-full">
          Gerät anlegen
        </Link>
      </div>
    </>
  );
}
