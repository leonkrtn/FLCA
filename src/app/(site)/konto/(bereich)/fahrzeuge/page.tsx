import type { Metadata } from "next";
import { FahrzeugAnlegen, ScheinNachreichen } from "@/components/site/konto-aktionen";
import { Leer } from "@/components/site/konto-ui";
import { huText } from "@/lib/fahrzeug-daten";
import { datum } from "@/lib/format";
import { kontoFahrzeuge } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Fahrzeuge" };

/** Fahrzeugdaten nur zum Ansehen: FIN, Schlüsselnummern und Motor trägt das Büro vom Fahrzeugschein ab. */
export default async function KontoFahrzeuge() {
  const k = await kontoPflicht();
  const fahrzeuge = await kontoFahrzeuge(k.kunde.id);
  return (
    <div className="grid gap-6">
      {fahrzeuge.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {fahrzeuge.map((f) => {
            const zeilen: [string, string][] = (
              [
                ["FIN", f.fin],
                ["HSN / TSN", f.hsn || f.tsn ? `${f.hsn || "–"} / ${f.tsn || "–"}` : ""],
                ["Motorkennbuchstaben", f.motorcode],
                ["Erstzulassung", f.erstzulassung ? datum(f.erstzulassung) : ""],
                ["Nächste HU", huText(f.hu_faellig ?? "")],
                ["Reifengröße", f.reifengroesse],
                ["Kilometerstand", f.km_stand ? `${f.km_stand.toLocaleString("de-DE")} km` : ""],
              ] as [string, string][]
            ).filter(([, w]) => w);
            return (
              <li key={f.id} className="grid content-start gap-4 rounded-lg bg-flaeche p-5">
                <div>
                  <h2 className="schmal text-4xl">{f.kennzeichen}</h2>
                  {f.marke_modell ? <p className="text-grau">{f.marke_modell}</p> : null}
                </div>
                {zeilen.length ? (
                  <dl className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                    {zeilen.map(([n, w]) => (
                      <div key={n} className="contents">
                        <dt className="text-grau">{n}</dt>
                        <dd className="break-words">{w}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {f.fehlt.length ? (
                  f.schein_pfad ? (
                    <p className="text-sm text-grau">Danke für den Fahrzeugschein. Wir übernehmen die Angaben in den nächsten Tagen.</p>
                  ) : (
                    <div className="grid gap-3 rounded-md bg-boden p-4">
                      <p className="text-sm">
                        Es fehlen noch: {f.fehlt.join(", ")}. Mit einem Foto des Fahrzeugscheins (Teil I) bestellen wir die richtigen Teile und Sie buchen künftig ohne
                        Upload.
                      </p>
                      <ScheinNachreichen fahrzeugId={f.id} />
                    </div>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <Leer>Noch kein Fahrzeug hinterlegt.</Leer>
      )}
      <FahrzeugAnlegen />
      <p className="text-sm text-grau">Stimmt etwas nicht? Rufen Sie uns an, wir korrigieren es.</p>
    </div>
  );
}
