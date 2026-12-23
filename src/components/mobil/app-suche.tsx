"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import { Leer } from "@/components/admin/ui";
import { Kreuz, Suchen } from "@/components/icons";
import { MINDESTLAENGE, type SuchGruppe } from "@/lib/suche/regeln";
import { Gruppe, Zeile } from "./teile";
import { ueberLinkGekommen } from "./zurueck";

/** So lange nach dem letzten Tastendruck, bis der Server gefragt wird (am Handy tippt man langsamer als am Rechner). */
const TIPPPAUSE_MS = 220;
const SCHLUESSEL = "app-suche";

/**
 * Wer einen Treffer öffnet, findet mit „zurück“ Text und Treffer wieder. Gemerkt wird je Tab, auf welcher Seite gesucht
 * wurde, aber nie in der Adresse: Dort stünden Namen und Kennzeichen im Serverprotokoll.
 */
function merken(stand: { q: string; pfad: string } | null) {
  try {
    if (stand) sessionStorage.setItem(SCHLUESSEL, JSON.stringify(stand));
    else sessionStorage.removeItem(SCHLUESSEL);
  } catch {
    // ohne Speicher steht nach „zurück“ die Seite ohne Suche da
  }
}

/** Suchtext, mit dem es hier weitergeht; null, wenn man nicht von einem Treffer zurückkommt. */
function gemerkt(pfad: string): string | null {
  // Über einen Link oder Tab angekommen heißt: neuer Anfang, die Suche von vorhin geht nicht von selbst auf
  if (ueberLinkGekommen()) return null;
  try {
    const stand = JSON.parse(sessionStorage.getItem(SCHLUESSEL) ?? "null") as { q?: unknown; pfad?: unknown } | null;
    return stand?.pfad === pfad && typeof stand.q === "string" ? stand.q : null;
  } catch {
    return null;
  }
}

const nichts = () => () => {};

/**
 * Suche der Werkstatt-App, auf jeder Seite der unteren Leiste an derselben Stelle: Die Lupe öffnet das Feld im Kopf, wo
 * eben noch der Titel stand, und wird zum ×. Die Seite bleibt dahinter stehen, Treffer klappen unter dem Kopf auf.
 * Eine eigene Seite gibt es dafür nicht (Wunsch des Betreibers).
 */
export function SuchKnopf() {
  const pfad = usePathname();
  const zurueckgekommen = useSyncExternalStore(nichts, () => gemerkt(pfad), () => null);
  const [auf, setAuf] = useState<boolean | null>(null);
  const knopf = useRef<HTMLButtonElement>(null);
  const feld = useRef<HTMLInputElement>(null);
  const offen = auf ?? zurueckgekommen !== null;

  const schliessen = () => {
    merken(null);
    setAuf(false);
    knopf.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <button
        ref={knopf}
        type="button"
        aria-label="Suchen"
        aria-haspopup="dialog"
        aria-expanded={offen}
        onClick={() => {
          // Sofort zeichnen und den Cursor noch im selben Tipp hineinsetzen, sonst öffnet das iPhone die Tastatur nicht
          flushSync(() => setAuf(true));
          feld.current?.focus({ preventScroll: true });
        }}
        className="knopf knopf-rahmen knopf-zeichen"
      >
        <Suchen />
      </button>
      {offen ? createPortal(<SuchFenster feld={feld} anfang={auf ? "" : (zurueckgekommen ?? "")} pfad={pfad} schliessen={schliessen} />, document.querySelector(".handy-app") ?? document.body) : null}
    </>
  );
}

function SuchFenster({ feld, anfang, pfad, schliessen }: { feld: React.RefObject<HTMLInputElement | null>; anfang: string; pfad: string; schliessen: () => void }) {
  const [q, setQ] = useState(anfang);
  const [antwort, setAntwort] = useState<{ q: string; gruppen: SuchGruppe[]; fehler?: boolean }>({ q: "", gruppen: [] });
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

  // Unter den Treffern scrollt die Seite nicht mit
  useEffect(() => {
    const vorher = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = vorher;
    };
  }, []);

  const laedt = genug && antwort.q !== suche;

  return (
    <div role="dialog" aria-modal aria-label="Suche" className="fixed inset-0 z-50" onKeyDown={(e) => e.key === "Escape" && schliessen()}>
      <div aria-hidden className="abdunkeln absolute inset-0 bg-black/45" onClick={schliessen} />
      <div className="relative mx-auto max-w-240">
        {/* Deckt den Kopf der Seite genau ab: gleiche Höhe, das × steht dort, wo eben die Lupe war */}
        <div className="kopf-dunkel kopfleiste voll-breit">
          <div className="flex h-full items-center gap-2">
            <div className="suche-auf relative min-w-0 flex-1">
              <Suchen className="pointer-events-none absolute left-3 top-3 size-5 text-grau" />
              <input
                ref={feld}
                type="search"
                name="suche"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
                // Getroffen wird schon beim Tippen: „Suchen“ räumt nur die Tastatur weg, damit man alle Treffer sieht
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                placeholder="Kunde, Kennzeichen, Rechnung"
                aria-label="Suchen"
                className="h-(--knopf-h) w-full rounded bg-boden pl-11 pr-3 placeholder:text-grau focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            <button type="button" onClick={schliessen} aria-label="Suche schließen" className="knopf knopf-rahmen knopf-zeichen">
              <Kreuz />
            </button>
          </div>
        </div>
        {/* Die Treffer beginnen darunter und laufen beim Scrollen unter die Rundung */}
        <div aria-hidden className="kopf-rundung voll-breit -mb-(--kopf-rundung-h)" />
        {genug ? (
          <div
            aria-busy={laedt}
            // Wer durch die Treffer wischt, tippt nicht mehr: Die Tastatur verdeckte sonst die unteren
            onTouchMove={() => feld.current?.blur()}
            onClick={(e) => {
              const a = e.target instanceof Element ? e.target.closest("a") : null;
              if (!a) return;
              // Mit offener Tastatur rechnet iOS die nächste Seite falsch aus (NachTastatur)
              feld.current?.blur();
              // Führt der Treffer auf dieselbe Seite, bliebe die Suche sonst darüber stehen
              if (a.pathname === pfad) schliessen();
              else merken({ q, pfad });
            }}
            // Endet über der unteren Leiste, damit man sieht, dass man noch auf derselben Seite ist
            className="abdunkeln grid max-h-[calc(100dvh-var(--kopfleiste-h)-env(safe-area-inset-top,0px)-var(--leiste-h)-env(safe-area-inset-bottom,0px)-1rem)] gap-6 overflow-y-auto overscroll-contain rounded-b-xl bg-boden px-4 pb-6 pt-7 md:px-8"
          >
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
        ) : null}
      </div>
    </div>
  );
}
