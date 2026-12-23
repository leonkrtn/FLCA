"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Leer } from "@/components/admin/ui";
import { Gruppe, Inhalt, MobilKopf, Zeile } from "./teile";
import { MINDESTLAENGE, type SuchGruppe } from "@/lib/suche/regeln";

/** So lange nach dem letzten Tastendruck, bis der Server gefragt wird (am Handy tippt man langsamer als am Rechner). */
const TIPPPAUSE_MS = 220;
const SCHLUESSEL = "app-suche";

/** Der Suchtext bleibt je Tab gemerkt, aber nie in der Adresse: Dort stünden Namen und Kennzeichen im Serverprotokoll. */
function merken(q: string) {
  try {
    sessionStorage.setItem(SCHLUESSEL, q);
  } catch {
    // ohne Speicher steht nach „zurück“ ein leeres Feld da
  }
}

function gemerkt(): string {
  try {
    return sessionStorage.getItem(SCHLUESSEL) ?? "";
  } catch {
    return "";
  }
}

const nichts = () => () => {};

/**
 * Suche der Werkstatt-App: Kunde, Kennzeichen, Termin, Rechnung, Kostenvoranschlag, Einstellung. Steht allein auf
 * /app/suche (Lupe im Kopf), das Feld im Kopf darüber. Wer einen Treffer öffnet, findet mit „zurück“ Text und Treffer
 * wieder. `children`: was dasteht, solange nichts eingegeben ist.
 */
export function AppSuche({ children }: { children?: React.ReactNode }) {
  const alt = useSyncExternalStore(nichts, gemerkt, () => "");
  const [eingabe, setEingabe] = useState<string | null>(null);
  const [antwort, setAntwort] = useState<{ q: string; gruppen: SuchGruppe[]; fehler?: boolean }>({ q: "", gruppen: [] });
  const feld = useRef<HTMLInputElement>(null);
  const q = eingabe ?? alt;
  const suche = q.trim();
  const genug = suche.length >= MINDESTLAENGE;

  // Wer die Lupe antippt, will tippen; mit gemerktem Text kommt man von einem Treffer zurück und liest erst einmal
  useEffect(() => {
    if (!gemerkt()) feld.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!genug) return;
    const abbruch = new AbortController();
    const uhr = setTimeout(async () => {
      try {
        const r = await fetch("/api/verwaltung/suche", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: suche, ort: "app" }), signal: abbruch.signal });
        if (!r.ok) throw new Error(String(r.status));
        setAntwort({ q: suche, gruppen: ((await r.json()) as { gruppen: SuchGruppe[] }).gruppen });
      } catch {
        if (!abbruch.signal.aborted) setAntwort({ q: suche, gruppen: [], fehler: true });
      }
    }, TIPPPAUSE_MS);
    return () => {
      clearTimeout(uhr);
      abbruch.abort();
    };
  }, [suche, genug]);

  const laedt = genug && antwort.q !== suche;

  return (
    <>
      <MobilKopf
        titel="Suche"
        zurueck="/app"
        band={
          <input
            ref={feld}
            type="search"
            name="suche"
            value={q}
            onChange={(e) => {
              setEingabe(e.target.value);
              merken(e.target.value);
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Kunde, Kennzeichen, Rechnung"
            aria-label="Suchen"
            className="feld"
          />
        }
      />
      {!genug ? (
        children
      ) : (
        <Inhalt>
          <div aria-busy={laedt} className="grid gap-6">
            {antwort.gruppen.map((g) => (
              <Gruppe key={g.titel} titel={g.titel}>
                {/* Der Text ist ein Datensatz: In die App-Nutzung geht nur die Art des Treffers. */}
                <ul className="liste">
                  {g.treffer.map((t, i) => (
                    <Zeile key={`${t.href}-${i}`} href={t.href} titel={t.titel} unter={t.zusatz} pfeil nutzung={`Suche: ${g.titel}`} />
                  ))}
                  {g.alle ? <Zeile href={g.alle} titel="Alle anzeigen" pfeil nutzung={`Suche: ${g.titel}, alle`} /> : null}
                </ul>
              </Gruppe>
            ))}
            {!antwort.gruppen.length ? <Leer>{laedt ? "Sucht …" : antwort.fehler ? "Die Suche antwortet gerade nicht. Bitte noch einmal versuchen." : `Nichts gefunden zu „${suche}“.`}</Leer> : null}
          </div>
        </Inhalt>
      )}
    </>
  );
}
