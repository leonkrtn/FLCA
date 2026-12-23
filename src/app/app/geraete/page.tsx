import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { GeraetZeile } from "@/components/geraete/mobil";
import { Scanner } from "@/components/geraete/scanner";
import { Hinweis, Leer, Marke } from "@/components/admin/ui";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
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
      <MobilKopf titel="Geräte" zurueck="/app/mehr" />
      <Inhalt>
        <div className="grid gap-2">
          {unmigriert ? <Hinweis>Die Geräteverwaltung ist noch nicht eingerichtet (Migration fehlt).</Hinweis> : null}
          {sp.nicht ? <Hinweis>Zur Nummer „{sp.nicht}“ gibt es kein Gerät.</Hinweis> : null}
          <Karte>
            <Scanner />
          </Karte>
        </div>
        {f.stoerungen.length || dringend.length ? (
          <Gruppe titel="Steht an" anzahl={f.stoerungen.length + dringend.length}>
            <ul className="liste">
              {f.stoerungen.map((s) => (
                <Zeile key={s.id} href={`/app/geraete/${s.geraet.id}`} titel={s.geraet.name} unter={s.beschreibung} rechts={<Marke ton={s.art === "defekt" ? "rot" : "warnung"}>{s.art === "defekt" ? "Defekt" : "Schaden"}</Marke>} pfeil />
              ))}
              {dringend.map((x) => (
                <Zeile
                  key={x.schluessel}
                  href={x.geraetId ? `/app/geraete/${x.geraetId}` : undefined}
                  titel={x.titel}
                  unter={x.detail}
                  rechts={<span className={`zahlen text-sm ${x.stufe === "ueberfaellig" ? "font-semibold text-rot" : "text-grau"}`}>{datum(x.datum)}</span>}
                  pfeil={Boolean(x.geraetId)}
                />
              ))}
            </ul>
          </Gruppe>
        ) : null}
        <Gruppe titel="Alle Geräte" anzahl={liste.length}>
          <div className="grid gap-2">
            <Suchfeld wert={sp.q} text="Name, Nummer, Seriennummer" />
            {liste.length ? (
              <ul className="liste">
                {liste.map((g) => (
                  <GeraetZeile key={g.id} g={g} href={`/app/geraete/${g.id}`} unter={unter(g)} />
                ))}
              </ul>
            ) : (
              <Karte>
                <Leer>{q ? "Nichts gefunden." : "Noch keine Geräte."}</Leer>
              </Karte>
            )}
            <Link href="/app/geraete/alle?neu=1" className="knopf knopf-rahmen">
              Gerät anlegen
            </Link>
          </div>
        </Gruppe>
      </Inhalt>
    </>
  );
}
