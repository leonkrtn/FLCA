"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { federn, steht, type Punkt } from "@/lib/bewegung/feder";

/*
 * Bewegung in Verwaltung, Apps und Website: Nichts springt, alles gleitet mit natürlichem Verlauf (Regeln in CLAUDE.md,
 * Dauer und Kurven in globals.css). Wer im System „Bewegung reduzieren“ gewählt hat, bekommt überall sofort das Ergebnis.
 */

const ruhig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const GEWAEHLT = ['[aria-current]:not([aria-current="false"])', '[aria-checked="true"]', '[aria-selected="true"]', '[aria-pressed="true"]', "[data-gewaehlt]"].map((s) => `.gleit-teil${s}`).join(",");
const KANTEN = ["x", "y", "b", "h"] as const;
type Lage = Record<(typeof KANTEN)[number], Punkt>;

/**
 * Wo die Marke eines Umschalters zuletzt stand: Liegen seine Ziele auf eigenen Seiten („Meine Arbeit“), gleitet sie dort
 * weiter, auch wenn dazwischen kurz das Gerüst zu sehen war. Schlüssel sind die Ziele, damit es derselbe Umschalter ist.
 */
const zuletzt = new Map<string, { lage: Lage; zeit: number }>();
const WEITER_MS = 3000;
/** So lange gilt der Tipp, auch wenn die Seite noch nicht da ist; danach zählt wieder, was wirklich gewählt ist */
const VORAB_MS = 6000;

/**
 * Umschalter, Reiter und Menüs: Die Marke hinter dem gewählten Eintrag gleitet zum nächsten, schon beim Tippen und nicht
 * erst, wenn die Seite da ist. Einträge tragen `gleit-teil` und zeigen die Wahl über aria-current, aria-checked,
 * aria-selected, aria-pressed oder `data-gewaehlt`; Farben und Rundung kommen aus --marke, --marke-schrift, --marke-ruhe
 * und --marke-r (globals.css). Bis das Skript läuft, malt sich der gewählte Eintrag seinen Grund selbst.
 */
export function Gleiter({ als: Tag = "nav", children, className = "", ...rest }: { als?: "nav" | "div"; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  const marke = useRef<HTMLSpanElement>(null);
  const werk = useRef<{ abgleichen: () => void } | null>(null);

  useLayoutEffect(() => {
    const kasten = ref.current;
    const m = marke.current;
    if (!kasten || !m) return;
    let lage: Lage | null = null;
    let ziel: HTMLElement | null = null;
    let vorab: { teil: HTMLElement; statt: string } | null = null;
    let bild = 0;
    let uhr: ReturnType<typeof setTimeout> | undefined;

    const messen = () => {
      if (!ziel?.isConnected) return null;
      const a = kasten.getBoundingClientRect();
      const z = ziel.getBoundingClientRect();
      if (!z.width || !z.height) return null;
      return { x: z.left - a.left - kasten.clientLeft + kasten.scrollLeft, y: z.top - a.top - kasten.clientTop + kasten.scrollTop, b: z.width, h: z.height };
    };
    const malen = () => {
      kasten.toggleAttribute("data-bereit", Boolean(lage));
      if (!lage) return;
      m.style.transform = `translate(${lage.x.ort}px, ${lage.y.ort}px)`;
      m.style.width = `${Math.max(0, lage.b.ort)}px`;
      m.style.height = `${Math.max(0, lage.h.ort)}px`;
    };
    const hinstellen = () => {
      const w = messen();
      lage = w ? { x: { ort: w.x, tempo: 0 }, y: { ort: w.y, tempo: 0 }, b: { ort: w.b, tempo: 0 }, h: { ort: w.h, tempo: 0 } } : null;
      malen();
    };
    const gleiten = () => {
      if (!lage || ruhig()) return hinstellen();
      if (bild) return;
      let vorher = performance.now();
      const weiter = (jetzt: number) => {
        bild = 0;
        // Jedes Mal neu messen: Klappt daneben etwas auf, wandert das Ziel mit
        const w = messen();
        if (!w || !lage) return hinstellen();
        const dt = Math.max(0, jetzt - vorher) / 1000;
        vorher = jetzt;
        for (const k of KANTEN) lage[k] = federn(lage[k], w[k], dt);
        if (KANTEN.every((k) => steht(lage![k], w[k]))) return hinstellen();
        malen();
        bild = requestAnimationFrame(weiter);
      };
      bild = requestAnimationFrame(weiter);
    };
    const waehlen = (teil: HTMLElement | null) => {
      const neu = teil !== ziel;
      ziel = teil;
      kasten.querySelectorAll(".gleit-teil[data-an]").forEach((t) => t !== teil && t.removeAttribute("data-an"));
      teil?.setAttribute("data-an", "");
      if (neu && lage) gleiten();
      else if (!bild) hinstellen();
    };
    const echt = () => [...kasten.querySelectorAll<HTMLElement>(GEWAEHLT)].find((t) => !t.closest("[inert]")) ?? null;
    const schluessel = (t: HTMLElement | null) => t?.getAttribute("href") ?? t?.textContent ?? "";
    const abgleichen = () => {
      const e = echt();
      // Neu gezeichnet, aber die getippte Seite ist noch unterwegs: Die Marke bleibt, wo der Tipp sie hingeschickt hat
      if (vorab && vorab.teil.isConnected && schluessel(e) === vorab.statt) return waehlen(vorab.teil);
      vorab = null;
      waehlen(e);
    };

    const klick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const teil = e.target instanceof Element ? e.target.closest<HTMLElement>("a.gleit-teil") : null;
      if (!teil || teil === ziel) return;
      vorab = { teil, statt: schluessel(echt()) };
      waehlen(teil);
      clearTimeout(uhr);
      uhr = setTimeout(() => {
        vorab = null;
        abgleichen();
      }, VORAB_MS);
    };

    const name = [...kasten.querySelectorAll("a.gleit-teil")].map((t) => t.getAttribute("href")?.split("?")[0]).join(" ");
    const alt = name ? zuletzt.get(name) : undefined;
    ziel = echt();
    if (alt && performance.now() - alt.zeit < WEITER_MS && messen()) {
      lage = alt.lage;
      malen();
      gleiten();
    }
    abgleichen();
    werk.current = { abgleichen };
    // Andere Breite, Schrift geladen, daneben aufgeklappt: ohne Bewegung nachrücken
    const waechter = new ResizeObserver(() => !bild && hinstellen());
    waechter.observe(kasten);
    kasten.querySelectorAll(".gleit-teil").forEach((t) => waechter.observe(t));
    kasten.addEventListener("click", klick);
    return () => {
      if (name && lage) zuletzt.set(name, { lage, zeit: performance.now() });
      cancelAnimationFrame(bild);
      clearTimeout(uhr);
      waechter.disconnect();
      kasten.removeEventListener("click", klick);
      werk.current = null;
    };
  }, []);

  // Nach jedem Zeichnen: Die Wahl kann von außen kommen (zurück, Pfeiltasten, anderer Knopf)
  useLayoutEffect(() => werk.current?.abgleichen());

  return (
    <Tag {...rest} ref={ref as React.RefObject<HTMLDivElement>} className={`gleiter ${className}`}>
      <span ref={marke} aria-hidden className="gleit-marke" />
      {children}
    </Tag>
  );
}

/**
 * Neuer Inhalt unter einem Umschalter blendet weich ein, statt umzuspringen: steht im Umschalter und lässt alles, was nach
 * ihm (oder nach dem schwarzen Kopf, in dem er steht) kommt, einblenden, sobald sich `wert` ändert.
 */
export function WeicherWechsel({ wert }: { wert: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const vorher = useRef(wert);
  useLayoutEffect(() => {
    if (vorher.current === wert) return;
    vorher.current = wert;
    const el = ref.current;
    let k = (el?.closest(".kopf-dunkel") ?? el?.parentElement)?.nextElementSibling ?? null;
    for (; k; k = k.nextElementSibling) {
      if (!(k instanceof HTMLElement) || k.ariaHidden === "true") continue;
      k.classList.remove("weich-ein");
      // Erst nach dem Neuberechnen startet dieselbe Animation noch einmal
      void k.offsetWidth;
      k.classList.add("weich-ein");
    }
  }, [wert]);
  return <span ref={ref} hidden />;
}

/** Hält ein Menü oder Fenster noch da, bis es sich geschlossen hat: solange `da` zeichnen, bei `geht` mit Klasse `geht`. */
export function useAusklang(offen: boolean, ms = 180) {
  const [da, setDa] = useState(offen);
  if (offen && !da) setDa(true);
  useEffect(() => {
    if (offen || !da) return;
    const uhr = setTimeout(() => setDa(false), ruhig() ? 0 : ms);
    return () => clearTimeout(uhr);
  }, [offen, da, ms]);
  return { da: offen || da, geht: da && !offen };
}

/**
 * Alles zum Aufklappen (<details>) öffnet und schließt mit Bewegung. Einmal im Grundlayout statt an jeder Stelle: Die
 * Höhe eines <details> können Browser nicht von selbst gleiten lassen.
 */
export function WeichKlappen() {
  useEffect(() => {
    const laufend = new WeakMap<HTMLDetailsElement, { auf: boolean; stopp: () => void }>();
    const klick = (e: MouseEvent) => {
      if (e.defaultPrevented || !(e.target instanceof Element) || ruhig()) return;
      const kopf = e.target.closest("summary");
      const d = kopf?.parentElement;
      if (!kopf || !(d instanceof HTMLDetailsElement)) return;
      // Knopf oder Feld in der Zeile: Das klappt nichts auf
      const bedient = e.target.closest("a,button,input,select,textarea,label");
      if (bedient && kopf.contains(bedient)) return;
      e.preventDefault();
      const alt = laufend.get(d);
      const auf = alt ? !alt.auf : !d.open;
      const von = d.offsetHeight;
      alt?.stopp();
      d.open = false;
      const zu = d.offsetHeight;
      d.open = true;
      const bis = auf ? d.offsetHeight : zu;
      // Der Inhalt legt sich über die Seite (kleines Menü) oder es gibt nichts zu bewegen
      if (Math.abs(bis - von) < 2) {
        d.open = auf;
        return;
      }
      d.toggleAttribute("data-schliesst", !auf);
      d.style.overflow = "hidden";
      const lauf = d.animate({ height: [`${von}px`, `${bis}px`] }, { duration: Math.min(420, 220 + Math.abs(bis - von) * 0.3), easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
      const stopp = () => {
        lauf.onfinish = null;
        lauf.cancel();
        d.style.overflow = "";
        d.removeAttribute("data-schliesst");
        laufend.delete(d);
      };
      lauf.onfinish = () => {
        d.open = auf;
        stopp();
      };
      laufend.set(d, { auf, stopp });
    };
    document.addEventListener("click", klick);
    return () => document.removeEventListener("click", klick);
  }, []);
  return null;
}
