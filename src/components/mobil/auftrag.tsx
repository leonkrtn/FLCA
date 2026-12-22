"use client";

import { useEffect, useOptimistic, useState } from "react";
import { uploadAdresse } from "@/app/admin/upload-actions";
import { Formular, Senden } from "@/components/admin/formular";
import { Kamera } from "@/components/icons";
import type { Ergebnis } from "@/lib/forms";
import { auftragStatus, auftragUebernehmen, auftragZeit, fotoHinzufuegen, meldungAnlegen } from "@/lib/aktionen/team";

const dauer = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`;

/** Laufende Uhr: zählt jede Minute weiter, ohne dass die Seite neu lädt. */
function Uhr({ seit, bisher }: { seit: string | null; bisher: number }) {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    if (!seit) return;
    const t = setInterval(() => setJetzt(Date.now()), 30000);
    return () => clearInterval(t);
  }, [seit]);
  const laufend = seit ? Math.max(0, Math.round((jetzt - new Date(seit).getTime()) / 60000)) : 0;
  return <span className="zahlen">{dauer(bisher + laufend)}</span>;
}

type Stand = { status: string; seit: string | null; bisher: number };

/** Was ein Tipp voraussichtlich bewirkt, genau wie `auftragStatus` und `auftragZeit` auf dem Server. */
function nachTipp(alt: Stand, fd: FormData): Stand {
  const jetzt = new Date().toISOString();
  // Beim Anhalten wandert die laufende Zeit zu den erfassten Minuten, sonst springt die Uhr zurück.
  const angehalten = alt.bisher + (alt.seit ? Math.max(0, Math.round((Date.now() - new Date(alt.seit).getTime()) / 60000)) : 0);
  const aktion = fd.get("aktion");
  if (aktion === "start") return { status: "in_arbeit", seit: jetzt, bisher: alt.bisher };
  if (aktion === "stopp") return { status: alt.status, seit: null, bisher: angehalten };
  const status = String(fd.get("status") ?? alt.status);
  if (status === "in_arbeit") return { status, seit: alt.seit ?? jetzt, bisher: alt.bisher };
  return { status, seit: null, bisher: angehalten };
}

/**
 * Auftrag in der Team-App: Anfangen startet die Uhr am Auftrag, Unterbrechen hält sie an, Fertig stoppt sie und
 * meldet ans Büro. `bisher`: schon erfasste Minuten ohne die laufende Zeit, `seit`: Beginn der laufenden.
 *
 * Ein Tipp wirkt sofort (`useOptimistic`): Uhr und Knöpfe stehen gleich auf dem neuen Stand, der Server zieht
 * nach. Ein einziges Formular für alle Knöpfe, damit es beim Umschalten stehen bleibt und eine Fehlermeldung
 * („Erst die Pause beenden“) sichtbar bleibt, wenn der alte Stand zurückkommt.
 */
export function AuftragKnoepfe({ id, status, seit = null, bisher = 0, foto = true }: { id: string; status: string; seit?: string | null; bisher?: number; foto?: boolean }) {
  const [stand, vorab] = useOptimistic<Stand, FormData>({ status, seit, bisher }, nachTipp);
  const laeuft = Boolean(stand.seit);
  // Uhr-Knöpfe (aktion) gehen an auftragZeit, Status-Knöpfe (status) an auftragStatus.
  const aktion = (v: Ergebnis, fd: FormData) => (fd.get("aktion") ? auftragZeit(id, v, fd) : auftragStatus(id, v, fd));
  return (
    <div className="mt-3 grid gap-2">
      {stand.status !== "offen" || stand.bisher ? (
        <p className="flex items-center justify-between text-sm">
          <span className="text-grau">{laeuft ? "Uhr läuft" : "Arbeitszeit"}</span>
          <span className={laeuft ? "font-semibold" : ""}>
            <Uhr seit={stand.seit} bisher={stand.bisher} />
          </span>
        </p>
      ) : null}
      <Formular aktion={aktion} sofort={vorab} className="grid grid-cols-2 gap-2">
        {stand.status === "offen" ? (
          <Senden name="status" value="in_arbeit" className="col-span-2 min-h-12">Anfangen</Senden>
        ) : null}
        {stand.status === "in_arbeit" ? (
          <>
            <Senden art="rahmen" name="aktion" value={laeuft ? "stopp" : "start"} className="min-h-12">
              {laeuft ? "Unterbrechen" : "Weiter"}
            </Senden>
            <Senden name="status" value="fertig" className="min-h-12">Fertig</Senden>
          </>
        ) : null}
        {stand.status === "fertig" ? (
          <Senden art="rahmen" name="status" value="in_arbeit" className="col-span-2">Doch noch nicht fertig</Senden>
        ) : null}
      </Formular>
      {foto ? <FotoKnopf id={id} /> : null}
    </div>
  );
}

/** Freien Auftrag übernehmen. In der Liste freier Aufträge (in <Ausblenden>) verschwindet die Karte sofort. */
export function Uebernehmen({ id }: { id: string }) {
  return (
    <Formular aktion={auftragUebernehmen.bind(null, id)} ausblenden className="mt-3 grid">
      <Senden art="rahmen" vorab="Übernommen">Übernehmen</Senden>
    </Formular>
  );
}

/** Lädt ein Foto direkt in den privaten Speicher. Gibt den Pfad zurück oder die Meldung, warum es nicht ging. */
async function fotoLaden(f: File): Promise<{ pfad: string } | { meldung: string }> {
  const a = await uploadAdresse("auftragsfotos", "auftraege", f.type || "image/jpeg");
  if (!a.ok) return { meldung: a.meldung };
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", f);
  const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
  return res?.ok ? { pfad: a.pfad } : { meldung: "Upload fehlgeschlagen. Bitte noch einmal versuchen." };
}

/**
 * Befund melden oder Teil anfordern: geht als Push ans Büro. Fotos laden sofort hoch, damit das Absenden nicht wartet;
 * mit der Meldung gehen nur ihre Pfade mit.
 */
export function MeldungFormular({ id }: { id: string }) {
  const [art, setArt] = useState<"befund" | "teil">("befund");
  const [fotos, setFotos] = useState<{ pfad: string; bild: string }[]>([]);
  const [hinweis, setHinweis] = useState("");
  const [laedt, setLaedt] = useState(false);
  async function dazu(dateien: FileList | null) {
    if (!dateien?.length) return;
    setLaedt(true);
    setHinweis("");
    for (const f of [...dateien].slice(0, 12)) {
      const r = await fotoLaden(f);
      if ("meldung" in r) setHinweis(r.meldung);
      else setFotos((x) => [...x, { pfad: r.pfad, bild: URL.createObjectURL(f) }]);
    }
    setLaedt(false);
  }
  const senden = async (v: Ergebnis, fd: FormData) => {
    const e = await meldungAnlegen(id, v, fd);
    if (e.status === "ok") setFotos([]);
    return e;
  };
  return (
    <Formular aktion={senden} zuruecksetzen className="grid gap-3">
      {fotos.map((f) => (
        <input key={f.pfad} type="hidden" name="foto" value={f.pfad} />
      ))}
      <input type="hidden" name="art" value={art} />
      <div className="grid grid-cols-2 gap-1 rounded-sm bg-boden p-1" role="radiogroup" aria-label="Art der Meldung">
        {(
          [
            ["befund", "Befund melden"],
            ["teil", "Teil anfordern"],
          ] as const
        ).map(([w, t]) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={art === w}
            onClick={() => setArt(w)}
            className={`min-h-10 rounded-sm text-sm font-semibold ${art === w ? "bg-flaeche text-tinte shadow-sm" : "text-grau"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">{art === "teil" ? "Welches Teil?" : "Was ist aufgefallen?"}</span>
        <textarea name="text" rows={3} required className="feld" placeholder={art === "teil" ? "z. B. Bremsbeläge vorne, Bosch 0 986 …" : "z. B. Bremsscheiben hinten unter Mindestmaß"} />
      </label>
      <div className="flex items-end gap-3">
        {art === "teil" ? (
          <label className="block w-24">
            <span className="label">Menge</span>
            <input name="menge" inputMode="decimal" defaultValue="1" className="feld" />
          </label>
        ) : (
          <label className="block w-36">
            <span className="label">Stunden, geschätzt</span>
            <input name="stunden" inputMode="decimal" className="feld" placeholder="z. B. 1,5" />
          </label>
        )}
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" name="dringend" className="size-5 accent-tinte" />
          <span className="font-semibold">Dringend</span>
        </label>
      </div>
      {fotos.length ? (
        <div className="grid grid-cols-4 gap-1">
          {fotos.map((f, i) => (
            <button key={f.pfad} type="button" onClick={() => setFotos((x) => x.filter((y) => y !== f))} className="relative aspect-square overflow-hidden rounded-sm bg-boden" aria-label={`Foto ${i + 1} entfernen`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Vorschau aus der Kamera */}
              <img src={f.bild} alt="" className="size-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-graphit/75 py-0.5 text-center text-xs text-weiss">Entfernen</span>
            </button>
          ))}
        </div>
      ) : null}
      <label className="knopf knopf-rahmen cursor-pointer">
        <Kamera /> {laedt ? "Wird hochgeladen …" : fotos.length ? "Weiteres Foto" : "Foto dazu"}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={laedt}
          className="sr-only"
          onChange={(e) => {
            void dazu(e.target.files);
            // Sonst löst dasselbe Foto beim zweiten Mal nichts aus
            e.target.value = "";
          }}
        />
      </label>
      {hinweis ? <p className="text-sm text-rot">{hinweis}</p> : null}
      <Senden vorab="Gesendet">{art === "teil" ? "Teil anfordern" : "Befund senden"}</Senden>
    </Formular>
  );
}

/** Foto vom Fahrzeug aus der Kamera, direkt in den privaten Speicher. `art`: Arbeit, vorher/nachher oder Vorschaden bei der Annahme. */
export function FotoKnopf({ id, art = "arbeit", text = "Foto aufnehmen" }: { id: string; art?: "arbeit" | "vorschaden" | "vorher" | "nachher"; text?: string }) {
  const [foto, setFoto] = useState("");
  async function hochladen(f: File | undefined) {
    if (!f) return;
    setFoto("Wird hochgeladen …");
    const r = await fotoLaden(f);
    if ("meldung" in r) return setFoto(r.meldung);
    const e = await fotoHinzufuegen(id, r.pfad, art);
    setFoto(e.meldung ?? "");
  }
  return (
    <div className="grid gap-1">
      <label className="knopf knopf-rahmen cursor-pointer">
        <Kamera /> {text}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} />
      </label>
      {foto ? <p className="text-sm text-grau">{foto}</p> : null}
    </div>
  );
}
