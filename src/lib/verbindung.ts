import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { type Ergebnis, werteAus, WIEDERHOLUNG } from "./forms";

/**
 * Formulare, deren Anfrage gar nicht beantwortet wird (Funkloch, Handy gesperrt, neue Fassung der App): Ohne das hier
 * wirft der Aufruf, die Fehlerseite ersetzt das Formular, und alles Eingetragene ist weg.
 */

/** `alteFassung`: Die App ist neuer als die offene Seite und kennt deren Aktion nicht mehr. */
export function meldungOhneAntwort(error: unknown, alteFassung: boolean): string {
  if (alteFassung) return "Nicht gespeichert: Die App wurde gerade aktualisiert. Bitte die Seite neu laden und noch einmal eintragen.";
  // Mit Fehlercode kam die Anfrage an und scheiterte auf dem Server; der Code führt ins Fehlerprotokoll
  const code = (error as { digest?: unknown } | null)?.digest;
  if (typeof code === "string" && code) return `Nicht gespeichert: Auf dem Server ist etwas schiefgelaufen (Fehlercode ${code}). Die Eingaben stehen noch da, bitte noch einmal versuchen.`;
  return "Keine Verbindung, wahrscheinlich nicht gespeichert. Die Eingaben stehen noch da: Bitte noch einmal absenden, sobald wieder Empfang da ist.";
}

/** Server Action für `useActionState`, die auch ohne Antwort vom Server ein `Ergebnis` liefert, mit allen Eingaben. */
export function abgesichert(aktion: (vorher: Ergebnis, fd: FormData) => Promise<Ergebnis>) {
  return async (vorher: Ergebnis, fd: FormData): Promise<Ergebnis> => {
    if (vorher.ohneAntwort) fd.set(WIEDERHOLUNG, "1");
    try {
      return await aktion(vorher, fd);
    } catch (error) {
      // redirect() kommt im Browser ebenfalls als Fehler an und muss durch
      unstable_rethrow(error);
      return { status: "fehler", meldung: meldungOhneAntwort(error, unstable_isUnrecognizedActionError(error)), ohneAntwort: true, werte: werteAus(fd), versuch: Date.now() };
    }
  };
}
