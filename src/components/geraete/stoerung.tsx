import { AuswahlFeld } from "@/components/auswahl-feld";
import { Formular, Senden } from "@/components/admin/formular";
import { Marke } from "@/components/admin/ui";
import { FotosHochladen } from "@/components/geraete/hochladen";
import { stoerungAendern, stoerungBeheben, stoerungMelden } from "@/lib/aktionen/geraete";
import { datum, datumZeit } from "@/lib/format";
import type { Stoerung } from "@/lib/geraete/daten";

/**
 * Schaden oder Defekt melden. Die Wahl ist Pflicht und erklärt, was sie bewirkt: Ein Defekt nimmt das Gerät aus
 * dem Betrieb (und aus der Planung), ein Schaden nicht. `buero`: auch „voraussichtlich repariert bis“.
 */
export function StoerungMelden({ geraetId, buero = false, du = false, breit = false }: { geraetId: string; buero?: boolean; du?: boolean; breit?: boolean }) {
  return (
    <Formular aktion={stoerungMelden.bind(null, geraetId)} zuruecksetzen className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="label">Was ist los?</legend>
        <label className="flex cursor-pointer items-start gap-3 rounded border border-feldrand bg-flaeche p-3 has-[:checked]:border-tinte has-[:checked]:ring-1 has-[:checked]:ring-tinte">
          <input type="radio" name="art" value="schaden" required className="mt-1 size-5 shrink-0" />
          <span>
            <span className="block font-semibold">Schaden, läuft noch</span>
            <span className="block text-sm text-grau">{du ? "Du kannst" : "Man kann"} weiter damit arbeiten. Wird nur festgehalten und behoben.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded border border-feldrand bg-flaeche p-3 has-[:checked]:border-tinte has-[:checked]:ring-1 has-[:checked]:ring-tinte">
          <input type="radio" name="art" value="defekt" required className="mt-1 size-5 shrink-0" />
          <span>
            <span className="block font-semibold">Defekt, außer Betrieb</span>
            <span className="block text-sm text-grau">Nicht mehr benutzen. Ist es eine Bühne oder ein Gerät für bestimmte Arbeiten, plant die Terminvergabe ohne es.</span>
          </span>
        </label>
      </fieldset>
      <label className="block">
        <span className="label">Beschreibung</span>
        <textarea name="beschreibung" rows={3} required className="feld" placeholder="z. B. Hydraulik verliert Öl, Tragarm links lässt sich nicht arretieren" />
      </label>
      <FotosHochladen />
      {buero ? (
        <label className="block">
          <span className="label">Voraussichtlich repariert bis (freiwillig)</span>
          <input type="date" name="voraussichtlich_bis" className="feld" />
          <span className="mt-1 block text-sm text-grau">Bis dahin rechnet die Planung ohne das Gerät, danach wieder mit ihm.</span>
        </label>
      ) : null}
      {/* In den Handy-Apps so breit wie die übrigen Knöpfe der Akte */}
      <div>
        <Senden className={breit ? "w-full" : ""} vorab="Gemeldet">
          Melden
        </Senden>
      </div>
    </Formular>
  );
}

/** Eine Störung mit Fotos; offen mit „Behoben“ und (Büro) Ändern. */
export function StoerungKarte({
  s,
  fotos,
  namen,
  partner,
  buero,
}: {
  s: Stoerung;
  fotos: Map<string, string>;
  namen: Map<string, string>;
  partner?: { id: string; name: string }[];
  buero: boolean;
}) {
  const offen = !s.behoben_am;
  return (
    <div className={`border-l-4 pl-4 ${offen ? (s.art === "defekt" ? "border-rot" : "border-kreide") : "border-linie"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Marke ton={!offen ? "hell" : s.art === "defekt" ? "rot" : "warnung"}>{s.art === "defekt" ? "Defekt" : "Schaden"}</Marke>
          {!offen ? <Marke ton="ok">behoben {datum(s.behoben_am)}</Marke> : null}
        </span>
        <span className="text-sm text-grau">
          {datumZeit(s.gemeldet_am)}
          {s.gemeldet_von && namen.get(s.gemeldet_von) ? ` · ${namen.get(s.gemeldet_von)}` : ""}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line">{s.beschreibung}</p>
      {s.voraussichtlich_bis && offen ? <p className="mt-1 text-sm text-grau">Voraussichtlich repariert bis {datum(s.voraussichtlich_bis)}</p> : null}
      {s.foto_pfade.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {s.foto_pfade.map((p) =>
            fotos.get(p) ? (
              <a key={p} href={fotos.get(p)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fotos.get(p)} alt="Foto zur Meldung" className="size-24 rounded bg-boden object-cover" />
              </a>
            ) : null,
          )}
        </div>
      ) : null}
      {s.behebung ? <p className="mt-2 text-sm"><span className="font-semibold">Behoben:</span> {s.behebung}</p> : null}
      {offen ? (
        <div className="mt-4 grid gap-3 border-t border-linie pt-4">
          <Formular aktion={stoerungBeheben.bind(null, s.id)} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className="label">Was wurde gemacht? (freiwillig)</span>
              <input name="behebung" className="feld" placeholder="z. B. Dichtung getauscht durch Service" />
            </label>
            {partner ? <input type="hidden" name="partner_id" value={s.partner_id ?? ""} /> : null}
            <Senden art="rahmen" vorab="Behoben">
              Als behoben eintragen
            </Senden>
          </Formular>
          {buero && partner ? (
            <details>
              <summary className="cursor-pointer text-sm text-grau">Meldung ändern (Art, Service, Reparatur bis)</summary>
              <Formular aktion={stoerungAendern.bind(null, s.id)} className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="label">Art</span>
                  <AuswahlFeld name="art" defaultValue={s.art} className="feld">
                    <option value="schaden">Schaden, läuft noch</option>
                    <option value="defekt">Defekt, außer Betrieb</option>
                  </AuswahlFeld>
                </label>
                <label className="block">
                  <span className="label">Service</span>
                  <AuswahlFeld name="partner_id" defaultValue={s.partner_id ?? ""} className="feld">
                    <option value="">–</option>
                    {partner.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </AuswahlFeld>
                </label>
                <label className="block">
                  <span className="label">Repariert bis</span>
                  <input type="date" name="voraussichtlich_bis" defaultValue={s.voraussichtlich_bis ?? ""} className="feld" />
                </label>
                <label className="block sm:col-span-3">
                  <span className="label">Beschreibung</span>
                  <textarea name="beschreibung" rows={2} defaultValue={s.beschreibung} className="feld" />
                </label>
                <div className="sm:col-span-3">
                  <Senden art="rahmen" klein vorab="Gespeichert">
                    Speichern
                  </Senden>
                </div>
              </Formular>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
