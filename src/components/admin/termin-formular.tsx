import { Abschnitt } from "@/components/admin/ui";
import { Formular, Senden } from "./formular";
import { KarteiFrage } from "./kartei-frage";
import type { KundenWahl } from "./kunden-suche";
import { LeistungenWahl } from "./leistungen-wahl";
import { TerminKunde } from "./termin-kunde";
import { Auswahl, Feld, Textfeld } from "./ui";
import type { Ergebnis } from "@/lib/forms";
import type { KundenTreffer } from "@/lib/kunden";
import type { TerminVorgabe } from "@/lib/sprache/vorgabe";

/**
 * Termin direkt eintragen (Telefonkunde). Admin und Handy-App. `vorgabe` füllt das Formular vor (Sprechen in
 * der Werkstatt-App); gespeichert wird trotzdem erst hier. Der Kunde lässt sich aus der Kartei wählen
 * (`kunde` wählt ihn vorab, z. B. von der Kundenseite), `zuletzt` sind die Vorschläge der Suche.
 */
export function TerminFormular({
  aktion,
  leistungen,
  team,
  datum,
  uhrzeit,
  kompakt = false,
  vorgabe,
  kunde,
  zuletzt = [],
  mitarbeiter,
  leistungIds,
  versteckt = {},
  knopf = "Termin eintragen",
}: {
  aktion: (v: Ergebnis, fd: FormData) => Promise<Ergebnis>;
  leistungen: { id: string; name: string; dauer_min: number }[];
  team: { id: string; name: string }[];
  datum: string;
  /** Vorgabe für die Uhrzeit (Klick in den Kalender) */
  uhrzeit?: string;
  kompakt?: boolean;
  vorgabe?: TerminVorgabe | null;
  kunde?: KundenWahl | null;
  zuletzt?: KundenTreffer[];
  /** Vorauswahl Mitarbeiter (Klick in eine Spalte der Tagesansicht) */
  mitarbeiter?: string;
  /** Leistungen vorwählen (z. B. aus einem Kostenvoranschlag) */
  leistungIds?: string[];
  /** Mitgeschickt, aber nicht sichtbar: kv (verknüpfen), auftrag=1 (Werkstattauftrag gleich anlegen) */
  versteckt?: Record<string, string>;
  knopf?: string;
}) {
  const v = vorgabe;
  const raster = `grid gap-4 ${kompakt ? "" : "sm:grid-cols-2"}`;
  // Drei Karten in der Reihenfolge des Gesprächs am Telefon: was, wer, wann. Am Rechner steht „wann“ mit dem Knopf rechts.
  return (
    <Formular aktion={aktion} className="grid">
      {Object.entries(versteckt).map(([name, wert]) => (
        <input key={name} type="hidden" name={name} value={wert} />
      ))}
      {/* Ohne Kunden aus der Kartei: vor dem Speichern fragen, ob die Person als Kunde übernommen wird */}
      <KarteiFrage was={versteckt.auftrag ? "diesen Auftrag" : "diesen Termin"} />
      <div className={kompakt ? "" : "spalten"}>
        <div>
          <Abschnitt titel="Was wird gemacht?">
            <div className={raster}>
              <LeistungenWahl leistungen={leistungen} kompakt={kompakt} start={v?.leistungIds ?? leistungIds} frei={v?.leistungFrei} dauer={v?.dauer} />
              <Textfeld label="Notiz" name="notiz" wert={v?.notiz} zeilen={2} className={kompakt ? "" : "sm:col-span-2"} />
            </div>
          </Abschnitt>
          <Abschnitt titel="Kunde und Auto">
            <div className={raster}>
              <TerminKunde
        start={kunde}
        zuletzt={zuletzt}
        kompakt={kompakt}
        werte={{ name: v?.name, telefon: v?.telefon, email: v?.email, kennzeichen: v?.kennzeichen, fahrzeug: v?.fahrzeug }}
      />
            </div>
          </Abschnitt>
        </div>
        <div>
          <Abschnitt titel="Wann">
            <div className="grid grid-cols-2 gap-4">
              <Feld label="Datum" name="datum" typ="date" wert={v?.datum || datum} required />
              <Feld label="Uhrzeit" name="uhrzeit" typ="time" wert={v?.uhrzeit || uhrzeit} required />
              {team.length ? (
                <div className="col-span-2">
                  <Auswahl label="Mitarbeiter" name="zugewiesen_an" wert={v?.mitarbeiter || mitarbeiter} leer="automatisch (wer frei ist)" optionen={[...team.map((p): [string, string] => [p.id, p.name || "ohne Namen"]), ["-", "niemand"]]} />
                </div>
              ) : null}
              <label className="col-span-2 flex items-start gap-3 text-sm text-grau">
                <input type="checkbox" name="ueberbuchen" className="shrink-0" /> Auch eintragen, wenn die Werkstatt voll ist oder der Mitarbeiter nicht kann
              </label>
              <Senden art="rot" className="col-span-2">{knopf}</Senden>
            </div>
          </Abschnitt>
        </div>
      </div>
    </Formular>
  );
}
