"use client";

import Link from "@/components/ort-link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { zurueckZiel } from "@/lib/herkunft";

/**
 * „← zurück“ dorthin, wo man herkam (Anfragen, ein anderer Tag, Suche, Team), statt immer zu „Heute“. Die Listen
 * merken sich je Tab (sessionStorage) statt in der Adresse: Die Herkunft hielte sonst nur bis zur nächsten
 * Unterseite (Auftrag, Rechnung), und jeder Link müsste sie weiterreichen.
 */
const LISTE = "app-herkunft";
/** Seite, die aus der Liste heraus geöffnet wurde (siehe `direkt`) */
const ZIEL = "app-herkunft-ziel";

function lesen(schluessel: string): string | null {
  try {
    return sessionStorage.getItem(schluessel);
  } catch {
    // Privates Fenster oder gesperrter Speicher: dann eben der Standard
    return null;
  }
}

/** Merkt sich die Liste, aus der es weitergeht, und welche Seite sie öffnet. */
export function herkunftMerken(liste: string, ziel = "") {
  try {
    sessionStorage.setItem(LISTE, liste);
    sessionStorage.setItem(ZIEL, ziel);
  } catch {
    // ohne Speicher kein Merken, die Seite funktioniert trotzdem
  }
}

// Geändert wird die Herkunft nur auf den Listen, wo kein „zurück“ steht, das darauf hören müsste.
const nichts = () => () => {};

/**
 * Steht auf den Listen und merkt sich, welche zuletzt offen war, und beim Tippen auf einen Link, wohin es geht.
 * In der Capture-Phase, damit die Suche ihren eigenen Eintrag danach setzen kann.
 */
export function HerkunftMerken({ href }: { href: string }) {
  useEffect(() => {
    herkunftMerken(href);
    const beimKlick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (a?.pathname) herkunftMerken(href, a.pathname);
    };
    document.addEventListener("click", beimKlick, true);
    return () => document.removeEventListener("click", beimKlick, true);
  }, [href]);
  return null;
}

/**
 * `direkt`: Die Seite gehört eigentlich woandershin (eine Rechnung zu ihrem Termin). Zur Liste geht es nur, wenn die
 * Liste genau diese Seite geöffnet hat; wer über den Termin kam, will auch zum Termin zurück.
 */
export function ZurueckLink({ standard, direkt = false }: { standard: string; direkt?: boolean }) {
  const pfad = usePathname();
  const liste = useSyncExternalStore(nichts, () => lesen(LISTE), () => null);
  const ziel = useSyncExternalStore(nichts, () => lesen(ZIEL), () => null);
  return (
    <Link href={direkt && ziel !== pfad ? standard : zurueckZiel(liste, standard)} className="mb-1 inline-block text-sm text-grau">
      ← zurück
    </Link>
  );
}

/** Verstecktes Feld für „Termin löschen“: Danach geht es in dieselbe Liste zurück. */
export function HerkunftFeld() {
  return <input type="hidden" name="herkunft" value={zurueckZiel(useSyncExternalStore(nichts, () => lesen(LISTE), () => null), "/app")} />;
}
