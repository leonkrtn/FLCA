"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** So lange fährt die iPhone-Tastatur aus dem Bild, erst danach stimmt die neue Fensterhöhe. */
const TASTATUR_MS = 350;

/** So lange muss die Seite stillstehen, bevor sie einen Sprung verträgt. */
const RUHE_MS = 200;

const istEingabe = (el: Element | null) => el instanceof HTMLElement && (el.matches("input, textarea, select") || el.isContentEditable);

/** Höchstens so oft wird mitten im Scrollen korrigiert, falls iOS das Fenster trotz Sprung verrutscht meldet. */
const ERNEUT_MS = 1000;

/** Hängt das sichtbare Fenster noch da, wohin die Tastatur es geschoben hat? Dann wandert die Tab-Leiste beim Scrollen mit. */
function verrutscht(): boolean {
  const v = window.visualViewport;
  return v !== null && Math.abs(v.scale - 1) < 0.01 && v.offsetTop > 1 && !istEingabe(document.activeElement);
}

/**
 * Einen Pixel daneben und im nächsten Bild zurück; einen Sprung an dieselbe Stelle lässt WebKit aus. Am Seitenende geht
 * es nach oben statt nach unten, und eine Seite, die ganz auf den Bildschirm passt, wird dafür kurz zwei Pixel höher:
 * Sonst bewegte sich dort nichts, und die Leiste blieb verrutscht.
 */
function stelleNeuSetzen() {
  // Springt der Fokus nur ins nächste Feld, bleibt die Tastatur offen: dann nichts tun.
  if (istEingabe(document.activeElement)) return;
  const { scrollX: x, scrollY: y } = window;
  const { documentElement: seite, body } = document;
  const kurz = seite.scrollHeight - window.innerHeight < 1;
  const vorher = body.style.minHeight;
  if (kurz) body.style.minHeight = `${window.innerHeight + 2}px`;
  window.scrollTo(x, y + 1);
  if (window.scrollY <= y) window.scrollTo(x, y - 1);
  const daneben = window.scrollY;
  requestAnimationFrame(() => {
    // Hat inzwischen jemand weitergescrollt, gilt dessen Stelle
    if (Math.abs(window.scrollY - daneben) < 1) window.scrollTo(x, y);
    if (kurz) body.style.minHeight = vorher;
  });
}

/**
 * iOS 26 rechnet das Fenster nicht neu, wenn die Tastatur zugeht (vor allem, wenn dabei die Seite wechselt, etwa
 * nach dem Speichern per `redirect`). Alles mit `fixed bottom-0` bleibt dann über der alten Tastaturkante stehen,
 * die Tab-Leiste schwebt mitten auf der Seite. Zwei Gegenmittel:
 * - Beim Absenden verlässt das Feld den Fokus. Die Tastatur ist dann schon zu, bevor die nächste Seite kommt.
 * - Nach dem Schließen der Tastatur und nach jedem Seitenwechsel ein Sprung an die Stelle, an der man schon steht.
 *   Das zwingt WebKit, das Fenster neu zu vermessen; zu sehen ist davon nichts.
 *
 * Ist das Fenster nachweislich verrutscht (`verrutscht`), kommt der Sprung sofort, auch beim Scrollen: Dann wandert die
 * Tab-Leiste gerade mit. Sonst wartet er, bis niemand mehr scrollt: Mitten im Schwung hielte er die Seite an. Das träfe jeden, der gleich
 * nach einem Seitenwechsel losscrollt, und in Safari jedes Scrollen, denn auch das Einfahren der Adressleiste ändert
 * die Fensterhöhe.
 */
export function NachTastatur() {
  const pfad = usePathname();
  const vermessen = useRef(() => {});

  useEffect(() => {
    let warten: number | undefined;
    let gescrollt = 0;
    let korrigiert = 0;
    const scrollt = () => {
      gescrollt = Date.now();
      if (gescrollt - korrigiert < ERNEUT_MS || !verrutscht()) return;
      korrigiert = gescrollt;
      stelleNeuSetzen();
    };
    const setzen = () => {
      if (Date.now() - gescrollt < RUHE_MS && !verrutscht()) warten = window.setTimeout(setzen, RUHE_MS);
      else stelleNeuSetzen();
    };
    const neuVermessen = () => {
      clearTimeout(warten);
      warten = window.setTimeout(setzen, TASTATUR_MS);
    };
    vermessen.current = neuVermessen;
    const absenden = () => {
      if (istEingabe(document.activeElement)) (document.activeElement as HTMLElement).blur();
    };
    let hoehe = window.visualViewport?.height ?? 0;
    const groesse = () => {
      const neu = window.visualViewport?.height ?? 0;
      // Nur wenn das sichtbare Fenster wächst (Tastatur geht zu), nicht beim Aufgehen oder Zoomen nach innen.
      if (neu > hoehe) neuVermessen();
      hoehe = neu;
    };
    // Erfassungsphase: läuft vor Reacts eigener Behandlung des Formulars, also vor der Aktion und vor einem redirect.
    document.addEventListener("submit", absenden, true);
    document.addEventListener("focusout", neuVermessen);
    // Beim Zurückkehren in die App stellt iOS manchmal den Stand mit offener Tastatur wieder her
    const sichtbar = () => {
      if (document.visibilityState === "visible") neuVermessen();
    };
    document.addEventListener("visibilitychange", sichtbar);
    window.visualViewport?.addEventListener("resize", groesse);
    addEventListener("scroll", scrollt, { passive: true });
    return () => {
      clearTimeout(warten);
      removeEventListener("scroll", scrollt);
      document.removeEventListener("submit", absenden, true);
      document.removeEventListener("focusout", neuVermessen);
      document.removeEventListener("visibilitychange", sichtbar);
      window.visualViewport?.removeEventListener("resize", groesse);
    };
  }, []);

  // Nach einem Seitenwechsel mit noch offener Tastatur (redirect nach dem Speichern) ebenfalls neu vermessen.
  useEffect(() => vermessen.current(), [pfad]);

  return null;
}
