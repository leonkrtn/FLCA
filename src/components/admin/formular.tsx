"use client";

import { createContext, use, useActionState, useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Haken } from "@/components/icons";
import { type Ergebnis, LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

type Aktion = (vorher: Ergebnis, formData: FormData) => Promise<Ergebnis>;

/** Von <Ausblenden> gesetzt: blendet den umgebenden Eintrag aus, solange die Aktion läuft. */
const AusblendenKontext = createContext<(() => void) | null>(null);

/** Gesetzt, wenn das Formular sein Ergebnis schon vorab zeigt (`sofort`): Die Knöpfe werden dann nicht blass. */
const SofortKontext = createContext(false);

/**
 * Formular für Server Actions mit Rückmeldung. Fehler lassen das Formular mit allen Eingaben stehen, auch wenn der
 * Server gar nicht antwortet (`abgesichert`), und die Meldung rückt ins Bild.
 * `zuruecksetzen` leert es nach Erfolg (z. B. „Position hinzufügen“).
 *
 * Optimistisch, damit ein Tipp sofort wirkt und nicht erst, wenn der Server geantwortet hat:
 * - `sofort(fd)` läuft beim Absenden vor der Aktion. Dort setzt die Komponente ihren `useOptimistic`-Zustand
 *   auf das erwartete Ergebnis (Uhr läuft, eingestempelt). React nimmt ihn zurück, sobald die Aktion fertig ist:
 *   bei Erfolg gilt dann der neue Stand vom Server, bei einem Fehler wieder der alte, darunter die Meldung.
 * - `ausblenden` lässt den Eintrag in einem umgebenden <Ausblenden> sofort verschwinden (Anfrage angenommen,
 *   Erinnerung erledigt, Zeile gelöscht). Ohne <Ausblenden> darum hat es keine Wirkung.
 */
export function Formular({
  aktion,
  children,
  className = "",
  zuruecksetzen = false,
  bestaetigen,
  sofort,
  ausblenden = false,
}: {
  aktion: Aktion;
  children: React.ReactNode;
  className?: string;
  zuruecksetzen?: boolean;
  bestaetigen?: string;
  sofort?: (fd: FormData) => void;
  ausblenden?: boolean;
}) {
  const weg = use(AusblendenKontext);
  // Die letzte Eingabe merken: Meldet die Aktion nur eine Warnung (z. B. „Max hat da schon einen Termin“),
  // speichert „Trotzdem speichern“ genau diese Eingabe mit ueberbuchen=on, ohne alles neu auszufüllen.
  const letzte = useRef<FormData | null>(null);
  // React setzt ein Formular nach jeder Aktion auf seine Startwerte zurück, auch nach einem Fehler: Datum und Uhrzeit
  // eines abgelehnten Termins sprangen auf heute, und der zweite Versuch speicherte ihn am falschen Tag (Fehlerbuch).
  const behalten = useRef(false);
  const [zustand, ausfuehren] = useActionState(async (vorher: Ergebnis, fd: FormData) => {
    letzte.current = fd;
    // Läuft schon im Übergang der Aktion: Nur dann hält React den vorab gezeigten Stand, bis sie fertig ist.
    sofort?.(fd);
    if (ausblenden) weg?.();
    const ergebnis = await abgesichert(aktion)(vorher, fd);
    behalten.current = ergebnis.status === "fehler";
    return ergebnis;
  }, LEER);
  const [trotzdemLaeuft, starten] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (zustand.status === "ok" && zuruecksetzen) ref.current?.reset();
  }, [zustand, zuruecksetzen]);
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    // Direkt am Formular: React setzt mitten im Aktualisieren der Seite zurück, dann schweigt `onReset`
    const zurueck = (e: Event) => {
      if (e.target === form && behalten.current) e.preventDefault();
    };
    form.addEventListener("reset", zurueck);
    return () => form.removeEventListener("reset", zurueck);
  }, []);
  return (
    <form
      ref={ref}
      action={ausfuehren}
      className={className}
      onSubmit={(e) => {
        if (bestaetigen && !window.confirm(bestaetigen)) e.preventDefault();
      }}
    >
      <SofortKontext value={Boolean(sofort)}>{children}</SofortKontext>
      <Meldung zustand={zustand} />
      {zustand.status === "fehler" && Array.isArray(zustand.daten?.warnungen) ? (
        <button
          type="button"
          disabled={trotzdemLaeuft}
          className={`knopf knopf-rahmen knopf-klein mt-2 ${trotzdemLaeuft ? "cursor-progress opacity-60" : ""}`}
          onClick={() => {
            if (!letzte.current) return;
            const fd = new FormData();
            for (const [k, v] of letzte.current.entries()) fd.append(k, v);
            fd.set("ueberbuchen", "on");
            starten(() => ausfuehren(fd));
          }}
        >
          Trotzdem speichern
        </button>
      ) : null}
    </form>
  );
}

/** Wie lange nach dem letzten Tastendruck gespeichert wird, wenn das Feld den Fokus behält. */
const TIPPPAUSE_MS = 1500;

type AutoStand = { art: "ruhe" | "speichert" | "gespeichert" | "fehler"; meldung?: string };

/**
 * Alle Felder als vom Nutzer geändert markieren. Der Browser übernimmt dann keine neuen Startwerte mehr
 * (`defaultValue`, `defaultChecked`), die nach dem Speichern vom Server kommen. Nötig, weil
 * die Aktionen Listen zusammenschieben und sortieren (leere Lohnarten, Formulararten, Treuestufen): Die Zeilen
 * stehen über ihre Nummer im Formular, ein unberührtes Feld bekäme sonst den Wert der Zeile darunter, und das
 * nächste Speichern schriebe genau das zurück.
 */
function festhalten(form: HTMLFormElement) {
  for (const el of Array.from(form.elements)) {
    if (el instanceof HTMLInputElement) {
      if (el.type === "checkbox" || el.type === "radio") el.checked = el.checked;
      else if (el.type !== "hidden" && el.type !== "file" && el.type !== "submit" && el.type !== "button") el.value = el.value;
    } else if (el instanceof HTMLTextAreaElement) el.value = el.value;
    // Auswahlfelder nicht: React setzt ihren `defaultValue` nach dem ersten Anzeigen ohnehin nicht neu.
  }
}

/**
 * Formular, das sich selbst speichert (Einstellungen): Schalter, Auswahl und Uhrzeit sofort, Textfelder beim
 * Verlassen oder nach einer kurzen Tipppause. Es schickt immer das ganze Formular, die Aktion speichert wie bisher
 * alles auf einmal. Die Aktion läuft nicht als `<form action>`: React setzte das Formular danach auf seine
 * Startwerte zurück, mitten ins Weitertippen. Kommt während des Speicherns eine Änderung, wird danach noch einmal
 * gespeichert; nie zwei Anfragen gleichzeitig. Wer die Seite verlässt, bevor alles beim Server ist, wird gewarnt,
 * ein Wechsel innerhalb der App speichert vorher. Rückmeldung unten rechts, Fehler bleiben stehen.
 */
export function AutoFormular({ aktion, children, className = "" }: { aktion: Aktion; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [stand, setStand] = useState<AutoStand>({ art: "ruhe" });
  const uhr = useRef<ReturnType<typeof setTimeout>>(undefined);
  // `offen`: geändert, aber noch nicht abgeschickt. `laeuft`: Anfrage unterwegs. `nochmal`: währenddessen geändert.
  const offen = useRef(false);
  const laeuft = useRef(false);
  const nochmal = useRef(false);
  // Gebundene Aktionen (`kategorieSpeichern.bind(…)`) sind nach jedem Neuladen vom Server eine neue Funktion. Über
  // die Referenz bleiben Speichern und Ereignisse dieselben; sonst speicherte das Aufräumen mitten im Tippen.
  const aktionRef = useRef(aktion);
  useEffect(() => {
    aktionRef.current = aktion;
  }, [aktion]);

  const speichern = useCallback(
    async function los(form: HTMLFormElement): Promise<void> {
      clearTimeout(uhr.current);
      if (laeuft.current) {
        nochmal.current = true;
        return;
      }
      laeuft.current = true;
      offen.current = false;
      festhalten(form);
      setStand({ art: "speichert" });
      let ergebnis: Ergebnis;
      try {
        ergebnis = await aktionRef.current(LEER, new FormData(form));
      } catch {
        ergebnis = { status: "fehler", meldung: "Keine Verbindung zum Server. Bitte die Änderung gleich noch einmal machen." };
      }
      laeuft.current = false;
      if (nochmal.current) {
        nochmal.current = false;
        return los(form);
      }
      // Fehlgeschlagen zählt als noch offen: Wer jetzt die Seite schließt, wird gewarnt.
      if (ergebnis.status === "fehler") offen.current = true;
      setStand(ergebnis.status === "fehler" ? { art: "fehler", meldung: ergebnis.meldung } : { art: "gespeichert", meldung: ergebnis.warnung ? ergebnis.meldung : undefined });
    },
    [],
  );

  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    const getippt = () => {
      offen.current = true;
      clearTimeout(uhr.current);
      uhr.current = setTimeout(() => void speichern(form), TIPPPAUSE_MS);
    };
    // „change“ kommt bei Schaltern und Auswahl sofort, bei Textfeldern beim Verlassen des Felds.
    const geaendert = () => void speichern(form);
    const absenden = (e: SubmitEvent) => {
      // Enter in einem Textfeld: speichern statt die Seite mit den Feldern in der Adresse neu zu laden
      e.preventDefault();
      void speichern(form);
    };
    const verlassen = (e: BeforeUnloadEvent) => {
      if (offen.current || laeuft.current) e.preventDefault();
    };
    const versteckt = () => {
      if (document.visibilityState === "hidden" && offen.current) void speichern(form);
    };
    form.addEventListener("input", getippt);
    form.addEventListener("change", geaendert);
    form.addEventListener("submit", absenden);
    window.addEventListener("beforeunload", verlassen);
    document.addEventListener("visibilitychange", versteckt);
    return () => {
      form.removeEventListener("input", getippt);
      form.removeEventListener("change", geaendert);
      form.removeEventListener("submit", absenden);
      window.removeEventListener("beforeunload", verlassen);
      document.removeEventListener("visibilitychange", versteckt);
      // Wechsel in einen anderen Bereich, während die Tipppause läuft: jetzt noch speichern. Das Formular ist
      // schon aus der Seite, seine Felder hängen aber noch daran.
      if (offen.current) void speichern(form);
    };
  }, [speichern]);

  useEffect(() => {
    if (stand.art !== "gespeichert" || stand.meldung) return;
    const t = setTimeout(() => setStand({ art: "ruhe" }), 2500);
    return () => clearTimeout(t);
  }, [stand]);

  return (
    <form ref={ref} className={className} noValidate>
      {children}
      <p role="status" aria-live="polite" className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] app:bottom-[calc(var(--leiste-h)+1rem+env(safe-area-inset-bottom))] right-4 z-40 max-w-[calc(100vw-2rem)]">
        {stand.art === "ruhe" ? null : (
          <span
            className={`flex items-center gap-1.5 rounded bg-weiss px-4 py-2 text-sm font-semibold shadow-lg ${stand.art === "fehler" ? "text-rot" : stand.art === "speichert" ? "text-grau" : stand.meldung ? "text-warnung" : "text-ok"}`}
          >
            {stand.art === "speichert" ? "Speichert …" : null}
            {stand.art === "gespeichert" ? (
              <>
                <Haken className="size-4" /> {stand.meldung ?? "Gespeichert"}
              </>
            ) : null}
            {stand.art === "fehler" ? `Nicht gespeichert: ${stand.meldung ?? "unbekannter Fehler"}` : null}
          </span>
        )}
      </p>
    </form>
  );
}

function Meldung({ zustand }: { zustand: Ergebnis }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLParagraphElement>(null);
  // Am Handy steht das Ende eines langen Formulars unter der Leiste: Ein Fehler, den man nicht sieht, wirkt wie gespeichert
  useEffect(() => {
    if (pending || zustand.status !== "fehler") return;
    ref.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [zustand, pending]);
  if (pending || zustand.status === "leer" || !zustand.meldung) return null;
  return (
    // Unten Platz für „Trotzdem speichern“ und die Leiste der App
    <p ref={ref} role="status" className={`mt-3 scroll-mt-24 scroll-mb-16 app:scroll-mb-[calc(var(--leiste-h)+4rem+env(safe-area-inset-bottom))] text-sm font-semibold ${zustand.status === "fehler" ? "text-rot" : zustand.warnung ? "text-warnung" : "text-ok"}`}>
      {zustand.meldung}
    </p>
  );
}

/**
 * Absendeknopf. Während die Aktion läuft, zeigt `vorab` schon das erwartete Ergebnis („Angenommen“,
 * „Eingestempelt“): Der Tipp wirkt sofort, die Seite zieht nach, sobald der Server fertig ist. Geht
 * etwas schief, steht der Knopf wieder wie vorher da und darunter die Meldung.
 * Ohne `vorab` bleibt der Text stehen (kein Springen der Breite), der Knopf wird nur blasser.
 * Bei mehreren Knöpfen in einem Formular reagiert nur der gedrückte (erkannt an name/value).
 */
export function Senden({
  children,
  art = "dunkel",
  klein = false,
  className = "",
  name,
  value,
  vorab,
}: {
  children: React.ReactNode;
  art?: "dunkel" | "rot" | "rahmen" | "gefahr";
  klein?: boolean;
  className?: string;
  name?: string;
  value?: string;
  vorab?: React.ReactNode;
}) {
  const { pending, data } = useFormStatus();
  const vorabGezeigt = use(SofortKontext);
  const gedrueckt = pending && (!name || data?.get(name) === value);
  // Zeigt der Knopf schon das Ergebnis (`vorab`) oder das Formular (`sofort`), ist er nur gesperrt, damit kein
  // zweiter Tipp absendet, sieht aber nicht so aus: `.knopf:disabled` würde ihn sonst auf 45 % abblenden.
  const fertigWirkend = pending && (vorabGezeigt || (gedrueckt && Boolean(vorab)));
  const blass = pending && !fertigWirkend;
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={gedrueckt || undefined}
      className={`knopf knopf-${art} ${klein ? "knopf-klein" : ""} ${blass ? "cursor-progress opacity-60" : ""} ${fertigWirkend ? "disabled:cursor-default disabled:opacity-100" : ""} ${className}`}
    >
      {gedrueckt && vorab ? (
        <>
          <Haken className="size-4" /> {vorab}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/**
 * Hülle um einen Eintrag einer Liste (Karte, Zeile), den eine Aktion entfernt oder in eine andere Liste schiebt.
 * Ein <Formular ausblenden> darin blendet ihn beim Tippen sofort aus; kommt ein Fehler zurück, steht er wieder
 * da, mit der Meldung. Ausgeblendet statt entfernt, damit das Formular und seine Rückmeldung erhalten bleiben.
 */
export function Ausblenden({ children, className = "", als: Tag = "div" }: { children: React.ReactNode; className?: string; als?: "div" | "li" | "tr" }) {
  const [weg, setWeg] = useOptimistic(false);
  // Erst verblassen und zusammenschieben, dann weg: Die Liste darunter rückt nach, statt zu springen
  const [fertig, setFertig] = useState(false);
  if (!weg && fertig) setFertig(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!weg || !el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const sofort = setTimeout(() => setFertig(true));
      return () => clearTimeout(sofort);
    }
    const abstand = parseFloat(getComputedStyle(el.parentElement ?? el).rowGap) || 0;
    el.style.overflow = "hidden";
    const lauf = el.animate(
      [
        { height: `${el.offsetHeight}px`, opacity: 1 },
        { opacity: 0, offset: 0.6 },
        { height: "0px", minHeight: "0px", paddingBlock: "0px", marginBottom: `${-abstand}px`, opacity: 0 },
      ],
      { duration: 300, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" },
    );
    lauf.onfinish = () => setFertig(true);
    return () => {
      lauf.onfinish = null;
      lauf.cancel();
      el.style.overflow = "";
    };
  }, [weg]);
  const versteckt = weg && fertig;
  return (
    <AusblendenKontext value={() => setWeg(true)}>
      <Tag ref={ref as React.RefObject<never>} inert={weg} hidden={versteckt} className={`${className} ${versteckt ? "hidden" : ""}`}>
        {children}
      </Tag>
    </AusblendenKontext>
  );
}

/**
 * Absendeknopf ohne Knopf-Gestalt (Textlink „lösen“, Menüpunkt „Abmelden“) für jedes Formular, auch ein
 * schlichtes `<form action>`. Während die Aktion läuft, ist er gesperrt und blasser: Der Tipp hat sichtbar
 * gewirkt, und ein zweiter legt nichts doppelt an.
 */
export function Absenden({ children, className = "", title, role, aus }: { children: React.ReactNode; className?: string; title?: string; role?: string; aus?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || aus} aria-busy={pending || undefined} title={title} role={role} className={`${className} ${pending ? "cursor-progress opacity-60" : ""}`}>
      {children}
    </button>
  );
}
