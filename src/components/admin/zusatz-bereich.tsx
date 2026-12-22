import Link from "@/components/ort-link";
import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Feld, Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import type { Ort } from "@/lib/aktionen/belege";
import { whatsappVermerken } from "@/lib/aktionen/whatsapp";
import { zusatzAnlegenAktion, zusatzAntwortAktion, zusatzLoeschenAktion, zusatzVorlegenAktion, zusatzZurueckziehenAktion } from "@/lib/aktionen/zusatz";
import type { AuftragTermin } from "@/lib/auftrag";
import { FREIGABE_WEGE } from "@/lib/auftrag-regeln";
import { weich } from "@/lib/fehler";
import { datumZeit, euro } from "@/lib/format";
import { zusatzWhatsapp } from "@/lib/whatsapp-daten";
import { rechnungZumTerminDa, zusatzFotos, zusatzZumTermin } from "@/lib/zusatz/daten";
import { entscheidungText, ZUSATZ_TEXT, ZUSATZ_TON, type Zusatzarbeit, zusatzHindernis } from "@/lib/zusatz/regeln";

/** Kleine Fotos in einer Reihe; ein Tipp öffnet sie groß. */
export function FotoReihe({ fotos }: { fotos: { id: string; url: string }[] }) {
  if (!fotos.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {fotos.map((f) => (
        <DateiKnopf key={f.id} art="datei" href={f.url} className="block size-16 overflow-hidden rounded-sm bg-boden">
          {/* eslint-disable-next-line @next/next/no-img-element -- signierter Link aus dem privaten Speicher */}
          <img src={f.url} alt="Foto zur Arbeit" className="size-full object-cover" loading="lazy" />
        </DateiKnopf>
      ))}
    </div>
  );
}

/**
 * Zusatzarbeiten am Werkstattauftrag: Was beim Arbeiten aufgefallen ist, mit Preis, und was der Kunde dazu gesagt hat.
 * Verwaltung und Handy-App. Bleibt ganz weg, solange die Migration fehlt oder es (ohne erteilten Auftrag) nichts gibt.
 */
export async function ZusatzBereich({ t, ort }: { t: AuftragTermin; ort: Ort }) {
  const liste = await weich(zusatzZumTermin(t.id), null, "Zusatzarbeiten am Termin");
  if (!liste) return null;
  const hindernis = zusatzHindernis(t, await rechnungZumTerminDa(t.id));
  if (!liste.length && !t.auftrag_erteilt_am) return null;
  const [fotos, wa] = await Promise.all([
    liste.length ? weich(zusatzFotos(t.id, true), [], "Fotos zu Zusatzarbeiten") : [],
    zusatzWhatsapp(t, liste.filter((z) => z.status === "offen")),
  ]);
  const offen = liste.filter((z) => z.status === "offen");
  const entwuerfe = liste.filter((z) => z.status === "entwurf");
  const summe = [...offen, ...entwuerfe].reduce((s, z) => s + Number(z.summe_brutto_cent), 0);
  return (
    <div className="grid gap-4">
      {liste.length ? (
        <ul className="divide-y divide-linie">
          {liste.map((z) => (
            <Ausblenden key={z.id} als="li" className="py-3 first:pt-0">
              <Zeile z={z} t={t} ort={ort} fotos={fotos.filter((f) => f.zusatz_id === z.id)} frei={!hindernis} />
            </Ausblenden>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-grau">Fällt beim Arbeiten noch etwas auf: hier mit Foto und Preis eintragen und dem Kunden schicken. Was er genehmigt, steht von selbst im Auftrag.</p>
      )}
      {hindernis ? (
        <p className="text-sm text-grau">{hindernis}</p>
      ) : (
        <>
          {entwuerfe.length || offen.length ? (
            <div className="grid gap-3 border-t border-linie pt-4">
              <Formular aktion={zusatzVorlegenAktion.bind(null, t.id)} className="grid max-w-md gap-3">
                <p className="font-semibold">
                  {entwuerfe.length ? "Dem Kunden zur Freigabe schicken" : "Noch einmal schicken"} <span className="zahlen font-normal text-grau">({euro(summe)})</span>
                </p>
                <Feld label="E-Mail" name="an" typ="email" wert={offen[0]?.gesendet_an || t.kundeVoll?.email || t.kunde?.email || ""} />
                <div className="knopfreihe">
                  <Senden name="weg" value="mail" vorab="Wird gesendet">Per E-Mail senden</Senden>
                  {entwuerfe.length ? <Senden art="rahmen" name="weg" value="link" vorab="Freigeschaltet">Nur Link freischalten</Senden> : null}
                </div>
                {entwuerfe.length ? <p className="text-sm text-grau">Für WhatsApp zuerst den Link freischalten, dann erscheint hier der Knopf.</p> : null}
              </Formular>
              {offen.length ? (
                <div className="knopfreihe knopfreihe-frei">
                  {wa ? <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "termin", t.id, wa.vorlage)}>Per WhatsApp schicken</WhatsappKnopf> : null}
                  <DateiKnopf art="link" href={`/t/${t.token}#zusatz`} className="knopf knopf-rahmen">{ort === "app" ? "Kundenlink teilen" : "Kundenansicht öffnen"}</DateiKnopf>
                </div>
              ) : null}
            </div>
          ) : null}
          <Formular aktion={zusatzAnlegenAktion.bind(null, t.id, null, ort)}>
            <Senden art="rahmen" klein vorab="Wird angelegt">Zusatzarbeit eintragen</Senden>
          </Formular>
        </>
      )}
    </div>
  );
}

function Zeile({ z, t, ort, fotos, frei }: { z: Zusatzarbeit; t: AuftragTermin; ort: Ort; fotos: { id: string; url: string }[]; frei: boolean }) {
  const entwurf = z.status === "entwurf";
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0">
          <span className="font-semibold">{z.titel}</span> <Marke ton={ZUSATZ_TON[z.status]}>{ZUSATZ_TEXT[z.status]}</Marke>
        </p>
        <span className={`zahlen shrink-0 ${z.status === "zurueckgezogen" ? "text-grau line-through" : ""}`}>{z.positionen.length ? euro(Number(z.summe_brutto_cent)) : "ohne Preis"}</span>
      </div>
      {z.beschreibung ? <p className="mt-0.5 whitespace-pre-line text-sm text-grau">{z.beschreibung}</p> : null}
      {z.entschieden_am ? <p className="mt-0.5 text-sm text-grau">{entscheidungText(z)}</p> : null}
      {z.status === "offen" && z.gesendet_am ? <p className="mt-0.5 text-sm text-grau">Beim Kunden seit {datumZeit(z.gesendet_am)}{z.gesendet_an ? `, ${z.gesendet_an}` : ""}</p> : null}
      <FotoReihe fotos={fotos} />
      {entwurf ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/${ort}/termine/${t.id}/zusatz/${z.id}`} className="knopf knopf-rahmen knopf-klein">Bearbeiten</Link>
          <Formular aktion={zusatzLoeschenAktion.bind(null, z.id)} ausblenden bestaetigen={`Entwurf „${z.titel}“ löschen?`}>
            <Senden art="rahmen" klein vorab="Gelöscht">Löschen</Senden>
          </Formular>
        </div>
      ) : null}
      {z.status === "offen" ? (
        <Formular aktion={zusatzZurueckziehenAktion.bind(null, z.id, ort)} className="mt-3 flex flex-wrap gap-2" bestaetigen="Zurückziehen? Der Kunde kann dann nicht mehr darüber entscheiden.">
          <Senden art="rahmen" klein name="weiter" value="aendern">Zurückziehen und ändern</Senden>
          <Senden art="rahmen" klein name="weiter" value="" vorab="Zurückgezogen">Zurückziehen</Senden>
        </Formular>
      ) : null}
      {frei && (z.status === "offen" || (entwurf && z.positionen.length)) ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-grau">Antwort des Kunden eintragen (Telefon, vor Ort …)</summary>
          <Formular aktion={zusatzAntwortAktion.bind(null, t.id, z.id)} className="mt-3 grid max-w-md gap-3">
            <Auswahl label="Wie hat der Kunde geantwortet?" name="wie" leer="bitte wählen" optionen={FREIGABE_WEGE.map((w): [string, string] => [w, w])} />
            <Feld label="Wer hat geantwortet?" name="name" wert={t.kunde?.name} />
            <div className="knopfreihe">
              <Senden klein name="antwort" value="ja" vorab="Genehmigt">Genehmigt</Senden>
              <Senden klein art="rahmen" name="antwort" value="nein" vorab="Zurückgestellt">Abgelehnt</Senden>
            </div>
          </Formular>
        </details>
      ) : null}
    </>
  );
}
