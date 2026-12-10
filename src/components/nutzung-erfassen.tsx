"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { breiteStufe, NUTZUNG_COOKIE, type NutzungRoh, pfadNormalisieren, textBereinigen, zeigtAufDatensatz } from "@/lib/nutzung/regeln";

/**
 * Erfasst, wie Verwaltung, Werkstatt-App und Team-App bedient werden (Einstellungen → App-Nutzung): Seiten mit
 * Ladezeit und sichtbarer Zeit, Klicks auf Knöpfe, Links und Reiter, wiederholtes Tippen ins Leere, das erste
 * angetippte Feld eines Formulars und Programmfehler im Browser. Nie Eingaben, nie Inhalte von Listen und Tabellen.
 *
 * Steht in jedem der drei Layouts. Der Zustand liegt im Modul statt in der Komponente, weil ein Wechsel zwischen
 * den Apps (Werkstatt-App → Verwaltung) das Layout austauscht, der Besuch aber weiterläuft.
 */
export function NutzungErfassen() {
  // useSearchParams braucht eine Suspense-Grenze, sonst wartet das ganze Layout darauf.
  return (
    <Suspense fallback={null}>
      <Erfassung />
    </Suspense>
  );
}

type Aufruf = { id: string; pfad: string; sichtbarSeit: number | null; sichtbar: number; felder: Set<string> };

const SENDEN_ALLE_MS = 15_000;
const PAKET = 50;

const schlange: NutzungRoh[] = [];
let aktuell: Aufruf | null = null;
let ersterAufruf = true;
/** Beginn eines Seitenwechsels (Link, Formular, Zurück), für die Ladezeit bis zur neuen Seite */
let wechselSeit: number | null = null;
let letzterLeerKlick: { el: Element; zeit: number; anzahl: number } | null = null;
let angemeldet = 0;

function kennung(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Je Tab bzw. je Start der Web-App eine eigene Sitzung. */
function sitzung(): string {
  try {
    let s = sessionStorage.getItem("nutzung-sitzung");
    if (!s) sessionStorage.setItem("nutzung-sitzung", (s = kennung()));
    return s;
  } catch {
    // Privater Modus ohne Speicher: dann eine Sitzung je geladener Seite.
    return (window as unknown as { __nutzungSitzung?: string }).__nutzungSitzung ??= kennung();
  }
}

function merken(e: Pick<NutzungRoh, "art"> & Partial<Pick<NutzungRoh, "ziel" | "dauer_ms" | "daten">>) {
  if (!aktuell) return;
  schlange.push({ am: Date.now(), sitzung: sitzung(), aufruf: aktuell.id, pfad: aktuell.pfad, ...e });
  if (schlange.length >= PAKET) senden();
}

function senden() {
  for (let i = 0; i < 4 && schlange.length; i++) {
    // Den Bereich (Verwaltung, Werkstatt-App, Team-App) liest der Server aus dem Pfad jedes Ereignisses.
    const paket = JSON.stringify({ ereignisse: schlange.splice(0, PAKET) });
    const blob = new Blob([paket], { type: "application/json" });
    // sendBeacon kommt auch noch an, wenn die App gerade in den Hintergrund geht
    if (!navigator.sendBeacon?.("/api/nutzung", blob)) {
      void fetch("/api/nutzung", { method: "POST", body: paket, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => undefined);
    }
  }
}

/** Sichtbare Zeit seit dem letzten Stand abschließen und als „verlassen“ melden. */
function sichtbareZeitMelden() {
  if (!aktuell) return;
  if (aktuell.sichtbarSeit !== null) {
    aktuell.sichtbar += Date.now() - aktuell.sichtbarSeit;
    aktuell.sichtbarSeit = null;
  }
  if (aktuell.sichtbar > 0) merken({ art: "verlassen", dauer_ms: aktuell.sichtbar, daten: { scroll: scrollAnteil() } });
  aktuell.sichtbar = 0;
}

function scrollAnteil(): number {
  const h = document.documentElement.scrollHeight - window.innerHeight;
  return h > 0 ? Math.round((window.scrollY / h) * 100) / 100 : 1;
}

function installiert(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

const INTERAKTIV =
  'a[href],button,summary,[role="button"],[role="tab"],[role="link"],[role="menuitem"],[role="switch"],input[type="checkbox"],input[type="radio"],input[type="submit"],select';

/** Abschnitt, in dem etwas steht: Überschrift h2/h3 der Karte (fester Text wie „Fahrzeuge“, nie der Seitentitel, der oft ein Kundenname ist). */
function abschnitt(el: Element): string {
  const h = el.closest("section,article,fieldset,dialog,[role=dialog]")?.querySelector("h2,h3,legend");
  return textBereinigen(h?.textContent, 40);
}

/** Spaltenkopf einer Tabellenzelle („Betrag“), statt des Inhalts der Zelle. */
function spalte(el: Element): string {
  const td = el.closest("td,th");
  const tabelle = td?.closest("table");
  if (!td || !tabelle) return "";
  const index = Array.from(td.parentElement?.children ?? []).indexOf(td);
  return textBereinigen(tabelle.querySelector("thead tr")?.children[index]?.textContent, 30);
}

function ort(el: Element): string {
  if (el.closest("nav")) return "menü";
  if (el.closest("dialog,[role=dialog]")) return "dialog";
  if (el.closest("header")) return "kopf";
  return "";
}

/**
 * „knopf: Speichern“, „link (menü): Kunden → /admin/kunden“. In Listen und Tabellen bleibt der Text weg, denn dort
 * steht fast immer ein Datensatz (Kundenname, Kennzeichen); ebenso bei Links auf einen Datensatz.
 */
function beschreiben(el: Element): string {
  const art =
    el.tagName === "A" || el.getAttribute("role") === "link"
      ? "link"
      : el.tagName === "SUMMARY"
        ? "aufklappen"
        : el.getAttribute("role") === "tab"
          ? "reiter"
          : el.matches('input[type="checkbox"],input[type="radio"],[role="switch"]')
            ? "schalter"
            : el.tagName === "SELECT"
              ? "auswahl"
              : "knopf";
  const wo = ort(el);
  const inZeile = !wo && Boolean(el.closest("li,tr,[role=option],[role=row]"));
  const href = el instanceof HTMLAnchorElement ? el.href : "";
  let ziel = "";
  if (href) {
    const url = new URL(href, location.href);
    ziel = url.origin === location.origin ? pfadNormalisieren(url.pathname + url.search) : url.protocol === "tel:" || url.protocol === "mailto:" ? url.protocol.slice(0, -1) : "extern";
  }
  const eigen = el.getAttribute("data-nutzung") ?? el.getAttribute("aria-label") ?? el.getAttribute("title");
  const sichtbar =
    el instanceof HTMLInputElement || el instanceof HTMLSelectElement
      ? (el.labels?.[0]?.textContent ?? el.name)
      : (el as HTMLElement).innerText?.split("\n").find((z) => z.trim());
  const ohneText = !eigen && (inZeile || (ziel && zeigtAufDatensatz(ziel)));
  const text = ohneText ? "" : textBereinigen(eigen ?? sichtbar, 60);
  const kopf = `${art}${wo ? ` (${wo})` : inZeile ? " (zeile)" : ""}${text ? `: ${text}` : ""}`;
  return ziel ? `${kopf} → ${ziel}` : kopf;
}

function feldName(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  return el.name || el.id || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.tagName.toLowerCase();
}

function anmelden() {
  const klick = (ev: MouseEvent) => {
    const ziel = ev.target instanceof Element ? ev.target : null;
    if (!ziel || !aktuell) return;
    const el = ziel.closest(INTERAKTIV);
    if (el) {
      letzterLeerKlick = null;
      const daten: Record<string, string> = {};
      const ab = abschnitt(el);
      if (ab) daten.abschnitt = ab;
      merken({ art: "klick", ziel: beschreiben(el), daten });
      // Ab hier läuft die Ladezeit, falls der Klick eine neue Seite öffnet
      if (el instanceof HTMLAnchorElement || el.matches('button[type="submit"],button:not([type]),input[type="submit"]')) wechselSeit = performance.now();
      return;
    }
    // Zweimal kurz hintereinander auf dieselbe Stelle, die nicht reagiert: Dort erwartet jemand einen Knopf.
    const jetzt = Date.now();
    if (letzterLeerKlick && letzterLeerKlick.el === ziel && jetzt - letzterLeerKlick.zeit < 1500) {
      letzterLeerKlick.anzahl++;
      letzterLeerKlick.zeit = jetzt;
      if (letzterLeerKlick.anzahl === 2) {
        const sp = spalte(ziel);
        const ab = abschnitt(ziel);
        merken({ art: "tot", ziel: `${ziel.tagName.toLowerCase()}${sp ? ` Spalte ${sp}` : ""}${ab ? ` in ${ab}` : ""}` });
      }
    } else letzterLeerKlick = { el: ziel, zeit: jetzt, anzahl: 1 };
  };
  const fokus = (ev: FocusEvent) => {
    const el = ev.target;
    if (!aktuell) return;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    if (el instanceof HTMLInputElement && ["checkbox", "radio", "submit", "button", "hidden", "reset", "file"].includes(el.type)) return;
    // Je Formular und Seitenaufruf nur das erste Feld: Daran sieht man, was begonnen und nicht abgeschickt wurde.
    const formular = el.form?.getAttribute("action") ?? el.form?.id ?? (el.form ? `formular-${Array.from(document.forms).indexOf(el.form)}` : "ohne");
    if (aktuell.felder.has(formular)) return;
    aktuell.felder.add(formular);
    merken({ art: "eingabe", ziel: feldName(el) });
  };
  const fehler = (ev: ErrorEvent) => merken({ art: "fehler", ziel: textBereinigen(ev.message || "Unbekannter Fehler", 160) });
  const abgelehnt = (ev: PromiseRejectionEvent) => {
    const r = ev.reason as { message?: string } | string | undefined;
    merken({ art: "fehler", ziel: textBereinigen(`Promise: ${typeof r === "string" ? r : (r?.message ?? "abgelehnt")}`, 160) });
  };
  const sichtbarkeit = () => {
    if (!aktuell) return;
    if (document.visibilityState === "hidden") {
      sichtbareZeitMelden();
      senden();
    } else aktuell.sichtbarSeit = Date.now();
  };
  const zurueck = () => (wechselSeit = performance.now());
  const takt = window.setInterval(senden, SENDEN_ALLE_MS);
  document.addEventListener("click", klick, { capture: true, passive: true });
  document.addEventListener("focusin", fokus);
  document.addEventListener("visibilitychange", sichtbarkeit);
  window.addEventListener("pagehide", senden);
  window.addEventListener("popstate", zurueck);
  window.addEventListener("error", fehler);
  window.addEventListener("unhandledrejection", abgelehnt);
  return () => {
    window.clearInterval(takt);
    document.removeEventListener("click", klick, { capture: true });
    document.removeEventListener("focusin", fokus);
    document.removeEventListener("visibilitychange", sichtbarkeit);
    window.removeEventListener("pagehide", senden);
    window.removeEventListener("popstate", zurueck);
    window.removeEventListener("error", fehler);
    window.removeEventListener("unhandledrejection", abgelehnt);
    senden();
  };
}

function Erfassung() {
  const pfadname = usePathname();
  const suche = useSearchParams().toString();

  // Ereignisse nur einmal je Fenster anmelden, auch wenn zwei Layouts kurz gleichzeitig stehen.
  useEffect(() => {
    if (angemeldet++ > 0) return () => void angemeldet--;
    const abmelden = anmelden();
    return () => {
      angemeldet--;
      abmelden();
    };
  }, []);

  useEffect(() => {
    const pfad = pfadNormalisieren(suche ? `${pfadname}?${suche}` : pfadname);
    if (aktuell?.pfad === pfad) return;
    const von = aktuell?.pfad ?? null;
    sichtbareZeitMelden();
    aktuell = { id: kennung(), pfad, sichtbarSeit: document.visibilityState === "visible" ? Date.now() : null, sichtbar: 0, felder: new Set() };
    // Server Actions ordnen sich über dieses Cookie dem Seitenaufruf zu (`aktionErfassen`)
    document.cookie = `${NUTZUNG_COOKIE}=${sitzung()}.${aktuell.id}; path=/; SameSite=Lax`;
    // Erste Seite: Zeit seit dem Laden der Adresse bis die Seite bedienbar ist. Danach: seit Klick oder Zurück.
    const laden = ersterAufruf ? performance.now() : wechselSeit !== null ? performance.now() - wechselSeit : null;
    merken({
      art: "seite",
      daten: {
        von,
        ...(laden !== null ? { laden_ms: Math.round(laden) } : {}),
        breite: breiteStufe(window.innerWidth),
        installiert: installiert(),
        erste: ersterAufruf,
      },
    });
    ersterAufruf = false;
    wechselSeit = null;
  }, [pfadname, suche]);

  return null;
}
