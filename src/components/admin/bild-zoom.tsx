"use client";

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { type Ansicht, begrenzen, einpassen, GANZ, type Masse, verschieben, ZOOM_MAX, zoomen } from "@/lib/bild-zoom";

/**
 * Bild zum genauen Hinsehen: Mausrad oder zwei Finger vergrößern an der Stelle des Zeigers, Ziehen verschiebt,
 * Doppelklick vergrößert und setzt zurück, dazu Knöpfe (auch Drehen, Handyfotos liegen oft quer) und die Tasten
 * + − 0 und die Pfeile. Gerechnet wird in `src/lib/bild-zoom.ts`.
 */
export function BildZoom({ src, alt, onFehler, zusatz }: { src: string; alt: string; onFehler?: () => void; zusatz?: React.ReactNode }) {
  const rahmen = useRef<HTMLDivElement>(null);
  const [groesse, setGroesse] = useState({ rahmenB: 0, rahmenH: 0 });
  const [bild, setBild] = useState({ bildB: 0, bildH: 0 });
  const [drehung, setDrehung] = useState(0);
  const [ansicht, setAnsicht] = useState<Ansicht>(GANZ);
  const finger = useRef(new Map<number, { x: number; y: number }>());
  const masse: Masse = { ...groesse, ...bild, drehung };

  // Die Zuhörer unten hängen nur einmal; die aktuellen Maße holen sie sich hier.
  const aktuell = useRef(masse);
  useEffect(() => {
    aktuell.current = masse;
  });

  /** Vergrößert um die Stelle (Bildschirmkoordinaten), ohne Stelle um die Mitte. */
  const zoom = useCallback((faktor: number, stelle?: { x: number; y: number }) => {
    const r = rahmen.current?.getBoundingClientRect();
    if (!r) return;
    const px = stelle ? stelle.x - r.left - r.width / 2 : 0;
    const py = stelle ? stelle.y - r.top - r.height / 2 : 0;
    setAnsicht((a) => zoomen(a, faktor, px, py, aktuell.current));
  }, []);

  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const beobachter = new ResizeObserver(() => {
      const neu = { rahmenB: el.clientWidth, rahmenH: el.clientHeight };
      setGroesse(neu);
      setAnsicht((a) => begrenzen(a, { ...aktuell.current, ...neu }));
    });
    beobachter.observe(el);
    // Von Hand angemeldet: React hängt „wheel“ passiv an, dann scrollte die Seite mit.
    const rad = (e: WheelEvent) => {
      e.preventDefault();
      // Touchpads melden viele kleine Schritte, Mäuse wenige große (Firefox in Zeilen statt Punkten)
      const schritt = Math.max(-100, Math.min(100, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY));
      zoom(Math.exp(-schritt * (e.ctrlKey ? 0.01 : 0.0025)), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", rad, { passive: false });
    return () => {
      beobachter.disconnect();
      el.removeEventListener("wheel", rad);
    };
  }, [zoom]);

  const runter = (e: ReactPointerEvent) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const bewegt = (e: ReactPointerEvent) => {
    const vorher = finger.current.get(e.pointerId);
    if (!vorher) return;
    const jetzt = { x: e.clientX, y: e.clientY };
    const anderer = [...finger.current].find(([id]) => id !== e.pointerId)?.[1];
    finger.current.set(e.pointerId, jetzt);
    if (anderer) {
      // Zwei Finger: Der Abstand vergrößert, die Mitte zwischen ihnen verschiebt.
      const abstand = (p: { x: number; y: number }) => Math.hypot(p.x - anderer.x, p.y - anderer.y);
      zoom(abstand(jetzt) / (abstand(vorher) || 1), { x: (jetzt.x + anderer.x) / 2, y: (jetzt.y + anderer.y) / 2 });
      setAnsicht((a) => verschieben(a, (jetzt.x - vorher.x) / 2, (jetzt.y - vorher.y) / 2, aktuell.current));
    } else setAnsicht((a) => verschieben(a, jetzt.x - vorher.x, jetzt.y - vorher.y, aktuell.current));
  };
  const hoch = (e: ReactPointerEvent) => finger.current.delete(e.pointerId);

  const taste = (e: React.KeyboardEvent) => {
    const pfeile: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoom(1.5);
    else if (e.key === "-") zoom(1 / 1.5);
    else if (e.key === "0") setAnsicht(GANZ);
    else if (pfeile[e.key]) setAnsicht((a) => verschieben(a, ...pfeile[e.key], aktuell.current));
    else return;
    e.preventDefault();
  };
  const drehen = () => {
    setDrehung((d) => (d + 90) % 360);
    setAnsicht(GANZ);
  };

  const passend = einpassen(masse);
  return (
    <div className="flex size-full min-h-0 flex-col">
      <div
        ref={rahmen}
        role="group"
        aria-label={`${alt}, vergrößerbar`}
        tabIndex={0}
        data-gesten=""
        onPointerDown={runter}
        onPointerMove={bewegt}
        onPointerUp={hoch}
        onPointerCancel={hoch}
        onDoubleClick={(e) => (ansicht.z > 1 ? setAnsicht(GANZ) : zoom(3, { x: e.clientX, y: e.clientY }))}
        onKeyDown={taste}
        className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${ansicht.z > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Datei aus dem Speicher, kein optimierbares Bild */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={(e) => setBild({ bildB: e.currentTarget.naturalWidth, bildH: e.currentTarget.naturalHeight })}
          onError={onFehler}
          className="absolute left-1/2 top-1/2 max-w-none"
          style={{
            width: bild.bildB ? bild.bildB * passend * ansicht.z : undefined,
            visibility: passend ? "visible" : "hidden",
            transform: `translate(-50%, -50%) translate(${ansicht.x}px, ${ansicht.y}px) rotate(${drehung}deg)`,
          }}
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-linie bg-weiss px-3 py-2">
        <button type="button" onClick={() => zoom(1 / 1.5)} disabled={ansicht.z <= 1} aria-label="Verkleinern" className="knopf knopf-rahmen knopf-klein min-w-11">−</button>
        <span className="zahlen w-14 text-center text-sm" aria-live="polite">{Math.round(ansicht.z * 100)} %</span>
        <button type="button" onClick={() => zoom(1.5)} disabled={ansicht.z >= ZOOM_MAX} aria-label="Vergrößern" className="knopf knopf-rahmen knopf-klein min-w-11">+</button>
        <button type="button" onClick={() => setAnsicht(GANZ)} disabled={ansicht.z === 1} className="knopf knopf-rahmen knopf-klein">Ganzes Bild</button>
        <button type="button" onClick={drehen} className="knopf knopf-rahmen knopf-klein">Drehen</button>
        {zusatz}
      </div>
    </div>
  );
}
