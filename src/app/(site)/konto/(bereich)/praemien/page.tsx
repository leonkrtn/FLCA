import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PraemieEinloesen } from "@/components/site/konto-aktionen";
import { Stufen } from "@/components/site/stufen";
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

  return (
    <div className="grid gap-10">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-grau">Ihre Punkte</p>
          <p className="zahlen schmal text-6xl">{zahl(stand.punkte.stand)}</p>
        </div>
        <p className="max-w-md text-sm text-grau">
          Für jeden bezahlten Euro gibt es {e.treue.punkteJeEuro === 1 ? "einen Punkt" : `${zahl(e.treue.punkteJeEuro)} Punkte`}. Punkte gelten {e.treue.verfallJahre} Jahre.
          {stand.punkte.baldVerfallend ? ` ${zahl(stand.punkte.baldVerfallend)} davon verfallen am ${stand.punkte.baldAm ? datum(stand.punkte.baldAm) : "bald"}.` : ""}{" "}
          <Link href="/teilnahmebedingungen" className="underline">
            Teilnahmebedingungen
          </Link>
        </p>
      </section>

      {offen.length ? (
        <section>
          <h2 className="schmal mb-4 text-3xl">Eingelöst, noch nicht abgeholt</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {offen.map((x) => (
              <li key={x.id} className="rounded-lg bg-flaeche px-5 py-4">
                <p className="font-semibold">{x.name}</p>
                <p className="mt-1">
                  Code <span className="zahlen text-2xl font-semibold tracking-[0.15em]">{x.code}</span>
                </p>
                <p className="mt-1 text-sm text-grau">Nennen Sie den Code bei der Terminanfrage oder bei der Abgabe des Autos.</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="schmal mb-4 text-3xl">Prämien</h2>
        {praemien.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {praemien.map((p) => (
              <li key={p.id} className="grid content-between gap-4 rounded-lg bg-flaeche p-5">
                <div>
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  {p.beschreibung ? <p className="mt-1 text-sm text-tinte/80">{p.beschreibung}</p> : null}
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <PraemieEinloesen praemieId={p.id} name={p.name} punkte={p.punkte} moeglich={stand.punkte.stand >= p.punkte} />
                  <span className="zahlen schmal text-3xl">{zahl(p.punkte)} P.</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-grau">Die Prämien stehen bald hier.</p>
        )}
      </section>

      <Stufen stand={stand} anzahlungAktiv={e.anzahlung.aktiv} />

      {verlauf.length || einloesungen.length ? (
        <section>
          <h2 className="schmal mb-4 text-3xl">Verlauf</h2>
          <ul className="grid gap-1">
            {verlauf.map((v, i) => (
              <li key={i} className="flex justify-between gap-4 rounded-md px-3 py-2 odd:bg-flaeche">
                <span>
                  <span className="text-sm text-grau">{datum(v.erstellt_am)}</span> {v.text}
                </span>
                <span className={`zahlen font-semibold ${v.punkte < 0 ? "text-grau" : ""}`}>
                  {v.punkte > 0 ? "+" : ""}
                  {zahl(v.punkte)}
                </span>
              </li>
            ))}
          </ul>
          {einloesungen.some((x) => x.status !== "offen") ? (
            <p className="mt-3 text-sm text-grau">
              {einloesungen
                .filter((x) => x.status !== "offen")
                .slice(0, 5)
                .map((x) => `${x.name}: ${STATUS[x.status]}`)
                .join(" · ")}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
