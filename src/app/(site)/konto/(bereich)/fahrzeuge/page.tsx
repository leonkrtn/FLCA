import type { Metadata } from "next";
import { Angaben } from "@/components/admin/ui";
import { Gruppe, Zeile } from "@/components/mobil/teile";
import { FahrzeugAngaben, FahrzeugAnlegen, ScheinNachreichen } from "@/components/site/konto-aktionen";
import { KontoKarte, KontoLeer } from "@/components/site/konto-ui";
import { huText, KRAFTSTOFFE } from "@/lib/fahrzeug-daten";
import { datum } from "@/lib/format";
import { kontoFahrzeuge, kontoTermine } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";
import { markeModellTrennen } from "@/lib/rechnung/aehnlich";

export const metadata: Metadata = { title: "Autos" };

/**
 * Fahrzeuge des Kontos. Kennzeichen, Marke, Modell, HU, Reifen und Kilometer ändert der Kunde selbst („Bearbeiten“);
 * FIN, Schlüsselnummern und Motor trägt er nur beim Anlegen ein, danach ändert sie das Büro. Darunter, was an dem Auto schon gemacht wurde.
 */
export default async function KontoFahrzeuge() {
  const k = await kontoPflicht();
  const [fahrzeuge, termine] = await Promise.all([kontoFahrzeuge(k.kunde.id), kontoTermine(k.kunde.id)]);
  return (
    <div className="grid gap-6">
      {fahrzeuge.length ? (
        <ul className={`grid items-start gap-6 ${fahrzeuge.length > 1 ? "md:grid-cols-2" : ""}`}>
          {fahrzeuge.map((f) => {
            const gemacht = termine.filter((t) => t.status === "erledigt" && t.fahrzeug?.kennzeichen === f.kennzeichen).slice(0, 3);
            const werte = {
              kennzeichen: f.kennzeichen ?? "",
              ...(f.marke || f.modell ? { marke: f.marke ?? "", modell: f.modell ?? "" } : markeModellTrennen(f.marke_modell ?? "")),
              erstzulassung: f.erstzulassung ?? "",
              hu_faellig: huText(f.hu_faellig ?? ""),
              reifengroesse: f.reifengroesse ?? "",
              km_stand: f.km_stand ? String(f.km_stand) : "",
            };
            const unter = [f.marke_modell, f.km_stand ? `${f.km_stand.toLocaleString("de-DE")} km` : ""].filter(Boolean).join(" · ");
            return (
              <li key={f.id} className={`grid min-w-0 items-start gap-2 ${fahrzeuge.length > 1 ? "" : "md:grid-cols-2 md:gap-6"}`}>
                <div className="grid min-w-0 gap-2">
                <KontoKarte>
                  <FahrzeugAngaben fahrzeugId={f.id} werte={werte}>
                    <h2 className="zahlen schmal text-2xl">{f.kennzeichen}</h2>
                    <p className="min-h-6 truncate">{unter}</p>
                  </FahrzeugAngaben>
                </KontoKarte>
                {f.fehlt.length ? (
                  <KontoKarte>
                    {f.schein_pfad ? (
                      <p>Danke für den Fahrzeugschein. Wir übernehmen die Angaben in den nächsten Tagen.</p>
                    ) : (
                      <div className="grid gap-3">
                        <p>
                          Es fehlen noch: {f.fehlt.join(", ")}. Mit einem Foto des Fahrzeugscheins (Teil I) bestellen wir die richtigen Teile und Sie buchen künftig ohne Upload.
                        </p>
                        <ScheinNachreichen fahrzeugId={f.id} />
                      </div>
                    )}
                  </KontoKarte>
                ) : null}
                </div>
                <div className="grid min-w-0 gap-2">
                <Angaben
                  zeilen={[
                    ["Nächste HU", huText(f.hu_faellig ?? "")],
                    // Erstzulassung ist Freitext („03.05.2019“, „05/2019“): nur ein ISO-Datum umformatieren.
                    ["Erstzulassung", /^\d{4}-\d{2}-\d{2}$/.test(f.erstzulassung ?? "") ? datum(f.erstzulassung) : (f.erstzulassung ?? "")],
                    ["Reifengröße", f.reifengroesse],
                    ["FIN", f.fin],
                    ["HSN / TSN", f.hsn || f.tsn ? `${f.hsn || "–"} / ${f.tsn || "–"}` : ""],
                    ["Motor", f.motorcode],
                    ["Leistung", f.leistung_kw ? `${f.leistung_kw} kW` : ""],
                    ["Hubraum", f.hubraum_ccm ? `${f.hubraum_ccm.toLocaleString("de-DE")} cm³` : ""],
                    ["Kraftstoff", f.kraftstoff ? KRAFTSTOFFE.find(([k]) => k === f.kraftstoff)?.[1] : ""],
                  ]}
                />
                {gemacht.length ? (
                  <Gruppe titel="Bei uns gemacht" className="mt-4">
                    <ul className="liste">
                      {gemacht.map((t) => (
                        <Zeile key={t.id} href={`/t/${t.token}`} nutzung="Früherer Termin" titel={t.leistung_name} unter={t.beginn ? datum(t.beginn) : ""} pfeil />
                      ))}
                    </ul>
                  </Gruppe>
                ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <KontoLeer>Noch kein Auto hinterlegt.</KontoLeer>
      )}
      <FahrzeugAnlegen />
    </div>
  );
}
