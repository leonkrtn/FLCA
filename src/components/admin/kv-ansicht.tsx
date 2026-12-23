import Link from "@/components/ort-link";
import { Absenden, Formular, Senden } from "./formular";
import { Klappe } from "@/components/mobil/klappe";
import { Zeile } from "@/components/mobil/teile";
import { PositionenUebersicht } from "./positionen-uebersicht";
import { Abschnitt, Angaben, Auswahl, Feld, Hinweis } from "./ui";
import type { Ort } from "@/lib/aktionen/belege";
import { kvTerminLoesenAktion, terminAmKvVerknuepfen } from "@/lib/aktionen/auftrag";
import { kvAntwortAktion, kvKopierenAktion, kvVersendenAktion, kvZumAuftragAktion } from "@/lib/aktionen/kostenvoranschlaege";
import { datum, datumKurzText, datumZeit, zeit } from "@/lib/format";
import { kvAbgelaufen, type Kostenvoranschlag } from "@/lib/rechnung/kostenvoranschlaege";
import { fahrzeugText } from "@/lib/rechnung/aehnlich";

type TerminKurz = { id: string; nummer: number; beginn: string | null; leistung_name: string; status: string; auftrag_nummer?: string | null };

/**
 * Abgeschlossener Kostenvoranschlag: ansehen, senden, Zusage oder Absage vermerken, mit einem Termin verknüpfen.
 * Sagt der Kunde zu, wird er zum erteilten Werkstattauftrag (am Termin oder ohne Termin), und ab da läuft alles
 * über den Auftrag: Mehrarbeit, Einplanen, Rechnung. Der Kostenvoranschlag bleibt, wie der Kunde ihn bekommen hat.
 */
export function KvAnsicht({ k, ort, termin, termine, whatsapp, verlauf }: { k: Kostenvoranschlag; ort: Ort; termin: TerminKurz | null; termine: TerminKurz[]; whatsapp?: React.ReactNode; verlauf?: React.ReactNode }) {
  const abgelaufen = kvAbgelaufen(k);
  const auftrag = termin?.auftrag_nummer ? termin : null;
  const wartet = termin?.status === "ungeplant";
  // Termin gelöscht, KV war verschickt: nur noch zum Nachschlagen, ohne Kundenlink und ohne Aktionen.
  if (k.archiviert_am) {
    return (
      <>
        <Hinweis ton="neutral" className="mb-6">Im Archiv seit {datum(k.archiviert_am)}: Der Termin dazu wurde gelöscht. Der Kostenvoranschlag bleibt als Geschäftsbrief erhalten, der Kundenlink ist abgeschaltet.</Hinweis>
        <Abschnitt titel="Positionen">
          <PositionenUebersicht positionen={k.positionen} />
        </Abschnitt>
      </>
    );
  }
  return (
    <div className="spalten">
      <div>
        {k.status === "offen" ? (
          <Abschnitt titel="Antwort des Kunden" className="hauptsache">
            <p className="mb-3 text-[0.9375rem] text-grau">
              {abgelaufen ? `Abgelaufen am ${datum(k.gueltig_bis)}. ` : "Der Kunde kann über seinen Link annehmen. "}Hat er angerufen oder in der Werkstatt zugesagt, hier eintragen.{" "}
              {termin ? "Der Auftrag entsteht am verknüpften Termin." : "Ohne Termin wartet der Auftrag, bis eine Zeit feststeht."}
            </p>
            <div className="knopfreihe">
              <Formular aktion={kvZumAuftragAktion.bind(null, k.id, ort)}>
                <Senden art="dunkel" vorab="Wird zum Auftrag">Zugesagt, zum Auftrag</Senden>
              </Formular>
              <Formular aktion={kvAntwortAktion.bind(null, k.id)}>
                <Senden art="rahmen" name="antwort" value="abgelehnt" vorab="Abgelehnt">Kunde hat abgesagt</Senden>
              </Formular>
            </div>
          </Abschnitt>
        ) : auftrag ? (
          <Abschnitt titel="Auftrag" flach>
            <ul className="liste">
              <Zeile href={`/${ort}/termine/${auftrag.id}`} titel={auftrag.auftrag_nummer} unter={wartet ? "wartet auf seinen Termin" : auftrag.beginn ? `${datumKurzText(auftrag.beginn)} ${zeit(auftrag.beginn)}` : auftrag.leistung_name} pfeil nutzung="Auftrag" />
            </ul>
          </Abschnitt>
        ) : k.status === "angenommen" ? (
          // Vor der Umstellung angenommen, oder der Auftrag ließ sich gerade nicht anlegen (steht im Fehlerprotokoll)
          <Abschnitt titel="Auftrag" className="hauptsache">
            <Formular aktion={kvZumAuftragAktion.bind(null, k.id, ort)} className="grid gap-3">
              <p className="hinweis">Angenommen, aber noch ohne Werkstattauftrag.</p>
              <Senden art="dunkel" vorab="Wird zum Auftrag">Zum Auftrag machen</Senden>
            </Formular>
          </Abschnitt>
        ) : null}
        <Abschnitt titel="Positionen">
          <PositionenUebersicht positionen={k.positionen} />
        </Abschnitt>
      </div>

      <div>
        {k.status === "offen" ? (
          <Abschnitt titel="Versenden">
            <Formular aktion={kvVersendenAktion.bind(null, k.id)} className="grid gap-2">
              <Feld label="Per E-Mail an" name="an" typ="email" wert={k.gesendet_an ?? k.empfaenger.email ?? ""} hilfe={k.gesendet_am ? `Gesendet ${datumZeit(k.gesendet_am)} an ${k.gesendet_an}` : "Noch nicht gesendet"} />
              <Senden art={k.gesendet_am ? "rahmen" : "dunkel"} vorab="Wird gesendet">{k.gesendet_am ? "Erneut senden" : "Senden"}</Senden>
            </Formular>
            {whatsapp ? <div className="mt-2 grid">{whatsapp}</div> : null}
          </Abschnitt>
        ) : null}
        {auftrag ? null : (
          <Abschnitt titel="Termin" flach={Boolean(termin)}>
            {termin ? (
              <ul className="liste">
                <Zeile href={`/${ort}/termine/${termin.id}`} titel={termin.leistung_name} unter={termin.beginn ? `${datumKurzText(termin.beginn)} ${zeit(termin.beginn)}` : "abgesagt"} pfeil nutzung="Termin" />
                {k.status === "angenommen" ? null : (
                  <li>
                    <form action={kvTerminLoesenAktion.bind(null, k.id, termin.id)} className="flex items-center px-4 py-2">
                      <Absenden className="min-h-11 text-grau underline hover:text-tinte">Verknüpfung lösen</Absenden>
                    </form>
                  </li>
                )}
              </ul>
            ) : (
              <div className="grid gap-3">
                <p className="text-[0.9375rem] text-grau">Noch ohne Termin. Mit einem verknüpften Termin entsteht der Auftrag dort.</p>
                <Link href={`${ort === "app" ? "/app/neu" : "/admin/termine/neu"}?kv=${k.id}`} className="knopf knopf-rahmen">
                  Termin eintragen
                </Link>
                {termine.length ? (
                  <Formular aktion={terminAmKvVerknuepfen.bind(null, k.id)} className="grid gap-2">
                    <Auswahl
                      label="Oder vorhandenen verknüpfen"
                      name="termin"
                      leer="bitte wählen"
                      optionen={termine.filter((t) => t.beginn).map((t) => [t.id, `${datumKurzText(t.beginn!)} ${zeit(t.beginn!)} · ${t.leistung_name}${t.status === "angefragt" ? " (Anfrage)" : ""}`])}
                    />
                    <Senden art="rahmen" vorab="Verknüpft">Verknüpfen</Senden>
                  </Formular>
                ) : null}
              </div>
            )}
          </Abschnitt>
        )}
        <Abschnitt titel="Angaben" flach>
          <Angaben
            zeilen={[
              ["Empfänger", [k.empfaenger.firma, k.empfaenger.name].filter(Boolean).join(", ")],
              ["Fahrzeug", k.fahrzeug?.kennzeichen ? [k.fahrzeug.kennzeichen, fahrzeugText(k.fahrzeug)].filter(Boolean).join(", ") : null],
              ["Datum", datum(k.datum)],
              ["Gültig bis", <span key="g" className={abgelaufen ? "text-rot" : ""}>{datum(k.gueltig_bis)}</span>],
              [k.status === "angenommen" ? "Angenommen" : "Abgelehnt", k.beantwortet_am ? datumZeit(k.beantwortet_am) : null],
              // Rechnungen aus der Zeit, als ein KV direkt zur Rechnung wurde
              ["Rechnung", k.rechnung_id ? <Link key="r" href={`/${ort}/rechnungen/${k.rechnung_id}`} className="underline">öffnen</Link> : null],
            ]}
          />
        </Abschnitt>
        <Abschnitt titel="Ändern" flach>
          <Klappe id="kopieren" titel="Als neuen Entwurf kopieren">
            <form action={kvKopierenAktion.bind(null, k.id, ort)} className="grid gap-3 text-sm">
              <p>Ein abgeschlossener Kostenvoranschlag bleibt so, wie der Kunde ihn bekommen hat. Für eine Änderung entsteht ein neuer Entwurf mit demselben Inhalt.</p>
              <Senden art="rahmen">Entwurf anlegen</Senden>
            </form>
          </Klappe>
        </Abschnitt>
        {verlauf ? <Abschnitt titel="Verlauf">{verlauf}</Abschnitt> : null}
      </div>
    </div>
  );
}
