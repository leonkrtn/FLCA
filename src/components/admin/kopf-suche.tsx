"use client";

import { useRouter } from "next/navigation";
import { Suchen } from "@/components/icons";
import { Fragment, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { MINDESTLAENGE, seitenSuchen, type SuchGruppe, type SuchSeite } from "@/lib/suche/regeln";

/** So lange nach dem letzten Tastendruck, bis der Server gefragt wird. */
const TIPPPAUSE_MS = 180;

/**
 * Suche im flachen Kopf der Verwaltung, nur am Rechner. Menüpunkte findet der Browser sofort, alles andere fragt er
 * nach einer kurzen Tipppause ab; eine überholte Anfrage wird abgebrochen, damit nie ältere Treffer die neuen
 * überschreiben. „/“ oder Strg+K springt ins Feld, dann reichen Pfeiltasten und Enter.
 */
export function KopfSuche({ seiten }: { seiten: SuchSeite[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [antwort, setAntwort] = useState<{ q: string; gruppen: SuchGruppe[]; fehler?: boolean }>({ q: "", gruppen: [] });
  const [aktiv, setAktiv] = useState(0);
  const [offen, setOffen] = useState(false);
  const feld = useRef<HTMLInputElement>(null);
  const listeId = useId();
  const suche = q.trim();
  const genug = suche.length >= MINDESTLAENGE;

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement | null;
      const tippt = ziel?.closest("input, textarea, select, [contenteditable]");
      // „/“ nur, wenn gerade nirgends getippt wird; Strg+K im Mail-Editor heißt dort „Link einfügen“
      const los = (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !tippt) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !ziel?.closest("[contenteditable]"));
      if (!los || !feld.current?.offsetParent) return;
      e.preventDefault();
      feld.current.focus();
      feld.current.select();
    };
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, []);

  useEffect(() => {
    if (!genug) return;
    const abbruch = new AbortController();
    const uhr = setTimeout(async () => {
      try {
        const r = await fetch("/api/verwaltung/suche", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: suche }), signal: abbruch.signal });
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

  const menue = useMemo(() => seitenSuchen(suche, seiten), [suche, seiten]);
  // Während die neue Antwort unterwegs ist, bleiben die alten Treffer stehen, sonst flackert die Liste bei jedem Buchstaben.
  const gruppen = useMemo(
    () => (genug ? [...antwort.gruppen, ...(menue.length ? [{ titel: "Seiten", treffer: menue }] : [])] : []) as SuchGruppe[],
    [antwort, menue, genug],
  );
  const eintraege = useMemo(() => gruppen.flatMap((g) => [...g.treffer, ...(g.alle ? [{ href: g.alle, titel: "Alle anzeigen", zusatz: undefined }] : [])]), [gruppen]);
  const laedt = useDeferredValue(genug && antwort.q !== suche);
  const gewaehlt = Math.min(aktiv, Math.max(0, eintraege.length - 1));
  const zeigen = offen && genug;

  useEffect(() => {
    if (zeigen) document.getElementById(`${listeId}-${gewaehlt}`)?.scrollIntoView({ block: "nearest" });
  }, [gewaehlt, zeigen, listeId]);

  const oeffnen = (href: string | undefined, neuerTab = false) => {
    if (!href) return;
    if (neuerTab) return void window.open(href, "_blank", "noopener");
    setOffen(false);
    setQ("");
    feld.current?.blur();
    router.push(href);
  };

  // Laufende Nummer über alle Gruppen, für Pfeiltasten und Markierung
  const ab = gruppen.map((_, i) => gruppen.slice(0, i).reduce((s, g) => s + g.treffer.length + (g.alle ? 1 : 0), 0));
  const zeile = (nr: number, href: string, titel: string, zusatz: string | undefined, name: string) => (
    <li key={`${name}-${href}`} id={`${listeId}-${nr}`} role="option" aria-selected={nr === gewaehlt}>
      <button
        type="button"
        tabIndex={-1}
        // Der Text ist ein Datensatz (Kunde, Kennzeichen): In die App-Nutzung geht nur die Art des Treffers.
        data-nutzung={`Suche: ${name}`}
        onMouseDown={(e) => e.preventDefault()}
        onMouseMove={() => setAktiv(nr)}
        onClick={(e) => oeffnen(href, e.metaKey || e.ctrlKey)}
        className={`flex w-full items-baseline gap-3 px-4 py-2 text-left text-[0.9375rem] ${nr === gewaehlt ? "bg-boden" : ""}`}
      >
        <span className="min-w-0 shrink-0 truncate font-semibold [max-width:60%]">{titel}</span>
        {zusatz ? <span className="min-w-0 flex-1 truncate text-grau">{zusatz}</span> : null}
      </button>
    </li>
  );

  return (
    // Neben dem Menüknopf (bis lg) füllt die Suche die Zeile, damit sie rechts mit den Knöpfen und dem Inhalt darunter endet
    <div className="relative min-w-0 flex-1 lg:max-w-md">
      <Suchen className="pointer-events-none absolute left-3 top-[calc(50%-0.625rem)] size-5 text-grau" />
      <input
        ref={feld}
        type="search"
        name="suche"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAktiv(0);
          setOffen(true);
        }}
        onFocus={() => setOffen(true)}
        onBlur={() => setOffen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOffen(true);
            setAktiv(Math.max(0, Math.min(gewaehlt + (e.key === "ArrowDown" ? 1 : -1), eintraege.length - 1)));
          } else if (e.key === "Enter") {
            e.preventDefault();
            // Treffer gehören noch zum vorigen Wort: warten, statt den falschen Kunden zu öffnen
            if (!laedt && antwort.q === suche) oeffnen(eintraege[gewaehlt]?.href, e.metaKey || e.ctrlKey);
          } else if (e.key === "Escape") {
            if (q) setQ("");
            else feld.current?.blur();
            setOffen(false);
          }
        }}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Kunde, Kennzeichen, Rechnung suchen"
        aria-label="In der Verwaltung suchen"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listeId}
        aria-expanded={zeigen}
        aria-activedescendant={zeigen && eintraege.length ? `${listeId}-${gewaehlt}` : undefined}
        className="block h-(--knopf-h) w-full rounded bg-boden pl-11 pr-3 text-[0.9375rem] placeholder:text-grau focus:outline-2 focus:outline-offset-0 focus:outline-grau"
      />
      {zeigen ? (
        <div className="hell aufklappen absolute inset-x-0 top-full z-40 mt-2 lg:right-auto lg:w-[36rem] overflow-hidden rounded-lg bg-weiss shadow-xl">
          {eintraege.length ? (
            <ul id={listeId} role="listbox" aria-label="Treffer" aria-busy={laedt} className="max-h-[70vh] overflow-y-auto py-1.5">
              {gruppen.map((g, i) => (
                <Fragment key={g.titel}>
                  <li role="presentation" className="px-4 pb-1 pt-3 text-sm text-grau">{g.titel}</li>
                  {g.treffer.map((t, j) => zeile(ab[i] + j, t.href, t.titel, t.zusatz, g.titel))}
                  {g.alle ? zeile(ab[i] + g.treffer.length, g.alle, "Alle anzeigen", undefined, `${g.titel}, alle`) : null}
                </Fragment>
              ))}
            </ul>
          ) : (
            <p id={listeId} role="status" className="px-3 py-3 text-sm text-grau">
              {laedt ? "Sucht …" : antwort.fehler ? "Die Suche antwortet gerade nicht. Bitte noch einmal versuchen." : `Nichts gefunden zu „${suche}“.`}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
