import type { Metadata } from "next";
import { Angaben, Hinweis } from "@/components/admin/ui";
import { Gruppe } from "@/components/mobil/teile";
import { KontoLeer } from "@/components/site/konto-ui";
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
  if (!liste.length) return <KontoLeer>Bei uns sind keine Räder von Ihnen eingelagert.</KontoLeer>;
  return (
    <ul className={`grid items-start gap-6 ${liste.length > 1 ? "md:grid-cols-2" : ""}`}>
      {liste.map((e) => {
        const rdks = rdksAus(e.rdks);
        const warnungen = rdksWarnungen(rdks);
        const profil = [e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr].map((p) => (p === null ? null : Number(p)));
        const duenn = profil.some((p) => p !== null && p < 3);
        const zustand = RAEDER.filter(([r]) => rdks[r].zustand).map(([r, n]) => `${n}: ${ZUSTAND_TEXT[rdks[r].zustand as "ok"]}`);
        return (
          <li key={e.id} className="min-w-0">
            <Gruppe titel={`${SAISON[e.saison] ?? "Räder"}${e.fahrzeug ? ` · ${e.fahrzeug.kennzeichen}` : ""}`}>
              <div className="grid gap-2">
                {duenn ? <Hinweis>Unter 3 mm empfehlen wir neue Reifen (bei Winterreifen unter 4 mm).</Hinweis> : null}
                {warnungen.length ? <Hinweis>Beim nächsten Wechsel sollte ein Sensor getauscht werden.</Hinweis> : null}
                <Angaben
                  zeilen={[
                    e.ausgelagert_am ? ["Ausgelagert am", datum(e.ausgelagert_am)] : ["Eingelagert seit", datum(e.eingelagert_am)],
                    ["Umfang", `${e.anzahl} ${e.mit_felgen ? "Räder mit Felge" : "Reifen"}`],
                    ["Reifen", [e.reifen_marke, e.reifengroesse].filter(Boolean).join(" · ")],
                    ["DOT", e.dot],
                    e.rdks_vorhanden === null || e.rdks_vorhanden === undefined ? null : ["Reifendrucksensoren", e.rdks_vorhanden ? ["vorhanden", e.rdks_typ, ...zustand].filter(Boolean).join(" · ") : "keine"],
                  ]}
                />
                {/* Wie am Auto: vorn links und rechts, darunter hinten */}
                <dl className="grid grid-cols-2 gap-2" aria-label="Profiltiefe">
                  {RAEDER.map(([r, name], i) => (
                    <div key={r} className="karte bg-weiss px-4 py-3">
                      <dt className="truncate text-sm text-grau">{name}</dt>
                      <dd className={`zahlen text-lg font-semibold ${profil[i] !== null && profil[i] < 3 ? "text-fehler" : ""}`}>{mm(profil[i])}</dd>
                    </div>
                  ))}
                </dl>
                {e.fotos.length ? (
                  <div className="grid grid-cols-3 gap-2">
                    {e.fotos.map((url, i) => (
                      // eslint-disable-next-line @next/next/no-img-element -- kurz gültiger Link aus dem privaten Speicher
                      <img key={url} src={url} alt={`Foto ${i + 1} der eingelagerten Räder`} className="aspect-square w-full rounded object-cover" loading="lazy" />
                    ))}
                  </div>
                ) : null}
              </div>
            </Gruppe>
          </li>
        );
      })}
    </ul>
  );
}
