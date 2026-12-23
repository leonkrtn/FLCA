"use client";

import { PFEIL } from "@/components/icon-knopf";
import { useOptimistic, useState, useTransition } from "react";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Haken, Kamera } from "@/components/icons";
import { ablaufAbschliessen, ablaufUploadAdresse, kommentarAnlegen, punktAendern, punktFoto, punktLoeschen, punkteHinzufuegen, punktUmschalten, punktVerschieben } from "@/lib/aktionen/ablauf";

/**
 * Ablaufplan zum Abhaken, in der Team-App und im Büro. Ein Tipp auf den Kasten wirkt sofort (`useOptimistic`),
 * darunter steht, wer wann abgehakt hat. Im Büro (`buero`) lässt sich jeder Punkt zusätzlich umbenennen,
 * verschieben und löschen; in der Werkstatt nur selbst ergänzte löschen.
 */

export type PunktAnsicht = {
  id: string;
  text: string;
  erledigt: boolean;
  /** „Max · 14:32“ oder „laut Blatt · Max“ */
  wer: string;
  ergaenzt: string | null;
  eigen: boolean;
  fotos: { id: string; url: string }[];
};

export function Checkliste({ punkte, aendern, buero = false, kamera = true }: { punkte: PunktAnsicht[]; aendern: boolean; buero?: boolean; kamera?: boolean }) {
  if (!punkte.length) return <p className="py-2 text-grau">Noch keine Punkte.</p>;
  return (
    <ul className="divide-y divide-linie">
      {punkte.map((p, i) => (
        <PunktZeile key={p.id} p={p} aendern={aendern} buero={buero} kamera={kamera} erster={i === 0} letzter={i === punkte.length - 1} />
      ))}
    </ul>
  );
}

function PunktZeile({ p, aendern, buero, kamera, erster, letzter }: { p: PunktAnsicht; aendern: boolean; buero: boolean; kamera: boolean; erster: boolean; letzter: boolean }) {
  const [an, setAn] = useOptimistic(p.erledigt);
  const [bearbeiten, setBearbeiten] = useState(false);
  const [, starten] = useTransition();
  return (
    <li className="py-2">
      <div className="flex items-start gap-3">
        <Formular aktion={punktUmschalten.bind(null, p.id)} sofort={() => setAn(!an)} className="shrink-0">
          <input type="hidden" name="erledigt" value={an ? "0" : "1"} />
          {aendern ? (
            <Absenden
              role="checkbox"
              title={an ? "Haken entfernen" : "Abhaken"}
              className={`flex size-10 items-center justify-center rounded-sm border-2 ${an ? "border-tinte bg-tinte text-weiss" : "border-feldrand bg-flaeche"}`}
            >
              {an ? <Haken className="size-6" /> : <span className="sr-only">Abhaken</span>}
            </Absenden>
          ) : (
            <span className={`flex size-10 items-center justify-center rounded-sm border-2 ${an ? "border-tinte bg-tinte text-weiss" : "border-linie"}`} aria-label={an ? "erledigt" : "offen"}>
              {an ? <Haken className="size-6" /> : null}
            </span>
          )}
        </Formular>
        <div className="min-w-0 flex-1 pt-2">
          {bearbeiten ? (
            <Formular aktion={punktAendern.bind(null, p.id)} className="grid gap-2">
              <input name="text" defaultValue={p.text} className="feld" maxLength={300} aria-label="Punkt" autoFocus />
              <div className="knopfreihe">
                <Senden vorab="Gespeichert">Speichern</Senden>
                <button type="button" className="knopf knopf-rahmen" onClick={() => setBearbeiten(false)}>
                  Fertig
                </button>
                <button type="button" className="knopf knopf-rahmen md:hidden" disabled={erster} onClick={() => starten(() => punktVerschieben(p.id, "hoch").then(() => undefined))}>
                  Nach oben
                </button>
                <button type="button" className="knopf knopf-rahmen md:hidden" disabled={letzter} onClick={() => starten(() => punktVerschieben(p.id, "runter").then(() => undefined))}>
                  Nach unten
                </button>
                <button
                  type="button"
                  className="knopf knopf-gefahr"
                  onClick={() => {
                    if (window.confirm("Diesen Punkt löschen?")) starten(() => punktLoeschen(p.id).then(() => undefined));
                  }}
                >
                  Löschen
                </button>
              </div>
            </Formular>
          ) : (
            <p className={an ? "text-grau line-through decoration-1" : ""}>{p.text}</p>
          )}
          <p className="text-sm text-grau empty:hidden">{[an && p.erledigt ? p.wer : "", p.ergaenzt ? `ergänzt von ${p.ergaenzt}` : ""].filter(Boolean).join(" · ")}</p>
          {p.fotos.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {p.fotos.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="block size-16 overflow-hidden bg-boden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="Foto zum Punkt" className="size-full object-cover" loading="lazy" />
                </a>
              ))}
            </div>
          ) : null}
          {aendern && (kamera || p.eigen) && !buero ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {kamera ? <PunktFoto id={p.id} /> : null}
              {p.eigen ? <PunktWeg id={p.id} className="min-h-8 text-grau underline hover:text-rot" /> : null}
            </div>
          ) : null}
        </div>
        {/* Büro: eine ruhige Zeile, Text und Löschen erst hinter „Bearbeiten“ */}
        {aendern && buero && !bearbeiten ? (
          <div className="flex shrink-0 items-center">
            <form className="max-md:hidden" action={async () => void (await punktVerschieben(p.id, "hoch"))}>
              <Absenden aus={erster} className={PFEIL} title="Nach oben">↑</Absenden>
            </form>
            <form className="max-md:hidden" action={async () => void (await punktVerschieben(p.id, "runter"))}>
              <Absenden aus={letzter} className={PFEIL} title="Nach unten">↓</Absenden>
            </form>
            <button type="button" className="rounded-sm px-2 py-1 text-sm text-grau hover:bg-boden hover:text-tinte" onClick={() => setBearbeiten(true)}>
              Bearbeiten
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** Selbst ergänzten Punkt wieder löschen (Werkstatt) */
function PunktWeg({ id, className }: { id: string; className: string }) {
  return (
    <form
      action={async () => void (await punktLoeschen(id))}
      onSubmit={(e) => {
        if (!window.confirm("Diesen Punkt löschen?")) e.preventDefault();
      }}
    >
      <Absenden className={className}>löschen</Absenden>
    </form>
  );
}

/** Foto zu einem Punkt aus der Kamera, direkt in den privaten Speicher. */
function PunktFoto({ id }: { id: string }) {
  const [meldung, setMeldung] = useState("");
  async function hochladen(f: File | undefined) {
    if (!f) return;
    setMeldung("Wird hochgeladen …");
    const a = await ablaufUploadAdresse("fotos", f.type || "image/jpeg");
    if (!a.ok) return setMeldung(a.meldung);
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", f);
    const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
    if (!res?.ok) return setMeldung("Upload fehlgeschlagen.");
    const e = await punktFoto(id, a.pfad);
    setMeldung(e.status === "fehler" ? (e.meldung ?? "") : "");
  }
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 text-grau underline hover:text-tinte">
      <Kamera className="size-4" /> {meldung || "Foto"}
      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} />
    </label>
  );
}

/** Punkt ergänzen (Werkstatt: einer, Büro: mehrere Zeilen auf einmal). */
export function PunkteErgaenzen({ planId, buero = false }: { planId: string; buero?: boolean }) {
  return (
    <Formular aktion={punkteHinzufuegen.bind(null, planId)} zuruecksetzen className="grid gap-2">
      <input type="hidden" name="aus" value={buero ? "buero" : "team"} />
      {buero ? (
        <label className="block">
          <span className="label">Punkte hinzufügen</span>
          <textarea name="punkte" rows={3} className="feld" placeholder={"Eine Zeile je Punkt, z. B.\nRäder abnehmen\nBremsbeläge vorne messen"} />
        </label>
      ) : (
        <label className="block">
          <span className="label">Punkt ergänzen</span>
          <input name="punkte" className="feld" maxLength={300} placeholder="z. B. Unterboden auf Rost geprüft" />
        </label>
      )}
      <div>
        <Senden art="rahmen" vorab="Ergänzt">{buero ? "Hinzufügen" : "Ergänzen"}</Senden>
      </div>
    </Formular>
  );
}

export function KommentarFormular({ planId }: { planId: string }) {
  return (
    <Formular aktion={kommentarAnlegen.bind(null, planId)} zuruecksetzen className="grid gap-2">
      <label className="block">
        <span className="label">Kommentar</span>
        <textarea name="text" rows={3} required className="feld" placeholder="Was das Büro wissen sollte" />
      </label>
      <div>
        <Senden art="rahmen" vorab="Gespeichert">Speichern</Senden>
      </div>
    </Formular>
  );
}

/** Plan abschließen; sind noch Punkte offen, fragt der Dialog vorher. */
export function Abschliessen({ planId, offen }: { planId: string; offen: number }) {
  return (
    <Formular aktion={ablaufAbschliessen.bind(null, planId)} bestaetigen={offen ? `Noch ${offen === 1 ? "1 Punkt" : `${offen} Punkte`} offen. Trotzdem abschließen?` : undefined} className="grid">
      <Senden art="rot" vorab="Abgeschlossen">Ablaufplan abschließen</Senden>
    </Formular>
  );
}
