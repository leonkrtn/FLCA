import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Feld, Textfeld } from "@/components/admin/ui";
import { ErNummerDatum } from "@/components/geraete/er-nummer";
import { ErPositionen, type ErZeile } from "@/components/geraete/er-positionen";
import { DateiHochladen } from "@/components/geraete/hochladen";
import { eingangsrechnungSpeichern } from "@/lib/aktionen/eingangsrechnungen";
import type { Eingangsrechnung, ErPositionZeile } from "@/lib/geraete/daten";
import { berlinDatum, plusTage } from "@/lib/zeit";

/**
 * Eingangsrechnung erfassen oder ändern: Kopf (Partner, Nummer, Daten, Beleg), Positionen, Zahlung. Aus dem
 * Postfach kommt der PDF-Anhang mit (`mail`), aus der Geräteakte das Gerät als erste Position (`geraetId`).
 */
export function ErFormular({
  r,
  positionen = [],
  partner,
  geraete,
  vorgabe = {},
}: {
  r?: Eingangsrechnung;
  positionen?: ErPositionZeile[];
  partner: { id: string; name: string }[];
  geraete: { id: string; name: string; inventarnummer: string }[];
  vorgabe?: { partnerId?: string; geraetId?: string; mail?: { id: string; anhang: number; name: string } };
}) {
  const heute = berlinDatum();
  const start: ErZeile[] = positionen.length
    ? positionen.map((p) => ({ bezeichnung: p.bezeichnung, netto: (Number(p.netto_cent) / 100).toFixed(2).replace(".", ","), mwst_satz: Number(p.mwst_satz), kostenart: p.kostenart, geraet_id: p.geraet_id ?? "", neu_name: "", konto: p.konto }))
    : vorgabe.geraetId
      ? [{ bezeichnung: "", netto: "", mwst_satz: 19, kostenart: "wartung", geraet_id: vorgabe.geraetId, neu_name: "", konto: "" }]
      : [];
  return (
    <Formular aktion={eingangsrechnungSpeichern.bind(null, r?.id ?? null)} className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Auswahl label="Partner (Lieferant)" name="partner_id" wert={r?.partner_id ?? vorgabe.partnerId ?? ""} leer="– bitte wählen –" optionen={partner.map((p) => [p.id, p.name])} />
          <Link href={`/admin/partner?neu=1&zurueck=${encodeURIComponent(r ? `/admin/eingangsrechnungen/${r.id}` : "/admin/eingangsrechnungen/neu")}`} className="mt-1 inline-block text-sm text-grau underline">
            Neuen Partner anlegen
          </Link>
        </div>
        <ErNummerDatum id={r?.id ?? null} nummer={r?.rechnungsnummer ?? ""} datum={r?.rechnungsdatum ?? heute} />
        <Feld label="Fällig am" name="faellig_am" typ="date" wert={r?.faellig_am ?? plusTage(heute, 14)} />
        <Auswahl label="Zahlung" name="zahlungsart" wert={r?.zahlungsart ?? "bank"} optionen={[["bank", "Überweisung"], ["lastschrift", "Lastschrift"], ["karte", "Karte"], ["bar", "Bar"]]} />
        <Feld label="Bezahlt am" name="bezahlt_am" typ="date" wert={r?.bezahlt_am} hilfe="Leer = offen" />
        <div className="sm:col-span-2 lg:col-span-4">
          {vorgabe.mail && !r?.pdf_pfad ? (
            <div>
              <span className="label">Beleg</span>
              <input type="hidden" name="mail_id" value={vorgabe.mail.id} />
              <input type="hidden" name="mail_anhang" value={vorgabe.mail.anhang} />
              <p className="flex min-h-12 flex-wrap items-center gap-3 rounded-[var(--radius)] border border-dashed border-linie bg-flaeche px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-semibold">{vorgabe.mail.name}</span>
                <a href={`/api/mail/anhang/${vorgabe.mail.id}/${vorgabe.mail.anhang}`} target="_blank" rel="noreferrer" className="text-grau underline">
                  ansehen
                </a>
                <span className="text-grau">aus der Mail, wird beim Speichern übernommen</span>
              </p>
            </div>
          ) : (
            <>
              {r?.mail_id ? <input type="hidden" name="mail_id" value={r.mail_id} /> : null}
              <DateiHochladen ordner="eingang" feld="pdf" label="Beleg (PDF oder Foto)" vorhanden={r?.pdf_pfad ? { pfad: r.pdf_pfad, name: "gespeicherter Beleg" } : null} kamera />
            </>
          )}
        </div>
      </div>
      <fieldset>
        <legend className="mb-3 font-semibold">Positionen</legend>
        <ErPositionen start={start} geraete={geraete} />
        <p className="mt-3 text-sm text-grau">Anschaffung an einem Gerät ohne Kaufpreis trägt dort Kaufpreis, Datum und Lieferanten ein. „Neues Gerät anlegen“ legt es mit Inventarnummer an.</p>
      </fieldset>
      <Textfeld label="Notiz" name="notiz" wert={r?.notiz} zeilen={2} />
      <div>
        <Senden art={r ? "dunkel" : "rot"} vorab="Gespeichert">{r ? "Speichern" : "Erfassen"}</Senden>
      </div>
    </Formular>
  );
}
