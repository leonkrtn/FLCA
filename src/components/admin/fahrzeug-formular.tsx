import { Formular, Senden } from "@/components/admin/formular";
import { MarkeModell, type Typen } from "@/components/admin/marke-modell";
import { Auswahl, Feld } from "@/components/admin/ui";
import { ScheinNachtragen } from "@/components/admin/schein-nachtragen";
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

/** Fahrzeug in der Kundenakte: alle Angaben aus dem Fahrzeugschein, dazu der hochgeladene Schein. */
export function FahrzeugFormular({ kundeId, f, typen, kundeEmail }: { kundeId: string | null; f?: Fahrzeug; typen: Typen; kundeEmail?: string }) {
  return (
    <div className="mt-4 grid gap-4">
      {f ? <ScheinKasten kundeId={kundeId} f={f} typen={typen} kundeEmail={kundeEmail} /> : null}
      <FahrzeugFelder kundeId={kundeId} f={f} typen={typen} />
    </div>
  );
}

/**
 * Was am Fahrzeug fehlt und was mit dem Fahrzeugschein zu tun ist: liegt er vor, daneben abtippen (`ScheinNachtragen`),
 * sonst beim Kunden anfordern. `offen` öffnet das Nachtragen gleich (Link aus der Liste „Fahrzeugdaten fehlen“).
 */
export function ScheinKasten({ kundeId, f, typen, kundeEmail, offen = false }: { kundeId: string | null; f: Fahrzeug; typen: Typen; kundeEmail?: string; offen?: boolean }) {
  const id = String(f.id);
  const fehlt = fehlendeAngaben(f as { fin?: string; hsn?: string; tsn?: string; motorcode?: string });
  if (!fehlt.length && !f.schein_pfad) return null;
  return (
    <div className="grid gap-4">
      <FehlendeAngaben f={f} />
      {f.schein_pfad ? (
        <div className="grid gap-2 bg-boden p-3 text-sm">
          <p>
            Fahrzeugschein hochgeladen am <span className="zahlen">{datum(String(f.schein_am ?? ""))}</span>. Nach dem Übertragen bitte löschen; sonst löscht ihn das
            System {AUFBEWAHRUNG_TAGE} Tage nach dem Hochladen.
          </p>
          <div className="knopfreihe knopfreihe-frei">
            {/* Neuer Schein = neuer Anzeiger, sonst bliebe das alte Bild stehen */}
            <ScheinNachtragen key={String(f.schein_pfad)} fahrzeugId={id} titel={String(f.kennzeichen ?? "")} offen={offen}>
              <FehlendeAngaben f={f} className="mb-4" />
              <FahrzeugFelder kundeId={kundeId} f={f} typen={typen} mitSchein />
            </ScheinNachtragen>
            <Formular aktion={scheinUebernommen.bind(null, kundeId, id)}>
              <Senden art="rahmen" klein vorab="Gelöscht">Übernommen, Schein löschen</Senden>
            </Formular>
          </div>
        </div>
      ) : fehlt.length && kundeEmail ? (
        <Formular aktion={scheinAnfordernAktion.bind(null, id)} className="flex flex-wrap items-center gap-3 text-sm">
          <Senden art="rahmen" klein vorab="Gesendet">Fahrzeugschein anfordern</Senden>
          <span className="text-grau">
            Mail an {kundeEmail} mit Link zum Hochladen{f?.schein_angefragt_am ? `, zuletzt angefragt am ${datum(String(f.schein_angefragt_am))}` : ""}.
          </span>
        </Formular>
      ) : null}
    </div>
  );
}

/** Die Felder selbst. `mitSchein`: neben dem geöffneten Schein, dort lässt er sich beim Speichern gleich löschen. */
export function FahrzeugFelder({ kundeId, f, typen, mitSchein = false }: { kundeId: string | null; f?: Fahrzeug; typen: Typen; mitSchein?: boolean }) {
  const mm = f ? markeUndModell({ marke_modell: String(f.marke_modell ?? ""), marke: String(f.marke ?? ""), modell: String(f.modell ?? "") }) : { marke: "", modell: "" };
  const id = (f?.id as string | undefined) ?? null;
  return (
    <Formular aktion={fahrzeugSpeichern.bind(null, kundeId, id)} className="grid gap-3 sm:grid-cols-2">
      <Feld label="Kennzeichen" name="kennzeichen" wert={f?.kennzeichen} required />
      {/* Marke und Modell merken sich ihre Eingabe selbst: Wurde an anderer Stelle gespeichert, neu anfangen */}
      <MarkeModell key={`${mm.marke}|${mm.modell}`} typen={typen} marke={mm.marke} modell={mm.modell} className="sm:col-span-2" />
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
      <div className="flex flex-wrap gap-3 self-end sm:col-span-2">
        <Senden name="schein" value="behalten" vorab="Gespeichert">
          Speichern
        </Senden>
        {/* Nicht als erster Knopf: Den nimmt die Eingabetaste */}
        {mitSchein ? (
          <Senden art="rahmen" name="schein" value="loeschen" vorab="Gespeichert">
            Speichern und Schein löschen
          </Senden>
        ) : null}
      </div>
    </Formular>
  );
}
