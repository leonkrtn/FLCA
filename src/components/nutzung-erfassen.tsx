"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { breiteStufe, feldnameBereinigen, LADEN_HOECHSTENS_MS, NUTZUNG_COOKIE, type NutzungRoh, pfadNormalisieren, TEXTFELD, textBereinigen, zeigtAufDatensatz } from "@/lib/nutzung/regeln";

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

type Aufruf = {
  id: string;
  pfad: string;
  sichtbarSeit: number | null;
  sichtbar: number;
  /** Zeit ohne Bedienung, die aus der sichtbaren Zeit herausgerechnet wurde */
  leerlauf: number;
  /** Formulare (bzw. Felder ohne Formular), deren erstes Feld schon gemeldet ist */
  felder: WeakSet<Element>;
};

/** Ein Seitenwechsel: wodurch und wann, für die Ladezeit bis zur neuen Seite. */
type Wechsel = { seit: number; durch: "link" | "knopf" | "formular" | "zurueck" };

/** Die Seite steht, das Gerüst (`loading.tsx`) aber noch: Das Ereignis wartet, bis sie bedienbar ist. */
type Ausstehend = { ereignis: NutzungRoh; seit: number; beobachter: MutationObserver; abbruch: number };

const SENDEN_ALLE_MS = 15_000;
const PAKET = 50;
/** Ein Klick, auf den nach so langer Zeit noch kein Seitenwechsel folgt, hat keinen ausgelöst. */
const WECHSEL_GILT_MS = 30_000;
/**
 * So lange ohne Tippen, Tasten oder Scrollen heißt: Niemand schaut hin (Tab am Rechner offen gelassen). Die Zeit
 * danach zählt nicht als Verweildauer, bis auf LESEZEIT_MS nach der letzten Bedienung.
 */
const LEERLAUF_MS = 3 * 60_000;
const LESEZEIT_MS = 60_000;
/** Das Gerüst einer ladenden Seite (`S` aus `src/components/skelett.tsx`, in jedem `loading.tsx`) */
const GERUEST = ".skelett";

const schlange: NutzungRoh[] = [];
let aktuell: Aufruf | null = null;
let ersterAufruf = true;
let wechsel: Wechsel | null = null;
let ausstehend: Ausstehend | null = null;
let letzteBedienung = Date.now();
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
    // `gesendet` gleicht die Uhr des Geräts mit der des Servers ab (Server Actions tragen Serverzeit).
    const paket = JSON.stringify({ gesendet: Date.now(), ereignisse: schlange.splice(0, PAKET) });
    const blob = new Blob([paket], { type: "application/json" });
    // sendBeacon kommt auch noch an, wenn die App gerade in den Hintergrund geht
    if (!navigator.sendBeacon?.("/api/nutzung", blob)) {
      void fetch("/api/nutzung", { method: "POST", body: paket, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => undefined);
    }
  }
}

/**
 * Sichtbare Zeit bis `bis` dem Aufruf zuschlagen. Lag die letzte Bedienung länger als LEERLAUF_MS zurück, zählt nur
 * die Zeit bis kurz danach: Ein am Rechner offen gelassener Tab ist keine Stunde Arbeit auf dieser Seite.
 */
function sichtbareZeitAbschliessen(bis = Date.now()) {
  if (!aktuell || aktuell.sichtbarSeit === null) return;
  const von = aktuell.sichtbarSeit;
  const ende = bis - letzteBedienung > LEERLAUF_MS ? Math.max(von, Math.min(bis, letzteBedienung + LESEZEIT_MS)) : bis;
  aktuell.sichtbar += ende - von;
  aktuell.leerlauf += bis - ende;
  aktuell.sichtbarSeit = null;
}

/** Sichtbare Zeit seit dem letzten Stand abschließen und als „verlassen“ melden. */
function sichtbareZeitMelden() {
  if (!aktuell) return;
  sichtbareZeitAbschliessen();
  if (aktuell.sichtbar > 0) {
    const daten: NutzungRoh["daten"] = { scroll: scrollAnteil() };
    if (aktuell.leerlauf > 0) daten.leerlauf_ms = aktuell.leerlauf;
    merken({ art: "verlassen", dauer_ms: aktuell.sichtbar, daten });
  }
  aktuell.sichtbar = 0;
  aktuell.leerlauf = 0;
}

/** Tippen, Tasten, Scrollen: Nach langem Leerlauf beginnt hier ein neues sichtbares Stück. */
function bedient() {
  const jetzt = Date.now();
  if (aktuell && aktuell.sichtbarSeit !== null && jetzt - letzteBedienung > LEERLAUF_MS) {
    sichtbareZeitAbschliessen(jetzt);
    aktuell.sichtbarSeit = jetzt;
  }
  letzteBedienung = jetzt;
}

/** Läuft noch ein Seitenwechsel? Klicks, auf die keiner folgte, verfallen. */
function laufenderWechsel(): Wechsel | null {
  return wechsel && performance.now() - wechsel.seit < WECHSEL_GILT_MS ? wechsel : null;
}

/** Ab jetzt läuft die Ladezeit. Ein späterer Auslöser (Rückfrage beantwortet, Formular abgeschickt) ersetzt den früheren. */
function wechselBeginnt(durch: Wechsel["durch"]) {
  wechsel = { seit: performance.now(), durch };
}

/** Steht noch das Gerüst einer ladenden Seite? */
function geruestSichtbar(): boolean {
  return document.querySelector(GERUEST) !== null;
}

/**
 * Das wartende Seiten-Ereignis abschließen: fertig (Gerüst weg) mit `laden_ms`, sonst als `nicht_fertig` (vorher
 * weitergetippt, App verlassen oder zu lange gewartet), mit der Zeit, die bis dahin gewartet wurde.
 */
function seiteAbschliessen(fertig: boolean) {
  const a = ausstehend;
  if (!a) return;
  ausstehend = null;
  a.beobachter.disconnect();
  window.clearTimeout(a.abbruch);
  const ms = Math.round(performance.now() - a.seit);
  // Hält das iPhone die App im Hintergrund an, feuern Beobachter und Timer erst beim Zurückkehren, manchmal der
  // Beobachter zuerst: Dann stünden 30 Minuten als Ladezeit da.
  const geschafft = fertig && ms <= LADEN_HOECHSTENS_MS;
  a.ereignis.daten = { ...a.ereignis.daten, ...(geschafft ? { laden_ms: ms } : { nicht_fertig: true, gewartet_ms: ms }) };
  schlange.push(a.ereignis);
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

const BEHAELTER = "section,article,fieldset,dialog,[role=dialog]";

/**
 * Abschnitt, in dem etwas steht: die nächste Überschrift h2/h3/legend davor, deren Block das Element enthält
 * (fester Text wie „Fahrzeuge“, nie der Seitentitel, der oft ein Kundenname ist). Nicht einfach die erste
 * Überschrift der Karte, sonst gilt „Termin eintragen“ unter der Leistungswahl als Teil von „Leistungen“.
 */
function abschnitt(el: Element): string {
  for (let b = el.closest(BEHAELTER); b; b = b.parentElement?.closest(BEHAELTER) ?? null) {
    const davor = [...b.querySelectorAll("h2,h3,legend")].filter(
      (h) => h.parentElement?.contains(el) && (h.contains(el) || h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
    );
    const h = davor.at(-1);
    if (h) return textBereinigen(ersteZeile(h), 40);
  }
  return "";
}

/**
 * Erste sichtbare Zeile eines Elements. `innerText` trennt Blöcke und Flex-Teile durch Zeilenumbrüche, `textContent`
 * klebt sie zusammen („Radwechsel30 Min.“); die erste Zeile ist der Name, darunter steht meist Nebensache.
 */
function ersteZeile(el: Element | null | undefined): string {
  if (!el) return "";
  const text = el instanceof HTMLElement ? el.innerText : el.textContent;
  return (text ?? "").split("\n").find((z) => z.trim()) ?? "";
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
      : el.tagName === "SUMMARY" || el.hasAttribute("aria-expanded")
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
  // Nur `data-nutzung` ist ein fester Name. aria-label und title tragen in Listen oft den Datensatz („Max Müller anrufen“)
  // und gelten deshalb wie der sichtbare Text: in Zeilen und bei Links auf Datensätze nicht.
  const fest = el.getAttribute("data-nutzung");
  const beschriftung = el.getAttribute("aria-label") ?? el.getAttribute("title");
  const sichtbar = el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? ersteZeile(el.labels?.[0]) || el.name : ersteZeile(el);
  const ohneText = !fest && (inZeile || (ziel && zeigtAufDatensatz(ziel)));
  const text = ohneText ? "" : textBereinigen(fest ?? beschriftung ?? sichtbar, 60);
  const kopf = `${art}${wo ? ` (${wo})` : inZeile ? " (zeile)" : ""}${text ? `: ${text}` : ""}`;
  return ziel ? `${kopf} → ${ziel}` : kopf;
}

/** Was als Bedienung zählt (für den Leerlauf); Mausbewegungen nicht, die passieren auch beim Vorbeigehen. */
const BEDIENUNG = ["pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;

function feldName(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  return feldnameBereinigen(el.name || el.id || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.tagName.toLowerCase());
}

function anmelden() {
  const klick = (ev: MouseEvent) => {
    const ziel = ev.target instanceof Element ? ev.target : null;
    if (!ziel || !aktuell) return;
    const el = ziel.closest(INTERAKTIV);
    if (el) {
      letzterLeerKlick = null;
      const daten: NutzungRoh["daten"] = {};
      const ab = abschnitt(el);
      if (ab) daten.abschnitt = ab;
      // Klicks in einem Formular (Schalter, Auswahl, Absenden) zählen als begonnen, auch ohne getipptes Feld
      if (el.tagName !== "A" && el.closest("form")) daten.formular = true;
      merken({ art: "klick", ziel: beschreiben(el), daten });
      // Ab hier läuft die Ladezeit, falls der Klick eine neue Seite öffnet. Nicht bei Links in einen neuen Tab.
      if (el instanceof HTMLAnchorElement) {
        if (!el.target && !el.hasAttribute("download") && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) wechselBeginnt("link");
      } else if (el.tagName === "BUTTON" || el.getAttribute("role") === "button") wechselBeginnt("knopf");
      return;
    }
    // Zweimal kurz hintereinander auf dieselbe Stelle, die nicht reagiert: Dort erwartet jemand einen Knopf.
    // Textfelder reagieren immer (Cursor, Wort markieren), auch wenn kein Knopf darin steckt, ebenso Flächen mit
    // eigenen Gesten (vergrößerbares Bild: Doppelklick zoomt).
    if (ziel.closest(TEXTFELD) || ziel.closest("[data-gesten]")) {
      letzterLeerKlick = null;
      return;
    }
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
    // Am Element selbst erkannt: Formulare mit Server Action tragen alle dieselbe `action`.
    const formular = el.form ?? el;
    if (aktuell.felder.has(formular)) return;
    aktuell.felder.add(formular);
    merken({ art: "eingabe", ziel: feldName(el), daten: el.form ? { formular: true } : {} });
  };
  const fehler = (ev: ErrorEvent) => merken({ art: "fehler", ziel: textBereinigen(ev.message || "Unbekannter Fehler", 160) });
  const abgelehnt = (ev: PromiseRejectionEvent) => {
    const r = ev.reason as { message?: string } | string | undefined;
    merken({ art: "fehler", ziel: textBereinigen(`Promise: ${typeof r === "string" ? r : (r?.message ?? "abgelehnt")}`, 160) });
  };
  const sichtbarkeit = () => {
    if (!aktuell) return;
    if (document.visibilityState === "hidden") {
      // Wer während des Ladens die App verlässt, wartet nicht mehr: Die Seite gilt als nicht fertig geworden.
      seiteAbschliessen(false);
      sichtbareZeitMelden();
      senden();
    } else {
      letzteBedienung = Date.now();
      aktuell.sichtbarSeit = Date.now();
    }
  };
  const verlassen = () => {
    seiteAbschliessen(false);
    senden();
  };
  const zurueck = () => wechselBeginnt("zurueck");
  // Abgeschickt wird erst nach einer Rückfrage im Formular (`bestaetigen`, „Als Kunde übernehmen?“): Die Ladezeit
  // läuft ab dem Absenden, nicht ab dem Klick, sonst zählt die Bedenkzeit als Wartezeit.
  const absenden = () => wechselBeginnt("formular");
  // Rückfragen mit window.confirm halten alles an. Danach beginnt die Ladezeit neu, und die Antwort wird gezählt
  // (wie oft wird abgebrochen?). Der Text der Frage bleibt weg, er nennt oft Kunden oder Uhrzeiten.
  const confirmVorher = window.confirm;
  window.confirm = function (frage?: string) {
    const ja = confirmVorher.call(window, frage);
    if (wechsel) wechsel.seit = performance.now();
    bedient();
    merken({ art: "klick", ziel: `rückfrage: ${ja ? "ja" : "abgebrochen"}` });
    return ja;
  };
  const takt = window.setInterval(senden, SENDEN_ALLE_MS);
  document.addEventListener("click", klick, { capture: true, passive: true });
  document.addEventListener("submit", absenden, { capture: true });
  for (const art of BEDIENUNG) window.addEventListener(art, bedient, { capture: true, passive: true });
  document.addEventListener("focusin", fokus);
  document.addEventListener("visibilitychange", sichtbarkeit);
  window.addEventListener("pagehide", verlassen);
  window.addEventListener("popstate", zurueck);
  window.addEventListener("error", fehler);
  window.addEventListener("unhandledrejection", abgelehnt);
  return () => {
    window.clearInterval(takt);
    if (window.confirm !== confirmVorher) window.confirm = confirmVorher;
    document.removeEventListener("click", klick, { capture: true });
    document.removeEventListener("submit", absenden, { capture: true });
    for (const art of BEDIENUNG) window.removeEventListener(art, bedient, { capture: true });
    document.removeEventListener("focusin", fokus);
    document.removeEventListener("visibilitychange", sichtbarkeit);
    window.removeEventListener("pagehide", verlassen);
    window.removeEventListener("popstate", zurueck);
    window.removeEventListener("error", fehler);
    window.removeEventListener("unhandledrejection", abgelehnt);
    seiteAbschliessen(false);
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
    // Die vorige Seite stand noch im Gerüst: Wer weitergeht, hat nicht gewartet, bis sie fertig war.
    seiteAbschliessen(false);
    sichtbareZeitMelden();
    aktuell = { id: kennung(), pfad, sichtbarSeit: document.visibilityState === "visible" ? Date.now() : null, sichtbar: 0, leerlauf: 0, felder: new WeakSet() };
    letzteBedienung = Date.now();
    // Server Actions ordnen sich über dieses Cookie dem Seitenaufruf zu (`aktionErfassen`)
    document.cookie = `${NUTZUNG_COOKIE}=${sitzung()}.${aktuell.id}; path=/; SameSite=Lax`;
    // Erste Seite: ab Aufruf der Adresse. Danach: ab Klick, Absenden oder Zurück (ohne Auslöser keine Ladezeit).
    const w = ersterAufruf ? null : laufenderWechsel();
    // Im Hintergrund geöffnet (neuer Tab, vom iPhone wiederhergestellt): Bis jemand hinsieht, wartet niemand.
    const seit = ersterAufruf ? (document.visibilityState === "visible" ? 0 : null) : w ? w.seit : null;
    const ereignis: NutzungRoh = {
      am: Date.now(),
      sitzung: sitzung(),
      aufruf: aktuell.id,
      pfad,
      art: "seite",
      daten: {
        von,
        durch: ersterAufruf ? "start" : (w?.durch ?? null),
        breite: breiteStufe(window.innerWidth),
        installiert: installiert(),
        erste: ersterAufruf,
      },
    };
    ersterAufruf = false;
    wechsel = null;
    if (seit === null) {
      schlange.push(ereignis);
      return;
    }
    // Bedienbar ist die Seite erst, wenn das Gerüst aus `loading.tsx` dem Inhalt gewichen ist. Der Wechsel der
    // Adresse allein heißt nur, dass das Gerüst steht (oft nach 20 ms, der Inhalt kommt Sekunden später).
    if (!geruestSichtbar()) {
      ereignis.daten = { ...ereignis.daten, laden_ms: Math.round(performance.now() - seit) };
      schlange.push(ereignis);
      return;
    }
    ereignis.daten = { ...ereignis.daten, geruest_ms: Math.round(performance.now() - seit) };
    const beobachter = new MutationObserver(() => {
      if (!geruestSichtbar()) seiteAbschliessen(true);
    });
    beobachter.observe(document.body, { childList: true, subtree: true });
    ausstehend = { ereignis, seit, beobachter, abbruch: window.setTimeout(() => seiteAbschliessen(false), LADEN_HOECHSTENS_MS) };
  }, [pfadname, suche]);

  return null;
}
