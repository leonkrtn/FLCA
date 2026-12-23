"use client";

import { useEffect, useOptimistic, useRef, useState } from "react";
import { Formular, Senden } from "@/components/admin/formular";
import { pauseUmschalten, stempeln } from "@/lib/aktionen/team";
import { zeitpunkt } from "@/lib/ausstempeln";
import { zeit } from "@/lib/format";
import type { Ergebnis } from "@/lib/forms";
import { abstandM, abstandText, vorOrt } from "@/lib/standort";
import { berlinDatum, berlinUhrzeit } from "@/lib/zeit";

type Stand = { seit: string | null; pauseSeit: string | null };
type Werkstatt = { lat: number; lng: number; radiusM: number };
type Ort = { lat: number; lng: number; genauigkeit: number };
/** Was das Fenster braucht: der Ort (null: nicht bestimmbar, dann mit Grund) und der Abstand */
type Aussen = { ort: Ort; abstand: number } | { ort: null; grund: string };

const ORTUNG_AUS = "Standort nicht erlaubt. Auf dem iPhone: Einstellungen › Datenschutz › Ortungsdienste › Safari-Websites (bzw. die App) › „Beim Verwenden“.";

/**
 * Ein- und Ausstempeln. Wird für die Richtung der Ort geprüft (`einVorOrt`, `ausPruefen`), holt das Handy vorher
 * seinen Standort und schickt ihn mit; der Server entscheidet. Einstempeln von außerhalb lehnt er ab. Ausstempeln
 * von außerhalb (oder ohne Standort) fragt vorher im Fenster nach, dort lässt sich die Uhrzeit anpassen. Ob es das
 * Fenster braucht, rechnet schon das Handy mit denselben Regeln: Sonst stünde kurz „ausgestempelt“ da und spränge zurück.
 *
 * Der Tipp wirkt sofort (`useOptimistic`, erst nach der Ortung): Text und Knöpfe zeigen gleich den neuen Stand.
 * Lehnt der Server ab, steht wieder der alte da, darunter der Grund. `seit`/`pauseSeit` kommen
 * aus dem offenen Zeiteintrag, `monat` ist der fertige Text für die Monatssumme.
 */
export function Stempeln({
  seit,
  pauseSeit,
  einVorOrt,
  ausPruefen,
  monat,
}: {
  seit: string | null;
  pauseSeit: string | null;
  einVorOrt: boolean;
  ausPruefen: Werkstatt | null;
  monat: string;
}) {
  const [stand, setzeStand] = useOptimistic<Stand>({ seit, pauseSeit });
  const eingestempelt = Boolean(stand.seit);
  const mitOrt = eingestempelt ? Boolean(ausPruefen) : einVorOrt;
  const pause = Boolean(stand.pauseSeit);
  const jetzt = () => new Date().toISOString();
  const text = stand.seit ? (stand.pauseSeit ? `Pause seit ${zeit(stand.pauseSeit)} Uhr` : `Eingestempelt seit ${zeit(stand.seit)} Uhr`) : "Nicht eingestempelt";
  const form = useRef<HTMLFormElement | null>(null);
  const bereit = useRef(false);
  const [orten, setOrten] = useState(false);
  const [hinweis, setHinweis] = useState("");
  const [aussen, setAussen] = useState<Aussen | null>(null);
  const [erledigt, setErledigt] = useState("");
  const feld = (name: string, wert: string) => {
    const el = form.current?.elements.namedItem(name);
    if (el instanceof HTMLInputElement) el.value = wert;
  };
  // Ohne Standort bleibt Einstempeln gesperrt; ausstempeln kann man trotzdem, der Vermerk sagt dann „ohne Standort“
  const ohneOrt = (grund: string) => (eingestempelt ? setAussen({ ort: null, grund }) : setHinweis(grund));

  return (
    <div
      ref={(el) => {
        form.current = el?.querySelector<HTMLFormElement>("form.stempel") ?? null;
      }}
      onSubmitCapture={(e) => {
        // Nur das Stempel-Formular; Pause und das Fenster im selben Block gehen ohne neue Ortung durch.
        if (e.target !== form.current) return;
        setErledigt("");
        if (!mitOrt || bereit.current) {
          bereit.current = false;
          return;
        }
        e.preventDefault();
        if (orten) return;
        setHinweis("");
        if (!navigator.geolocation) return ohneOrt("Dieses Handy kann seinen Standort nicht bestimmen.");
        setOrten(true);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setOrten(false);
            const ort = { lat: pos.coords.latitude, lng: pos.coords.longitude, genauigkeit: Math.round(pos.coords.accuracy) };
            if (eingestempelt && ausPruefen) {
              const abstand = abstandM(ort, ausPruefen);
              if (!vorOrt(abstand, ort.genauigkeit, ausPruefen.radiusM)) return setAussen({ ort, abstand });
            }
            feld("lat", String(ort.lat));
            feld("lng", String(ort.lng));
            feld("genauigkeit", String(ort.genauigkeit));
            bereit.current = true;
            form.current?.requestSubmit();
          },
          (fehler) => {
            setOrten(false);
            ohneOrt(fehler.code === fehler.PERMISSION_DENIED ? ORTUNG_AUS : "Standort gerade nicht bestimmbar. Bitte kurz warten und noch einmal versuchen.");
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
        );
      }}
    >
      <div className="flex min-h-6 items-baseline justify-between gap-3">
        <p className="min-w-0 truncate font-semibold">{text}</p>
        <p className="zahlen shrink-0 text-sm text-grau">Monat {monat}</p>
      </div>
      <div className={`mt-3 grid gap-2 ${eingestempelt ? "grid-cols-2" : ""}`}>
        {/* Pause als eigenes Formular: Ein Tipp, ohne Standort; stoppt auch die Uhr am Auftrag. */}
        {eingestempelt ? (
          <Formular aktion={pauseUmschalten} sofort={() => setzeStand({ seit: stand.seit, pauseSeit: pause ? null : jetzt() })} className="grid">
            <input type="hidden" name="will" value={pause ? "weiter" : "pause"} />
            <Senden art={pause ? "rot" : "rahmen"}>{pause ? "Pause beenden" : "Pause"}</Senden>
          </Formular>
        ) : null}
        <Formular aktion={stempeln} sofort={() => setzeStand(eingestempelt ? { seit: null, pauseSeit: null } : { seit: jetzt(), pauseSeit: null })} className="stempel grid">
          <input type="hidden" name="will" value={eingestempelt ? "geht" : "kommt"} />
          <input type="hidden" name="lat" />
          <input type="hidden" name="lng" />
          <input type="hidden" name="genauigkeit" />
          <Senden art={eingestempelt ? "rahmen" : "rot"}>{orten ? "Standort wird geprüft …" : eingestempelt ? "Ausstempeln" : "Einstempeln"}</Senden>
        </Formular>
      </div>
      {hinweis ? <p role="status" className="mt-2 text-sm font-semibold text-rot">{hinweis}</p> : null}
      {erledigt ? <p role="status" className="mt-2 text-sm font-semibold">{erledigt}</p> : null}
      {/* Art. 13 DSGVO / § 26 BDSG: Wer geortet wird, erfährt vorher, was gespeichert wird und wer es sieht. Das
          Wichtigste steht immer da, der Rest auf Tipp. */}
      {mitOrt ? (
        <details className="mt-3 text-sm text-grau">
          <summary className="cursor-pointer">Prüft einmal den Standort, gespeichert wird nur der Abstand</summary>
          <p className="mt-1">
            {eingestempelt
              ? "Beim Ausstempeln prüft das Handy einmal den Standort. Gespeichert wird nur der Abstand zur Werkstatt, nicht der Ort. Bist du weiter weg, fragt die App nach und du kannst die Uhrzeit anpassen. Der Inhaber bekommt dann eine Mitteilung mit Name, Abstand und Uhrzeit."
              : "Einstempeln geht nur in der Werkstatt. Dafür prüft das Handy einmal beim Einstempeln den Standort. Gespeichert wird nur der Abstand zur Werkstatt, nicht der Ort. Versuchst du es von weiter weg, bekommt der Inhaber eine Mitteilung mit Name und Abstand."}
          </p>
        </details>
      ) : null}
      {aussen && seit ? (
        <AussenDialog
          aussen={aussen}
          seit={seit}
          zu={() => setAussen(null)}
          fertig={(meldung) => {
            setAussen(null);
            setErledigt(meldung);
          }}
        />
      ) : null}
    </div>
  );
}

/** „Du bist nicht in der Werkstatt“: bestätigen, vorher auf Wunsch die Uhrzeit anpassen. Ein Fehler lässt das Fenster offen. */
function AussenDialog({ aussen, seit, zu, fertig }: { aussen: Aussen; seit: string; zu: () => void; fertig: (meldung: string) => void }) {
  const beginn = new Date(seit);
  const [heute] = useState(() => berlinDatum());
  const ersterTag = berlinDatum(beginn);
  // Gestern vergessen: Dann ist „jetzt“ fast sicher falsch, die Uhrzeit muss man selbst eintragen
  const andererTag = ersterTag !== heute;
  // Als Zustand statt defaultValue: React setzt das Formular nach einem Fehler sonst auf die Startwerte zurück
  const [datum, setDatum] = useState(ersterTag);
  const [uhr, setUhr] = useState(() => (andererTag ? "" : berlinUhrzeit(new Date())));
  const kasten = useRef<HTMLDivElement>(null);
  const schliessen = useRef(zu);
  useEffect(() => {
    schliessen.current = zu;
  });
  useEffect(() => {
    kasten.current?.focus();
    const taste = (e: KeyboardEvent) => e.key === "Escape" && schliessen.current();
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, []);
  const absenden = async (vorher: Ergebnis, fd: FormData) => {
    const e = await stempeln(vorher, fd);
    if (e.status === "ok") fertig(e.meldung ?? "Ausgestempelt.");
    return e;
  };
  return (
    <div className="abdunkeln fixed inset-0 z-50 grid place-items-end bg-tinte/40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:place-items-center" onClick={zu}>
      <div ref={kasten} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="aussen-titel" className="hochfahren w-full max-w-sm rounded-xl bg-flaeche p-5 shadow-xl outline-none" onClick={(e) => e.stopPropagation()}>
        <h2 id="aussen-titel" className="text-lg font-semibold">{aussen.ort ? "Du bist nicht in der Werkstatt" : "Ohne Standort ausstempeln?"}</h2>
        <p className="mt-1 text-grau">
          {aussen.ort ? `Du bist etwa ${abstandText(aussen.abstand)} entfernt. Trotzdem ausstempeln?` : aussen.grund} Der Inhaber bekommt eine Mitteilung.
        </p>
        <Formular aktion={absenden} className="mt-4 grid gap-3">
          <input type="hidden" name="bestaetigt" value="ja" />
          {aussen.ort ? (
            <>
              <input type="hidden" name="lat" value={aussen.ort.lat} />
              <input type="hidden" name="lng" value={aussen.ort.lng} />
              <input type="hidden" name="genauigkeit" value={aussen.ort.genauigkeit} />
            </>
          ) : null}
          <div className={andererTag ? "grid grid-cols-2 gap-3" : "grid"}>
            {andererTag ? (
              <label className="block">
                <span className="label">Tag</span>
                <input name="datum" type="date" className="feld" required min={ersterTag} max={heute} value={datum} onChange={(e) => setDatum(e.target.value)} />
              </label>
            ) : (
              <input type="hidden" name="datum" value={datum} />
            )}
            <label className="block">
              <span className="label">Feierabend um</span>
              <input name="uhrzeit" type="time" className="feld" required value={uhr} onChange={(e) => setUhr(e.target.value)} />
            </label>
          </div>
          <p className="text-sm text-grau">Eingestempelt {zeitpunkt(beginn, new Date())}. Schon früher Schluss gemacht? Dann hier die Uhrzeit anpassen.</p>
          <Senden art="rot" className="w-full">{uhr ? `Um ${uhr} Uhr ausstempeln` : "Ausstempeln"}</Senden>
          <button type="button" onClick={zu} className="knopf knopf-rahmen w-full">Abbrechen</button>
        </Formular>
      </div>
    </div>
  );
}
