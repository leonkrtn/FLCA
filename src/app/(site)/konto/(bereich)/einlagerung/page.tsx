import type { Metadata } from "next";
import { Leer } from "@/components/site/konto-ui";
import { RAEDER, rdksAus, rdksWarnungen, ZUSTAND_TEXT } from "@/lib/einlagerung/rdks";
import { datum } from "@/lib/format";
import { kontoEinlagerungen } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Einlagerung" };

const SAISON: Record<string, string> = { sommer: "Sommerreifen", winter: "Winterreifen", ganzjahr: "Ganzjahresreifen" };
const mm = (x: number | null) => (x === null ? "–" : `${String(x).replace(".", ",")} mm`);

export default async function KontoEinlagerung() {
  const k = await kontoPflicht();
  const liste = await kontoEinlagerungen(k.kunde.id);
  if (!liste.length) return <Leer>Bei uns sind keine Räder von Ihnen eingelagert.</Leer>;
  return (
    <ul className="grid gap-4">
      {liste.map((e) => {
        const rdks = rdksAus(e.rdks);
        const warnungen = rdksWarnungen(rdks);
        const profil = [e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr];
        return (
          <li key={e.id} className="grid gap-4 rounded-lg bg-flaeche p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="schmal text-3xl">
                {SAISON[e.saison] ?? "Räder"} {e.fahrzeug ? <span className="text-grau">· {e.fahrzeug.kennzeichen}</span> : null}
              </h2>
              <span className="text-sm text-grau">{e.ausgelagert_am ? `ausgelagert am ${datum(e.ausgelagert_am)}` : `eingelagert seit ${datum(e.eingelagert_am)}`}</span>
            </div>
            <p>
              {e.anzahl} {e.mit_felgen ? "Räder mit Felge" : "Reifen"}
              {e.reifen_marke ? ` · ${e.reifen_marke}` : ""}
              {e.reifengroesse ? ` · ${e.reifengroesse}` : ""}
              {e.dot ? ` · DOT ${e.dot}` : ""}
            </p>
            <div>
              <p className="mb-2 text-sm text-grau">Profiltiefe</p>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {RAEDER.map(([r, name], i) => (
                  <div key={r} className="rounded-md bg-boden px-3 py-2">
                    <dt className="text-xs text-grau">{name}</dt>
                    <dd className={`zahlen font-semibold ${profil[i] !== null && Number(profil[i]) < 3 ? "text-fehler" : ""}`}>{mm(profil[i] === null ? null : Number(profil[i]))}</dd>
                  </div>
                ))}
              </dl>
              {profil.some((p) => p !== null && Number(p) < 3) ? <p className="mt-2 text-sm text-fehler">Unter 3 mm empfehlen wir neue Reifen (bei Winterreifen unter 4 mm).</p> : null}
            </div>
            {e.rdks_vorhanden !== null && e.rdks_vorhanden !== undefined ? (
              <div>
                <p className="mb-1 text-sm text-grau">Reifendrucksensoren (RDKS)</p>
                {e.rdks_vorhanden ? (
                  <>
                    <p>Vorhanden{e.rdks_typ ? ` · ${e.rdks_typ}` : ""}</p>
                    {RAEDER.some(([r]) => rdks[r].zustand) ? (
                      <p className="text-sm text-grau">{RAEDER.filter(([r]) => rdks[r].zustand).map(([r, n]) => `${n}: ${ZUSTAND_TEXT[rdks[r].zustand as "ok"]}`).join(" · ")}</p>
                    ) : null}
                    {warnungen.length ? <p className="mt-1 text-fehler">Beim nächsten Wechsel sollte ein Sensor getauscht werden.</p> : null}
                  </>
                ) : (
                  <p>Keine Sensoren</p>
                )}
              </div>
            ) : null}
            {e.fotos.length ? (
              <div className="flex gap-2 quer-scrollen">
                {e.fotos.map((url, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- kurz gültiger Link aus dem privaten Speicher
                  <img key={url} src={url} alt={`Foto ${i + 1} der eingelagerten Räder`} className="h-40 w-auto shrink-0 rounded-md object-cover" loading="lazy" />
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
