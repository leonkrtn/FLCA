"use client";

import { Links } from "@/components/icons";
import Link from "@/components/ort-link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { nachLoeschen, verlaufLesen, verlaufWeiter, zurueckZiel } from "@/lib/herkunft";

/**
 * „← zurück“ führt dorthin, wo man herkam. Der Weg steht je Tab im sessionStorage statt in der Adresse: Sonst müsste
 * jeder Link ihn weiterreichen, und nach dem Speichern wäre er weg.
 */
const SCHLUESSEL = "app-verlauf";
const hoerer = new Set<() => void>();
/** Zuletzt angetippter Link: Ob man über ihn ankam oder durch eine Weiterleitung, sieht man der neuen Seite nicht an. */
let getippt: { pfad: string; art: "link" | "zurueck" } | null = null;
/** Wie man auf die Seite kam, die gerade offen ist */
let zuletzt: "link" | "zurueck" | null = null;

/** Über einen Link oder Tab hierher, nicht über „zurück“ oder die Wischgeste? Gilt schon beim ersten Zeichnen der Seite. */
export const ueberLinkGekommen = () => (getippt?.art ?? zuletzt) === "link";

function lesen(): string | null {
  try {
    return sessionStorage.getItem(SCHLUESSEL);
  } catch {
    // Privates Fenster oder gesperrter Speicher: dann eben der Standard
    return null;
  }
}

function schreiben(verlauf: string[]) {
  try {
    sessionStorage.setItem(SCHLUESSEL, JSON.stringify(verlauf));
  } catch {
    // ohne Speicher kein Merken, die Seite funktioniert trotzdem
  }
  hoerer.forEach((f) => f());
}

function abonnieren(f: () => void) {
  hoerer.add(f);
  return () => void hoerer.delete(f);
}

function useVerlauf(): string[] {
  const roh = useSyncExternalStore(abonnieren, lesen, () => null);
  return useMemo(() => verlaufLesen(roh), [roh]);
}

/** Steht einmal im Layout von `/app` und `/team` und vermerkt jede Seite, auf der man ankommt. */
export function VerlaufMerken() {
  const pfad = usePathname();
  const suche = useSearchParams().toString();
  useEffect(() => {
    zuletzt = getippt?.pfad === pfad ? getippt.art : null;
    schreiben(verlaufWeiter(verlaufLesen(lesen()), suche ? `${pfad}?${suche}` : pfad, zuletzt));
    getippt = null;
  }, [pfad, suche]);
  useEffect(() => {
    // In der Capture-Phase, damit auch Links zählen, die den Klick selbst behandeln
    const beimKlick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (!a) return;
      // Ein Tab der Leiste ist ein neuer Anfang: „zurück“ soll nicht in den Bereich davor führen
      if (a.dataset.tab !== undefined) schreiben(verlaufWeiter([], a.pathname, null));
      getippt = { pfad: a.pathname, art: a.dataset.zurueck !== undefined ? "zurueck" : "link" };
    };
    document.addEventListener("click", beimKlick, true);
    return () => document.removeEventListener("click", beimKlick, true);
  }, []);
  return null;
}

export function ZurueckLink({ standard }: { standard: string }) {
  const pfad = usePathname();
  return (
    <Link href={zurueckZiel(useVerlauf(), pfad, standard)} data-zurueck="" aria-label="zurück" className="knopf knopf-rahmen knopf-zeichen">
      <Links />
    </Link>
  );
}

/** Verstecktes Feld für „löschen“: Danach geht es auf die Seite zurück, von der man kam. */
export function HerkunftFeld() {
  const pfad = usePathname();
  return <input type="hidden" name="herkunft" value={nachLoeschen(useVerlauf(), pfad) ?? ""} />;
}
