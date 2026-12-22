import { useEffect, useRef } from "react";

/** Bereich unter die Kopfleiste holen (Abstand über `scroll-padding-top`), wenn sein Anfang nicht gut zu sehen ist. */
function insBild(id: string) {
  const oben = document.getElementById(id)?.getBoundingClientRect().top;
  // Oben deckt die Kopfleiste ab, unten am Handy die Leiste mit „Termin anfragen“
  if (oben === undefined || (oben >= 72 && oben <= window.innerHeight / 2)) return;
  // Ohne „smooth“: Das lange Formular ist schon weg, eine Fahrt über die geschrumpfte Seite bricht der Browser ab
  document.getElementById(id)?.scrollIntoView({ block: "start" });
}

/**
 * Nach dem Absenden die Antwort ins Bild holen. Eine kurze Bestätigung ersetzt das lange Formular, die Seite wird
 * kürzer, die Scrollposition bleibt aber unten: Am Handy stand danach nur der Seitenfuß da (Fehlerbuch).
 *
 * `ziel` ist die id des Bereichs mit der Antwort. Lädt die Aktion die Seite neu (`revalidatePath`), verschwindet das
 * Formular samt seiner Meldung im selben Schritt, und die Antwort steht im neuen Stand der Seite. Deshalb zählt auch
 * das Verschwinden während des Sendens; bei einem Fehler bleibt das Formular stehen und nichts bewegt sich.
 */
export function useAntwortInsBild(fertig: boolean, sendet: boolean, ziel: string) {
  const unterwegs = useRef(false);
  useEffect(() => {
    unterwegs.current = sendet;
  }, [sendet]);
  useEffect(() => {
    if (fertig) insBild(ziel);
  }, [fertig, ziel]);
  useEffect(
    () => () => {
      if (unterwegs.current) insBild(ziel);
    },
    [ziel],
  );
}
