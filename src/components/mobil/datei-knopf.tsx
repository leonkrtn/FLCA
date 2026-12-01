"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { istInstalliert } from "@/lib/push-browser";
import { anzeigbar, PdfAnzeige } from "./pdf-anzeige";

type Eigenschaften = {
  className?: string;
  children: ReactNode;
} & (
  | { art: "datei"; href: string; formular?: undefined }
  /** Vorschau aus dem Editor: schickt das Formular mit dieser id per POST, statt `href` zu laden. */
  | { art: "datei"; href?: undefined; formular: string }
  | { art: "link"; href: string; formular?: undefined }
);

/**
 * PDF, XML oder Kundenlink öffnen. In der Verwaltung am Rechner wie gewohnt in einem neuen Tab. In den
 * Handy-Apps (installiert oder unter /app und /team) gibt es keine Tabs: iOS zeigte die Datei im selben
 * Fenster, ohne Kopf und ohne Zurück-Knopf. Dort öffnen PDFs und Bilder deshalb im eigenen Anzeiger
 * (`PdfAnzeige`, mit „zurück“ und „Teilen“), alles andere (XML, Word, …) und Kundenlinks kommen in das
 * Teilen-Menü von iOS, mit Drucken, Sichern, Mail und WhatsApp, und man bleibt in der App.
 */
export function DateiKnopf(e: Eigenschaften) {
  // Safari erlaubt das Teilen nur kurz nach dem Tippen. Dauert das Laden zu lang, liegt die Datei bereit
  // und der nächste Tipp teilt sie sofort.
  const bereit = useRef<File | null>(null);
  const [zustand, setZustand] = useState<"ruhe" | "laedt" | "bereit">("ruhe");
  const [anzeige, setAnzeige] = useState<File | null>(null);

  const klick = async (ev: MouseEvent) => {
    if (e.art === "link") {
      if (!istInstalliert() || typeof navigator.share !== "function") return;
      ev.preventDefault();
      await teilen({ url: new URL(e.href, location.href).href });
      return;
    }
    if (!inDerApp()) return;
    ev.preventDefault();
    if (bereit.current) {
      const datei = bereit.current;
      bereit.current = null;
      setZustand("ruhe");
      await teilen({ files: [datei] });
      return;
    }
    if (zustand === "laedt") return;

    setZustand("laedt");
    let datei: File;
    try {
      datei = await laden(e.href, e.formular);
    } catch (fehler) {
      setZustand("ruhe");
      alert(fehler instanceof Error ? fehler.message : String(fehler));
      return;
    }
    if (anzeigbar(datei)) {
      setZustand("ruhe");
      setAnzeige(datei);
      return;
    }
    if (typeof navigator.share !== "function" || !navigator.canShare?.({ files: [datei] })) {
      // Ohne Teilen von Dateien (Browser am Rechner, sehr altes iOS): im neuen Tab, sonst im selben Fenster
      setZustand("ruhe");
      const url = URL.createObjectURL(datei);
      if (istInstalliert() || !window.open(url, "_blank")) location.href = url;
      return;
    }
    const ergebnis = await teilen({ files: [datei] });
    if (ergebnis === "nicht-erlaubt") {
      bereit.current = datei;
      setZustand("bereit");
    } else setZustand("ruhe");
  };

  const inhalt = zustand === "laedt" ? "Wird geladen …" : zustand === "bereit" ? "Jetzt öffnen" : e.children;

  const fenster = anzeige ? <PdfAnzeige datei={anzeige} onSchliessen={() => setAnzeige(null)} /> : null;

  if (e.formular) {
    return (
      <>
        <button type="submit" form={e.formular} onClick={klick} className={e.className}>
          {inhalt}
        </button>
        {fenster}
      </>
    );
  }
  return (
    <>
      <a href={e.href} target="_blank" rel="noopener" onClick={klick} className={e.className}>
        {inhalt}
      </a>
      {fenster}
    </>
  );
}

/** Handy-App: installiert auf dem Home-Bildschirm oder eine ihrer Seiten im Browser. */
function inDerApp(): boolean {
  return istInstalliert() || /^\/(app|team)(\/|$)/.test(location.pathname);
}

async function laden(href: string | undefined, formularId: string | undefined): Promise<File> {
  const formular = formularId ? (document.getElementById(formularId) as HTMLFormElement | null) : null;
  const antwort = formular
    ? await fetch(formular.action, { method: "POST", body: new FormData(formular) })
    : await fetch(href ?? "");
  if (!antwort.ok) throw new Error((await antwort.text()) || "Die Datei konnte nicht geladen werden.");
  const blob = await antwort.blob();
  const typ = blob.type || "application/pdf";
  return new File([blob], dateiname(antwort, typ), { type: typ });
}

/**
 * Name aus `filename*` (UTF-8, Gerätedateien) oder `filename`, sonst aus der Adresse (Mail-Anhänge kommen per
 * Weiterleitung aus dem Speicher, dort ist der Kopf nicht lesbar), zur Not „Dokument“ mit passender Endung.
 */
function dateiname(antwort: Response, typ: string): string {
  const kopf = antwort.headers.get("content-disposition") ?? "";
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(kopf)?.[1];
  const einfach = /filename="([^"]+)"/.exec(kopf)?.[1];
  const ausAdresse = entschluesselt(antwort.url ? new URL(antwort.url).pathname.split("/").pop() ?? "" : "");
  return (
    (utf8 && entschluesselt(utf8)) ||
    einfach ||
    (ausAdresse && /\.\w{2,5}$/.test(ausAdresse) ? ausAdresse : null) ||
    `Dokument.${typ === "application/pdf" ? "pdf" : (typ.split("/")[1] ?? "bin").replace(/\W.*$/, "")}`
  );
}

/** Prozent-kodierten Text lesen; kaputte Kodierung gilt als kein Name. */
function entschluesselt(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

async function teilen(daten: ShareData): Promise<"ok" | "nicht-erlaubt"> {
  try {
    await navigator.share(daten);
  } catch (fehler) {
    // Abbrechen im Teilen-Menü ist kein Fehler
    if (fehler instanceof DOMException && fehler.name === "NotAllowedError") return "nicht-erlaubt";
  }
  return "ok";
}
