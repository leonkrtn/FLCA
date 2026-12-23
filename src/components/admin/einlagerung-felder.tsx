import { RAEDER, rdksAus } from "@/lib/einlagerung/rdks";
import { Auswahl, Feld, Schalter, Textfeld } from "./ui";

export type EinlagerungZeile = Record<string, unknown>;

export function EinlagerungFelder({ e }: { e?: EinlagerungZeile }) {
  const w = (n: string) => (e?.[n] ?? null) as string | number | null;
  const rdks = rdksAus(e?.rdks);
  const vorhanden = e?.rdks_vorhanden === true ? "ja" : e?.rdks_vorhanden === false ? "nein" : "";
  return (
    <>
      <Feld label="Lagerplatz" name="lagerplatz" wert={w("lagerplatz")} placeholder="z. B. R2-04" />
      <Auswahl label="Eingelagert sind" name="saison" wert={(w("saison") as string) ?? "sommer"} optionen={[["sommer", "Sommerräder"], ["winter", "Winterräder"], ["ganzjahr", "Ganzjahresräder"]]} />
      {/* Kurze Angaben stehen auch am Handy zu zweit, sonst wird das Formular doppelt so lang */}
      <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:gap-4">
        <Feld label="Reifenmarke" name="reifen_marke" wert={w("reifen_marke")} />
        <Feld label="Reifengröße" name="reifengroesse" wert={w("reifengroesse")} placeholder="205/55 R16" />
        <Feld label="DOT" name="dot" wert={w("dot")} placeholder="z. B. 2322" />
        <Feld label="Anzahl" name="anzahl" wert={w("anzahl") ?? 4} inputMode="numeric" />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="label">Profiltiefe in mm</legend>
        <div className="grid grid-cols-4 gap-2">
          {(["vl", "vr", "hl", "hr"] as const).map((p) => (
            <Feld key={p} label={p.toUpperCase()} name={`profil_${p}`} wert={w(`profil_${p}`)} inputMode="decimal" />
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-3 sm:col-span-2">
        <legend className="label">Reifendrucksensoren (RDKS)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Auswahl label="Sensoren vorhanden" name="rdks_vorhanden" wert={vorhanden} leer="bitte wählen" optionen={[["ja", "ja"], ["nein", "nein"]]} />
          <Feld label="Typ / Hersteller" name="rdks_typ" wert={(e?.rdks_typ as string) ?? ""} placeholder="z. B. VDO, 433 MHz" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {RAEDER.map(([r, name]) => (
            <div key={r} className="grid grid-cols-[minmax(0,1fr)_9rem] gap-2">
              <Feld label={`Sensor-ID ${name}`} name={`rdks_${r}_id`} wert={rdks[r].id} />
              <Auswahl
                label="Zustand"
                name={`rdks_${r}_zustand`}
                wert={rdks[r].zustand}
                leer="–"
                optionen={[
                  ["ok", "in Ordnung"],
                  ["batterie", "Batterie schwach"],
                  ["defekt", "defekt"],
                ]}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <Feld label="Preis pro Saison (€)" name="preis" wert={w("preis_cent") !== null && w("preis_cent") !== undefined ? String(Number(w("preis_cent")) / 100).replace(".", ",") : ""} inputMode="decimal" />
      <Feld label="Eingelagert am" name="eingelagert_am" typ="date" wert={w("eingelagert_am")} />
      <div className="sm:col-span-2">
        <Schalter label="mit Felgen" name="mit_felgen" an={(e?.mit_felgen as boolean) ?? true} />
      </div>
      <Textfeld label="Notiz" name="notiz" wert={w("notiz") as string} zeilen={2} className="sm:col-span-2" />
    </>
  );
}
