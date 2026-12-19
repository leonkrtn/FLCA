import type { Metadata } from "next";
import { FahrzeugAnlegen, ScheinNachreichen } from "@/components/site/konto-aktionen";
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
                ["Fahrzeug", f.marke_modell],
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
                <h2 className="schmal text-3xl">{f.kennzeichen}</h2>
                {zeilen.length ? (
                  <dl className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-y-1.5 text-sm">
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
                    <div className="grid gap-3 border-t border-linie pt-4">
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
        <p className="text-grau">Noch kein Fahrzeug hinterlegt.</p>
      )}
      <FahrzeugAnlegen />
      <p className="text-sm text-grau">Stimmt etwas nicht? Rufen Sie uns an, wir korrigieren es.</p>
    </div>
  );
}
