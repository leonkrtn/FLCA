import { abholungAktion } from "@/lib/aktionen/termine";
import { datumLangText, zeit } from "@/lib/format";
import type { Termin } from "@/lib/termine";
import { berlinDatum, berlinUhrzeit, jetztMs } from "@/lib/zeit";
import { Formular, Senden } from "./formular";

/**
 * Abholtermin für den Kunden (Verwaltung und Werkstatt-App): Kunden holen das Auto nicht zum geplanten Ende,
 * sondern wenn wir uns melden. Büro oder Inhaber schicken hier, ab wann es bereitsteht (Mail mit Kalendereintrag).
 */
export function AbholungBereich({ t, gross = false }: { t: Termin; gross?: boolean }) {
  if (!t.beginn || !["bestaetigt", "erledigt"].includes(t.status)) return null;
  // Vorschlag: nächste volle Stunde, frühestens ab der Abgabe (volle Stunden sind in Berlin wie in UTC voll)
  const ab = t.abholung_am ? new Date(t.abholung_am) : new Date(Math.ceil(Math.max(jetztMs(), new Date(t.beginn).getTime()) / 3600000) * 3600000);
  const mitMail = Boolean(t.kunde?.email);
  return (
    <div className="grid gap-3">
      {t.abholung_am ? (
        <p>
          {mitMail ? "Gesendet" : "Eingetragen"}: ab {datumLangText(t.abholung_am)}, {zeit(t.abholung_am)} Uhr
        </p>
      ) : (
        <p className="text-grau">
          {t.auftrag_status === "fertig" ? "Die Werkstatt hat fertig gemeldet. " : ""}Ist das Auto fertig, bekommt der Kunde hier die Zeit zum Abholen, per Mail mit Kalendereintrag.
        </p>
      )}
      <Formular aktion={abholungAktion.bind(null, t.id)} className="grid grid-cols-2 gap-2">
        <input type="date" name="datum" defaultValue={berlinDatum(ab)} className="feld" aria-label="Abholung ab Datum" required />
        <input type="time" name="uhrzeit" defaultValue={berlinUhrzeit(ab)} className="feld" aria-label="Abholung ab Uhrzeit" required />
        {!mitMail ? <p className="col-span-2 text-sm text-grau">Keine E-Mail-Adresse: Die Zeit steht nur auf der Terminseite des Kunden.</p> : null}
        <div className="col-span-2">
          <Senden art={t.abholung_am ? "rahmen" : "dunkel"} klein={!gross} className="w-full" vorab={mitMail ? "Gesendet" : "Eingetragen"}>
            {mitMail ? (t.abholung_am ? "Neue Zeit senden" : "Abholtermin senden") : "Abholung eintragen"}
          </Senden>
        </div>
      </Formular>
    </div>
  );
}
