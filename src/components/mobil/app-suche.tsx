"use client";

import Link from "@/components/ort-link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { herkunftMerken } from "./zurueck";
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
 * Suche der Werkstatt-App: Kunde, Kennzeichen, Termin, Rechnung, Kostenvoranschlag, Einstellung. Steht auf „Heute“ über dem Tag
 * (die Treffer ersetzen ihn, solange etwas im Feld steht) und allein auf /app/suche. Wer einen Treffer öffnet, kommt
 * mit „zurück“ auf /app/suche und findet Text und Treffer wieder (`wiederholen`).
 */
export function AppSuche({ wiederholen = false, children }: { wiederholen?: boolean; children?: React.ReactNode }) {
  const alt = useSyncExternalStore(nichts, gemerkt, () => "");
  const [eingabe, setEingabe] = useState<string | null>(null);
  const [antwort, setAntwort] = useState<{ q: string; gruppen: SuchGruppe[]; fehler?: boolean }>({ q: "", gruppen: [] });
  const q = eingabe ?? (wiederholen ? alt : "");
  const suche = q.trim();
  const genug = suche.length >= MINDESTLAENGE;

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
  // Vor dem Öffnen eines Treffers: „zurück“ führt dann auf die Suche, auch wenn man auf „Heute“ gesucht hat
  const treffer = (href: string) => {
    merken(suche);
    herkunftMerken("/app/suche", href);
  };

  return (
    <>
      <div className="border-b border-linie bg-boden px-4 py-2">
        <input
          type="search"
          name="suche"
          value={q}
          onChange={(e) => {
            setEingabe(e.target.value);
            if (wiederholen) merken(e.target.value);
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Kunde, Kennzeichen, Rechnung suchen"
          aria-label="Suchen"
          className="feld"
        />
      </div>
      {!genug ? (
        children
      ) : (
        <div aria-busy={laedt} className="pb-4">
          {antwort.gruppen.map((g) => (
            <section key={g.titel}>
              <h2 className="bg-boden px-4 pb-2 pt-4 text-sm font-semibold text-grau">{g.titel}</h2>
              <ul className="grid grid-cols-1 gap-px bg-linie">
                {g.treffer.map((t, i) => (
                  <li key={`${t.href}-${i}`}>
                    {/* Der Text ist ein Datensatz: In die App-Nutzung geht nur die Art des Treffers. */}
                    <Link href={t.href} onClick={() => treffer(t.href)} data-nutzung={`Suche: ${g.titel}`} className="karte block bg-weiss px-4 py-3 active:bg-papier">
                      <span className="block truncate font-semibold">{t.titel}</span>
                      {t.zusatz ? <span className="zahlen block truncate text-sm text-grau">{t.zusatz}</span> : null}
                    </Link>
                  </li>
                ))}
                {g.alle ? (
                  <li>
                    <Link href={g.alle} onClick={() => treffer(g.alle!)} data-nutzung={`Suche: ${g.titel}, alle`} className="karte block bg-weiss px-4 py-3 text-sm underline active:bg-papier">
                      Alle anzeigen
                    </Link>
                  </li>
                ) : null}
              </ul>
            </section>
          ))}
          {!antwort.gruppen.length ? (
            <p role="status" className="px-4 py-10 text-center text-grau">
              {laedt ? "Sucht …" : antwort.fehler ? "Die Suche antwortet gerade nicht. Bitte noch einmal versuchen." : `Nichts gefunden zu „${suche}“.`}
            </p>
          ) : null}
        </div>
      )}
    </>
  );
}
