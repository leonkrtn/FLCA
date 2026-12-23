import { KontoKarte, KontoLeer } from "@/components/site/konto-ui";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PraemieEinloesen } from "@/components/site/konto-aktionen";
import { Fortschritt, Stufen } from "@/components/site/stufen";
import { einstellungen } from "@/lib/einstellungen";
import { datum } from "@/lib/format";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { einloesungenLaden, praemienLaden, punkteVerlauf, treueStand } from "@/lib/treue/daten";

export const metadata: Metadata = { title: "Prämien" };

const STATUS = { offen: "offen", eingeloest: "erhalten", storniert: "storniert, Punkte zurück" } as const;
const zahl = (n: number) => n.toLocaleString("de-DE");

export default async function KontoPraemien() {
  const k = await kontoPflicht();
  const [e, stand, praemien, einloesungen, verlauf] = await Promise.all([
    einstellungen(),
    treueStand(k.kunde.id),
    praemienLaden(),
    einloesungenLaden(k.kunde.id),
    punkteVerlauf(k.kunde.id),
  ]);
  if (!e.treue.aktiv || !stand) notFound();
  const offen = einloesungen.filter((x) => x.status === "offen");

  const fertig = einloesungen.filter((x) => x.status !== "offen").slice(0, 5);

  return (
    <div className="grid gap-6">
      <Gruppe titel="Ihre Punkte">
        <KontoKarte>
          <p className="flex items-end justify-between gap-3">
            <span className="zahlen schmal text-5xl">{zahl(stand.punkte.stand)}</span>
            <span className="truncate font-semibold">{stand.stufe?.name ?? "Neukunde"}</span>
          </p>
          <Fortschritt stand={stand} />
        </KontoKarte>
        <p className="mt-2 px-1 text-sm text-grau">
          Für jeden bezahlten Euro gibt es {e.treue.punkteJeEuro === 1 ? "einen Punkt" : `${zahl(e.treue.punkteJeEuro)} Punkte`}. Punkte gelten {e.treue.verfallJahre} Jahre.
          {stand.punkte.baldVerfallend ? ` ${zahl(stand.punkte.baldVerfallend)} davon verfallen am ${stand.punkte.baldAm ? datum(stand.punkte.baldAm) : "bald"}.` : ""}{" "}
          <Link href="/teilnahmebedingungen" className="underline">
            Teilnahmebedingungen
          </Link>
        </p>
      </Gruppe>

      {offen.length ? (
        <Gruppe titel="Eingelöst, noch nicht abgeholt" anzahl={offen.length}>
          <ul className="liste">
            {offen.map((x) => (
              <Zeile key={x.id} titel={x.name} unter="Code bei der Abgabe nennen" rechts={<span className="zahlen text-lg font-semibold tracking-[0.12em]">{x.code}</span>} />
            ))}
          </ul>
        </Gruppe>
      ) : null}

      <Gruppe titel="Prämien">
        {praemien.length ? (
          <ul className="gleich-hoch gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {praemien.map((p) => (
              <li key={p.id}>
                <KontoKarte className="flex h-full flex-col">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">{p.name}</span>
                    <span className="zahlen shrink-0 font-semibold">{zahl(p.punkte)} P.</span>
                  </p>
                  {p.beschreibung ? <p className="mt-1 text-sm text-grau">{p.beschreibung}</p> : null}
                  <div className="mt-auto pt-3">
                    <PraemieEinloesen praemieId={p.id} name={p.name} punkte={p.punkte} stand={stand.punkte.stand} />
                  </div>
                </KontoKarte>
              </li>
            ))}
          </ul>
        ) : (
          <KontoLeer>Die Prämien stehen bald hier.</KontoLeer>
        )}
      </Gruppe>

      <Stufen stand={stand} anzahlungAktiv={e.anzahlung.aktiv} />

      {verlauf.length || fertig.length ? (
        <Gruppe titel="Verlauf">
          <ul className="liste">
            {verlauf.map((v, i) => (
              <Zeile key={i} titel={v.text} unter={datum(v.erstellt_am)} rechts={<span className={`zahlen font-semibold ${v.punkte < 0 ? "text-grau" : ""}`}>{`${v.punkte > 0 ? "+" : ""}${zahl(v.punkte)}`}</span>} />
            ))}
          </ul>
          {fertig.length ? <p className="mt-2 px-1 text-sm text-grau">{fertig.map((x) => `${x.name}: ${STATUS[x.status]}`).join(" · ")}</p> : null}
        </Gruppe>
      ) : null}
    </div>
  );
}
