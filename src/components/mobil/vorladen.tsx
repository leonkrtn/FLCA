"use client";

import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { type Alter, alterBeimAbruf, ERNEUERN_MS, RUHE_NACH_MS, vorladeAdresse, vorladeListe, zuAlt } from "@/lib/vorladen";

/** Ganze Seite mit Daten statt nur bis zum Ladegerüst. Als Wert, der Typ von Next ist im Browser nicht zu haben. */
const GANZ = "full" as PrefetchKind;
/** Kurz warten, bis die Seite steht und das Scrollen ruht; die offene Seite geht vor */
const RUHIG_MS = 150;

/** Tage, Umschalter und Blättern im Kopf sowie die Tab-Leiste: viele Links, von denen man kaum einen nimmt */
const IM_KOPF = ".kopf-dunkel, nav[aria-label='Bereiche']";

const adressen = (auswahl: string) => [...document.querySelectorAll<HTMLAnchorElement>(auswahl)].filter((a) => !a.target && !a.hasAttribute("download"));

/** Ganz im Bild, also auch nicht hinter der Tab-Leiste */
function imBild(a: HTMLAnchorElement): boolean {
  const r = a.getBoundingClientRect();
  return r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
}

/**
 * Lädt in den Handy-Apps voraus, wohin man als Nächstes tippt, damit die Seite beim Tippen schon da ist (Regeln in
 * `src/lib/vorladen.ts`). Steht einmal im Layout:
 *
 * - Tabs, „zurück“ und die ersten sichtbaren Ziele, sobald die Seite steht, und neu, wenn sie zu alt sind oder eine
 *   Aktion den Zwischenspeicher geleert hat
 * - alles andere (auch Tage und Umschalter im Kopf), sobald der Finger es berührt: Bis er loslässt, vergehen rund 100 ms
 *
 * Sind die Daten einer geöffneten Seite älter als 10 s, steht sie trotzdem sofort da und holt im Hintergrund den neuen
 * Stand (`router.refresh`, Eingaben und Scrollposition bleiben).
 *
 * Der Server prüft bei jedem Vorladen Anmeldung und Rolle wie beim Öffnen. Zeigt die Datennutzung am Gerät „Daten
 * sparen“, bleibt nur das Laden beim Berühren.
 */
export function Vorladen() {
  const router = useRouter();
  const pfad = usePathname();
  const suche = useSearchParams().toString();
  const alter = useRef(new Map<string, Alter>());
  /** Immer die Fassung der offenen Seite: Der Router ruft auch zurück, was eine frühere Seite vorgeladen hat */
  const beiLeerung = useRef(() => {});

  useEffect(() => {
    const hier = location.pathname + location.search;
    const angekommen = Date.now();
    const offene = alterBeimAbruf(alter.current.get(hier), angekommen);
    alter.current.set(hier, { ...offene, besucht: angekommen });

    let uhr = 0;
    let bedient = Date.now();
    const sparen = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const planen = (ms: number) => {
      window.clearTimeout(uhr);
      uhr = window.setTimeout(alle, ms);
    };
    beiLeerung.current = () => {
      const jetzt = Date.now();
      alter.current.clear();
      alter.current.set(location.pathname + location.search, { stand: jetzt, besucht: jetzt });
      planen(RUHIG_MS);
    };
    const laden = (adresse: string) => {
      alter.current.set(adresse, alterBeimAbruf(alter.current.get(adresse), Date.now()));
      router.prefetch(adresse, { kind: GANZ, onInvalidate: () => beiLeerung.current() });
    };
    const alle = () => {
      if (sparen || document.visibilityState === "hidden" || Date.now() - bedient > RUHE_NACH_MS) return;
      // Erst die offene Seite: Solange ihr Gerüst steht, fehlen auch ihre Links
      if (document.querySelector(".skelett")) return planen(RUHIG_MS);
      const inhalt = adressen("a[href]").filter((a) => !a.closest(IM_KOPF) && imBild(a));
      const liste = vorladeListe(adressen("a[data-tab], a[data-zurueck]").map((a) => a.href), inhalt.map((a) => a.href), location.href);
      liste.forEach(laden);
      planen(ERNEUERN_MS);
    };
    const beruehrt = (e: Event) => {
      bedient = Date.now();
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      const adresse = a && !a.target && !a.hasAttribute("download") ? vorladeAdresse(a.href, location.href) : null;
      if (adresse) laden(adresse);
    };
    // Nach dem Scrollen stehen andere Ziele im Bild
    const gescrollt = () => {
      bedient = Date.now();
      planen(RUHIG_MS);
    };
    const sichtbar = () => {
      if (document.visibilityState === "hidden") return;
      bedient = Date.now();
      planen(RUHIG_MS);
    };
    planen(RUHIG_MS);
    // Der Router leert dabei alles, auch das schon Vorgeladene; `beiLeerung` lädt es neu
    if (zuAlt(offene, angekommen)) router.refresh();
    document.addEventListener("touchstart", beruehrt, { capture: true, passive: true });
    addEventListener("scroll", gescrollt, { passive: true });
    document.addEventListener("visibilitychange", sichtbar);
    return () => {
      window.clearTimeout(uhr);
      document.removeEventListener("touchstart", beruehrt, true);
      removeEventListener("scroll", gescrollt);
      document.removeEventListener("visibilitychange", sichtbar);
    };
  }, [router, pfad, suche]);
  return null;
}
