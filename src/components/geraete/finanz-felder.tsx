"use client";

import { AuswahlFeld } from "@/components/auswahl-feld";
import { useState } from "react";
import { AFA_NAMEN, type AfaMethode, afaArt, GRENZE_GWG, GRENZE_SAMMELPOSTEN, GRENZE_SOFORT, methodeUngueltig } from "@/lib/geraete/afa";
import { ANSCHAFFUNGSARTEN } from "@/lib/geraete/regeln";
import { zahlAusText } from "@/lib/format";

type Art = keyof typeof ANSCHAFFUNGSARTEN;

export type FinanzWerte = {
  anschaffungsart: Art;
  lieferant_id: string | null;
  anschaffung_am: string | null;
  inbetriebnahme_am: string | null;
  ek_netto: string;
  nebenkosten_netto: string;
  afa_methode: AfaMethode;
  nutzungsdauer_jahre: string;
  nutzungsdauer_monate_rest: string;
  finanz_partner_id: string | null;
  vertragsnummer: string;
  rate: string;
  rate_intervall: string;
  anzahlung: string;
  restwert: string;
  zinssatz: string;
  laufzeit_beginn: string | null;
  laufzeit_ende: string | null;
  kuendigungsfrist_wert: string;
  kuendigungsfrist_einheit: string;
};

const L = ({ label, children, className = "", hilfe }: { label: string; children: React.ReactNode; className?: string; hilfe?: string }) => (
  <label className={`block min-w-0 ${className}`}>
    <span className="label">{label}</span>
    {children}
    {hilfe ? <span className="mt-1 block text-sm text-grau">{hilfe}</span> : null}
  </label>
);

/**
 * Anschaffung mit den Feldern, die zur Art passen: Kauf (Preis, Abschreibung), Finanzierung (zusätzlich Raten,
 * Zins), Leasing und Miete (Rate, Laufzeit, Kündigungsfrist, keine Abschreibung). Zeigt gleich, welche
 * Abschreibung aus dem Betrag folgt.
 */
export function FinanzFelder({ w, partner, ndVorschlag }: { w: FinanzWerte; partner: { id: string; name: string }[]; ndVorschlag: number }) {
  const [art, setArt] = useState<Art>(w.anschaffungsart);
  const [ek, setEk] = useState(w.ek_netto);
  const [neben, setNeben] = useState(w.nebenkosten_netto);
  const [methode, setMethode] = useState<AfaMethode>(w.afa_methode);
  const gemietet = art === "leasing" || art === "miete";
  const ak = Math.round(((zahlAusText(ek) ?? 0) + (zahlAusText(neben) ?? 0)) * 100);
  const anlage = { akCent: ak, anschaffungAm: "2000-01-01", anschaffungsart: art, methode };
  const gilt = afaArt(anlage);
  const ungueltig = methodeUngueltig(anlage);
  const partnerWahl = (name: string, wert: string | null) => (
    <AuswahlFeld name={name} defaultValue={wert ?? ""} className="feld">
      <option value="">–</option>
      {partner.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </AuswahlFeld>
  );
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <L label="Art">
          <select name="anschaffungsart" value={art} onChange={(e) => setArt(e.target.value as Art)} className="feld">
            {Object.entries(ANSCHAFFUNGSARTEN).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </L>
        <L label={gemietet ? "Händler (falls nicht Leasinggeber)" : "Lieferant"}>{partnerWahl("lieferant_id", w.lieferant_id)}</L>
        <L label={gemietet ? "Übernommen am" : "Angeschafft am"} hilfe={gemietet ? undefined : "Lieferung; ab diesem Monat wird abgeschrieben"}>
          <input type="date" name="anschaffung_am" defaultValue={w.anschaffung_am ?? ""} className="feld" />
        </L>
        <L label="In Betrieb seit">
          <input type="date" name="inbetriebnahme_am" defaultValue={w.inbetriebnahme_am ?? ""} className="feld" />
        </L>
      </div>

      {!gemietet ? (
        <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="mb-3 font-semibold">Kaufpreis und Abschreibung</legend>
          <L label="Kaufpreis netto (€)">
            <input name="ek_netto" value={ek} onChange={(e) => setEk(e.target.value)} inputMode="decimal" className="feld zahlen" />
          </L>
          <L label="Nebenkosten netto (€)" hilfe="Lieferung, Aufbau, Einweisung">
            <input name="nebenkosten_netto" value={neben} onChange={(e) => setNeben(e.target.value)} inputMode="decimal" className="feld zahlen" />
          </L>
          <L label="Abschreibung" className="sm:col-span-2">
            <select name="afa_methode" value={methode === "keine" ? "auto" : methode} onChange={(e) => setMethode(e.target.value as AfaMethode)} className="feld">
              {(["auto", "linear", "gwg", "sammelposten", "sofort"] as const).map((m) => (
                <option key={m} value={m}>
                  {AFA_NAMEN[m]}
                </option>
              ))}
            </select>
          </L>
          <div className="text-sm sm:col-span-2 lg:col-span-4">
            {ak > 0 ? (
              <p className={ungueltig ? "font-semibold text-rot" : "text-grau"}>
                {ungueltig ? `Bei ${(ak / 100).toLocaleString("de-DE")} € geht „${AFA_NAMEN[methode]}“ nicht. ` : ""}
                Es gilt: {AFA_NAMEN[gilt]}.{" "}
                {gilt === "gwg" && ak > GRENZE_SOFORT ? "Ab 250 € bis 1.000 € ginge auch der Sammelposten (dann für alle Güter dieses Jahres)." : ""}
                {gilt === "linear" && ak <= GRENZE_SAMMELPOSTEN && ak > GRENZE_GWG ? "Bis 1.000 € ginge auch der Sammelposten." : ""}
              </p>
            ) : (
              <p className="text-grau">Ohne Kaufpreis steht das Gerät nicht im Anlagenverzeichnis.</p>
            )}
          </div>
          {gilt === "linear" ? (
            <>
              <L label="Nutzungsdauer (Jahre)" hilfe={`Leer = aus der Kategorie (${ndVorschlag})`}>
                <input name="nutzungsdauer_jahre" defaultValue={w.nutzungsdauer_jahre} inputMode="numeric" className="feld zahlen" placeholder={String(ndVorschlag)} />
              </L>
              <L label="und Monate">
                <input name="nutzungsdauer_monate_rest" defaultValue={w.nutzungsdauer_monate_rest} inputMode="numeric" className="feld zahlen" placeholder="0" />
              </L>
            </>
          ) : null}
        </fieldset>
      ) : (
        <input type="hidden" name="afa_methode" value="keine" />
      )}

      {art !== "kauf" ? (
        <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="mb-3 font-semibold">{art === "finanzierung" ? "Finanzierung" : art === "leasing" ? "Leasingvertrag" : "Mietvertrag"}</legend>
          <L label={art === "finanzierung" ? "Kreditgeber" : art === "leasing" ? "Leasinggeber" : "Vermieter"}>{partnerWahl("finanz_partner_id", w.finanz_partner_id)}</L>
          <L label="Vertragsnummer">
            <input name="vertragsnummer" defaultValue={w.vertragsnummer} className="feld" />
          </L>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2 sm:col-span-2">
            <L label="Rate netto (€)">
              <input name="rate" defaultValue={w.rate} inputMode="decimal" className="feld zahlen" />
            </L>
            <L label="je">
              <AuswahlFeld name="rate_intervall" defaultValue={w.rate_intervall} className="feld">
                <option value="monat">Monat</option>
                <option value="quartal">Quartal</option>
                <option value="jahr">Jahr</option>
              </AuswahlFeld>
            </L>
          </div>
          <L label="Beginn">
            <input type="date" name="laufzeit_beginn" defaultValue={w.laufzeit_beginn ?? ""} className="feld" />
          </L>
          <L label="Ende">
            <input type="date" name="laufzeit_ende" defaultValue={w.laufzeit_ende ?? ""} className="feld" />
          </L>
          <L label={art === "leasing" ? "Sonderzahlung (€)" : "Anzahlung (€)"}>
            <input name="anzahlung" defaultValue={w.anzahlung} inputMode="decimal" className="feld zahlen" />
          </L>
          {art === "finanzierung" ? (
            <L label="Zinssatz (% p. a.)">
              <input name="zinssatz" defaultValue={w.zinssatz} inputMode="decimal" className="feld zahlen" />
            </L>
          ) : (
            <L label={art === "leasing" ? "Restwert (€)" : "Kaution (€)"}>
              <input name="restwert" defaultValue={w.restwert} inputMode="decimal" className="feld zahlen" />
            </L>
          )}
          {art === "finanzierung" ? (
            <L label="Schlussrate (€)">
              <input name="restwert" defaultValue={w.restwert} inputMode="decimal" className="feld zahlen" />
            </L>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2 sm:col-span-2">
              <L label="Kündigungsfrist" hilfe="Erinnerung kommt rechtzeitig vor der Frist">
                <input name="kuendigungsfrist_wert" defaultValue={w.kuendigungsfrist_wert} inputMode="numeric" className="feld zahlen" />
              </L>
              <L label="Einheit">
                <AuswahlFeld name="kuendigungsfrist_einheit" defaultValue={w.kuendigungsfrist_einheit} className="feld">
                  <option value="tag">Tage</option>
                  <option value="woche">Wochen</option>
                  <option value="monat">Monate</option>
                </AuswahlFeld>
              </L>
            </div>
          )}
          {gemietet ? <p className="text-sm text-grau sm:col-span-2 lg:col-span-4">Gemietet oder geleast: keine Abschreibung, die Raten sind Betriebsausgaben (Eingangsrechnungen mit Kostenart „Leasing“ oder „Miete“).</p> : null}
        </fieldset>
      ) : null}
    </div>
  );
}
