import { Formular, Senden } from "@/components/admin/formular";
import { MarkeModell, type Typen } from "@/components/admin/marke-modell";
import { Auswahl, Feld } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { fahrzeugSpeichern, scheinAnfordernAktion, scheinUebernommen } from "@/lib/aktionen/kunden";
import { ANTRIEBE, fehlendeAngaben, GETRIEBE, huText, KRAFTSTOFFE } from "@/lib/fahrzeug-daten";
import { AUFBEWAHRUNG_TAGE } from "@/lib/fahrzeugschein";
import { datum } from "@/lib/format";
import { markeUndModell } from "@/lib/kunden";

type Fahrzeug = Record<string, string | number | null>;

/** Hinweis, welche Angaben aus dem Fahrzeugschein fehlen. Sperrt nichts (Wunsch des Betreibers). */
export function FehlendeAngaben({ f, className = "" }: { f: Fahrzeug; className?: string }) {
  const fehlt = fehlendeAngaben(f as { fin?: string; hsn?: string; tsn?: string; motorcode?: string });
  if (!fehlt.length) return null;
  return <p className={`bg-kreide px-3 py-2 text-sm ${className}`}>Fahrzeugdaten fehlen: {fehlt.join(", ")}. Bitte vom Fahrzeugschein übernehmen.</p>;
}

/** Fahrzeug in der Kundenakte und in der Fahrzeugakte: alle Angaben aus dem Fahrzeugschein, dazu der hochgeladene Schein. */
export function FahrzeugFormular({ kundeId, f, typen, kundeEmail }: { kundeId: string | null; f?: Fahrzeug; typen: Typen; kundeEmail?: string }) {
  const mm = f ? markeUndModell({ marke_modell: String(f.marke_modell ?? ""), marke: String(f.marke ?? ""), modell: String(f.modell ?? "") }) : { marke: "", modell: "" };
  const id = (f?.id as string | undefined) ?? null;
  const fehlt = f ? fehlendeAngaben(f as { fin?: string; hsn?: string; tsn?: string; motorcode?: string }) : [];
  return (
    <div className="mt-4 grid gap-4">
      {f ? <FehlendeAngaben f={f} /> : null}
      {id && f?.schein_pfad ? (
        <div className="grid gap-2 bg-boden p-3 text-sm">
          <p>
            Fahrzeugschein hochgeladen am <span className="zahlen">{datum(String(f.schein_am ?? ""))}</span>. Nach dem Übertragen bitte löschen; sonst löscht ihn das
            System {AUFBEWAHRUNG_TAGE} Tage nach dem Hochladen.
          </p>
          <div className="knopfreihe knopfreihe-frei">
            <DateiKnopf art="datei" href={`/admin/kunden/fahrzeugschein/${id}`} className="knopf knopf-rahmen knopf-klein">
              Fahrzeugschein ansehen
            </DateiKnopf>
            <Formular aktion={scheinUebernommen.bind(null, kundeId, id)}>
              <Senden art="rahmen" klein vorab="Gelöscht">Übernommen, Schein löschen</Senden>
            </Formular>
          </div>
        </div>
      ) : id && fehlt.length && kundeEmail ? (
        <Formular aktion={scheinAnfordernAktion.bind(null, id)} className="flex flex-wrap items-center gap-3 text-sm">
          <Senden art="rahmen" klein vorab="Gesendet">Fahrzeugschein anfordern</Senden>
          <span className="text-grau">
            Mail an {kundeEmail} mit Link zum Hochladen{f?.schein_angefragt_am ? `, zuletzt angefragt am ${datum(String(f.schein_angefragt_am))}` : ""}.
          </span>
        </Formular>
      ) : null}
      <Formular aktion={fahrzeugSpeichern.bind(null, kundeId, id)} className="grid gap-3 sm:grid-cols-2">
        <Feld label="Kennzeichen" name="kennzeichen" wert={f?.kennzeichen} required />
        <MarkeModell typen={typen} marke={mm.marke} modell={mm.modell} className="sm:col-span-2" />
        <Feld label="HSN (2.1)" name="hsn" wert={f?.hsn} inputMode="numeric" maxLength={4} />
        <Feld label="TSN (2.2)" name="tsn" wert={f?.tsn} maxLength={10} />
        <Feld label="FIN (E)" name="fin" wert={f?.fin} maxLength={17} className="sm:col-span-2" />
        <Feld label="Motorkennbuchstaben" name="motorcode" wert={f?.motorcode} maxLength={12} placeholder="z. B. CAYC" />
        <Feld label="Erstzulassung (B)" name="erstzulassung" wert={f?.erstzulassung} placeholder="TT.MM.JJJJ" />
        <Feld label="Leistung (kW, P.2)" name="leistung_kw" wert={f?.leistung_kw} inputMode="numeric" />
        <Feld label="Hubraum (cm³, P.1)" name="hubraum_ccm" wert={f?.hubraum_ccm} inputMode="numeric" />
        <Auswahl label="Kraftstoff (P.3)" name="kraftstoff" wert={String(f?.kraftstoff ?? "")} optionen={KRAFTSTOFFE} />
        <Feld label="HU fällig" name="hu_faellig" wert={huText(String(f?.hu_faellig ?? ""))} placeholder="MM/JJJJ" />
        <Auswahl label="Getriebe" name="getriebe" wert={String(f?.getriebe ?? "")} optionen={GETRIEBE} />
        <Auswahl label="Antrieb" name="antrieb" wert={String(f?.antrieb ?? "")} optionen={ANTRIEBE} />
        <Feld label="Farbcode" name="farbcode" wert={f?.farbcode} />
        <Feld label="Öl-Spezifikation" name="oel_spezifikation" wert={f?.oel_spezifikation} placeholder="z. B. VW 504 00" />
        <Feld label="Reifengröße" name="reifengroesse" wert={f?.reifengroesse} placeholder="205/55 R16 91V" />
        <Feld label="Kilometerstand" name="km_stand" wert={f?.km_stand} inputMode="numeric" />
        <div className="self-end sm:col-span-2">
          <Senden className="w-full sm:w-auto" vorab="Gespeichert">
            Speichern
          </Senden>
        </div>
      </Formular>
    </div>
  );
}
