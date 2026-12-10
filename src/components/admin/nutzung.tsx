import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Schalter } from "@/components/admin/ui";
import { nutzungEinstellen, nutzungLoeschen } from "@/lib/aktionen/einstellungen";
import { datum } from "@/lib/format";
import { nutzungUeberblick } from "@/lib/nutzung/daten";
import { AUFBEWAHRUNG_TAGE, EXPORT_TAGE } from "@/lib/nutzung/regeln";

const zahl = (n: number) => n.toLocaleString("de-DE");

/**
 * Einstellungen → App-Nutzung: Erfassung an/aus, was gespeichert ist, und die Datei zum Herunterladen (Bericht und
 * Rohdaten), mit der sich die App gezielt verbessern lässt.
 */
export async function NutzungBereich({ aktiv }: { aktiv: boolean }) {
  const u = await nutzungUeberblick();
  return (
    <>
      <Abschnitt titel="App-Nutzung">
        <p className="mb-4 max-w-2xl text-sm text-grau">
          Hält fest, wie Verwaltung, Werkstatt-App und Team-App bedient werden: welche Seiten wie oft und wie lange offen sind, wie schnell sie laden, welche
          Knöpfe benutzt werden, wo jemand ins Leere tippt, welche Formulare begonnen und nicht abgeschickt werden und welche Meldungen dabei kommen. Die
          öffentliche Website wird nicht erfasst.
        </p>
        <Formular aktion={nutzungEinstellen} className="grid max-w-2xl gap-4">
          <Schalter
            label="Nutzung erfassen"
            name="aktiv"
            an={aktiv}
            hilfe={`Personen nur als Nummer mit Rolle, keine Eingaben und keine Kundendaten. Gelöscht wird nach ${AUFBEWAHRUNG_TAGE} Tagen.`}
          />
          <div>
            <Senden vorab="Gespeichert">Speichern</Senden>
          </div>
        </Formular>
      </Abschnitt>

      <Abschnitt titel="Datei für die Auswertung">
        {u.unmigriert ? (
          <p className="max-w-2xl text-sm">
            Bitte die Migration <span className="zahlen">20261211100000_nutzung.sql</span> im SQL-Editor von Supabase ausführen. Bis dahin wird nichts
            gespeichert.
          </p>
        ) : (
          <>
            <p className="zahlen mb-2 text-sm">
              Letzte 7 Tage: {zahl(u.aufrufe7)} Seitenaufrufe, {zahl(u.ereignisse7)} Ereignisse · gespeichert {zahl(u.gesamt)} Ereignisse
              {u.aeltester ? ` seit ${datum(u.aeltester)}` : ""}
            </p>
            <p className="mb-4 max-w-2xl text-sm text-grau">
              Die Datei (JSON) enthält eine fertige Auswertung (häufige Seiten und Wege, langsame Seiten, Klicks, Tippen ins Leere, Formulare mit Fehlern
              oder Abbrüchen, Fehler im Browser, Nutzung nach Uhrzeit) und die Einzelereignisse des Zeitraums. So wie sie ist, kann sie an Claude gegeben
              werden.
            </p>
            <div className="knopfreihe knopfreihe-frei">
              {EXPORT_TAGE.map((t) => (
                <a key={t} href={`/admin/einstellungen/nutzung?tage=${t}`} download className="knopf knopf-rahmen">
                  Letzte {t} Tage
                </a>
              ))}
            </div>
          </>
        )}
      </Abschnitt>

      {!u.unmigriert && u.gesamt ? (
        <Abschnitt titel="Gespeicherte Daten löschen">
          <Formular aktion={nutzungLoeschen} bestaetigen="Alle gespeicherten Nutzungsdaten endgültig löschen?" className="flex flex-wrap items-center gap-4">
            <p className="max-w-xl text-sm text-grau">Löscht alles sofort. Ist die Erfassung an, wird danach neu gesammelt.</p>
            <Senden art="rahmen" klein vorab="Gelöscht">Alles löschen</Senden>
          </Formular>
        </Abschnitt>
      ) : null}
    </>
  );
}
