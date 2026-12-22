import Link from "@/components/ort-link";
import { FotoReihe } from "@/components/admin/zusatz-bereich";
import { datum, euro } from "@/lib/format";
import type { AkteFoto } from "@/lib/fahrzeugakte/daten";
import type { AkteEintrag, KmPunkt } from "@/lib/fahrzeugakte/regeln";

/** Bausteine der Fahrzeugakte, für Verwaltung und Team-App gleich. */

const km = (n: number) => `${n.toLocaleString("de-DE")} km`;

/** Fotos in dieser Reihenfolge: erst der Zustand vorher, dann nachher, dann der Rest. */
const FOTO_GRUPPEN: [string, string[]][] = [
  ["Vorher", ["vorher", "vorschaden", "mangel"]],
  ["Nachher", ["nachher"]],
  ["Weitere Fotos", ["arbeit"]],
];

export function Fotogruppen({ fotos }: { fotos: AkteFoto[] }) {
  return (
    <div className="flex flex-wrap gap-x-8">
      {FOTO_GRUPPEN.map(([titel, arten]) => {
        const liste = fotos.filter((f) => arten.includes(f.art));
        return liste.length ? (
          <div key={titel} className="mt-3">
            <p className="text-sm text-grau">{titel}</p>
            <FotoReihe fotos={liste} />
          </div>
        ) : null;
      })}
    </div>
  );
}

/** Chronologische Historie, jüngstes zuerst. `basis`: Verwaltung mit Links zu Termin und Rechnung, sonst nur Text. */
export function Historie({ eintraege, fotos, links }: { eintraege: AkteEintrag[]; fotos: AkteFoto[]; links: boolean }) {
  if (!eintraege.length) return <p className="text-grau">Noch keine abgeschlossenen Arbeiten.</p>;
  return (
    <ol className="divide-y divide-linie">
      {eintraege.map((e) => {
        const teile = e.arbeiten.filter((p) => p.teil);
        const arbeiten = e.arbeiten.filter((p) => !p.teil);
        const bilder = e.art === "besuch" ? fotos.filter((f) => f.terminId === e.id) : [];
        return (
          <li key={`${e.art}-${e.id}`} className="py-4 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="zahlen text-sm text-grau">
                  {e.tag ? datum(e.tag) : "ohne Datum"}
                  {e.km ? ` · ${km(e.km)}` : ""}
                  {e.art === "frueher" ? " · vor dem System" : ""}
                </p>
                <p className="font-semibold">
                  {links && e.art === "besuch" ? (
                    <Link href={`/admin/termine/${e.id}`} className="hover:underline">{e.titel}</Link>
                  ) : (
                    e.titel
                  )}
                </p>
              </div>
              {e.cent !== null ? <p className="zahlen shrink-0 font-semibold">{euro(e.cent)}</p> : null}
            </div>
            <Zeilen titel="Arbeiten" liste={arbeiten} />
            <Zeilen titel="Teile" liste={teile} />
            {e.rechnungen.length ? (
              <p className="mt-1 text-sm text-grau">
                Rechnung{" "}
                {e.rechnungen.map((r, i) => (
                  <span key={r.nummer} className="zahlen">
                    {i ? ", " : ""}
                    {links && r.id ? <Link href={`/admin/rechnungen/${r.id}`} className="underline">{r.nummer}</Link> : r.nummer}
                  </span>
                ))}
              </p>
            ) : null}
            <Fotogruppen fotos={bilder} />
          </li>
        );
      })}
    </ol>
  );
}

function Zeilen({ titel, liste }: { titel: string; liste: AkteEintrag["arbeiten"] }) {
  if (!liste.length) return null;
  return (
    <div className="mt-2 text-sm">
      <p className="text-grau">{titel}</p>
      <ul>
        {liste.map((p, i) => (
          <li key={i} className="flex gap-3">
            <span className="zahlen w-20 shrink-0 text-grau">{p.menge}</span>
            <span className="min-w-0 flex-1">{p.text}</span>
            {p.cent !== null ? <span className="zahlen shrink-0 text-grau">{euro(p.cent)}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Kilometerstände als Linie über der Zeit (Abstände maßstäblich) mit Tabelle darunter. Eine Reihe, eine Farbe;
 * beschriftet sind nur erster und letzter Stand, die übrigen nennt der Hinweis beim Darüberfahren und die Tabelle.
 */
export function KmVerlauf({ punkte }: { punkte: KmPunkt[] }) {
  if (!punkte.length) return <p className="text-sm text-grau">Noch kein Stand aus Besuchen oder Rechnungen.</p>;
  const [B, H, R] = [560, 150, 10];
  const zeiten = punkte.map((p) => Date.parse(p.tag));
  const werte = punkte.map((p) => p.km);
  const [t0, t1] = [Math.min(...zeiten), Math.max(...zeiten)];
  const [k0, k1] = [Math.min(...werte), Math.max(...werte)];
  const x = (i: number) => R + ((zeiten[i] - t0) / (t1 - t0 || 1)) * (B - 2 * R);
  const y = (i: number) => H - R - ((werte[i] - k0) / (k1 - k0 || 1)) * (H - 2 * R);
  return (
    <>
      {punkte.length > 1 ? (
        <figure>
          <svg viewBox={`0 0 ${B} ${H}`} className="h-auto w-full text-tinte" role="img" aria-label={`Kilometerstand von ${km(werte[0])} am ${datum(punkte[0].tag)} bis ${km(werte[werte.length - 1])} am ${datum(punkte[punkte.length - 1].tag)}`}>
            <line x1={R} x2={B - R} y1={H - 1} y2={H - 1} className="stroke-linie" strokeWidth={1} />
            <polyline points={punkte.map((_, i) => `${x(i)},${y(i)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
            {punkte.map((p, i) => (
              <g key={p.tag}>
                <title>{`${datum(p.tag)}: ${km(p.km)}`}</title>
                {/* Größere unsichtbare Fläche, damit der Hinweis leicht zu treffen ist */}
                <circle cx={x(i)} cy={y(i)} r={14} fill="transparent" />
                <circle cx={x(i)} cy={y(i)} r={4.5} className="stroke-weiss" fill="currentColor" strokeWidth={2} />
              </g>
            ))}
          </svg>
          <figcaption className="zahlen flex justify-between text-sm text-grau">
            <span>{datum(punkte[0].tag)}</span>
            <span>{datum(punkte[punkte.length - 1].tag)}</span>
          </figcaption>
        </figure>
      ) : null}
      <ul className={`text-sm ${punkte.length > 1 ? "mt-4" : ""}`}>
        {[...punkte].reverse().map((p) => (
          <li key={p.tag} className="zahlen flex justify-between gap-3 py-0.5">
            <span className="text-grau">{datum(p.tag)}</span>
            <span>
              {p.auffaellig ? <span className="text-rot">niedriger als vorher </span> : null}
              {km(p.km)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
