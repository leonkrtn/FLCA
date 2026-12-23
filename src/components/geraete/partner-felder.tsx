import { Feld, Textfeld } from "@/components/admin/ui";
import type { Partner } from "@/lib/geraete/daten";
import { PARTNER_ROLLEN } from "@/lib/geraete/regeln";

/** Felder eines Partners (Anlegen und Bearbeiten). */
export function PartnerFelder({ p }: { p?: Partner }) {
  return (
    <>
      <Feld label="Firma" name="name" wert={p?.name} required className="sm:col-span-2" />
      <fieldset className="sm:col-span-2">
        <legend className="label">Rolle</legend>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {Object.entries(PARTNER_ROLLEN).map(([k, t]) => (
            <label key={k} className="wahl-feld">
              <input type="checkbox" name="rollen" value={k} defaultChecked={p?.rollen.includes(k)} className="size-5 shrink-0" />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <Feld label="Telefon" name="telefon" wert={p?.telefon} typ="tel" />
      <Feld label="Hotline (Service, Störung)" name="hotline" wert={p?.hotline} typ="tel" />
      <Feld label="E-Mail" name="email" wert={p?.email} typ="email" />
      <Feld label="Website" name="website" wert={p?.website} />
      <Feld label="Straße" name="strasse" wert={p?.strasse} className="sm:col-span-2" />
      <Feld label="PLZ" name="plz" wert={p?.plz} inputMode="numeric" />
      <Feld label="Ort" name="ort" wert={p?.ort} />
      <Feld label="Unsere Kundennummer dort" name="kundennummer" wert={p?.kundennummer} />
      <Feld label="Mail-Domain" name="mail_domain" wert={p?.mail_domain} placeholder="z. B. hella-gutmann.com" hilfe="Mails von dieser Domain zeigt das Postfach beim Partner." />
      <Feld label="USt-IdNr." name="ust_id" wert={p?.ust_id} />
      <Feld label="IBAN" name="iban" wert={p?.iban} />
      <Feld label="Kreditorenkonto (DATEV)" name="kreditor_nr" wert={p?.kreditor_nr} inputMode="numeric" hilfe="Leer = Sammelkonto aus Geräte → Einrichtung" />
      <Textfeld label="Notiz" name="notiz" wert={p?.notiz} zeilen={3} className="sm:col-span-2" />
    </>
  );
}
