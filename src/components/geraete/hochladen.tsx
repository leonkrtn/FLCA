"use client";

import { useState } from "react";
import { geraeteUpload } from "@/lib/aktionen/geraete";

type Ordner = "geraet" | "stoerung" | "eingang" | "partner";

async function hoch(ordner: Ordner, f: File): Promise<{ pfad: string } | { fehler: string }> {
  // iPhone-Fotos kommen teils ohne Typ an; dann nach der Endung
  const typ = f.type || (/\.heic$/i.test(f.name) ? "image/heic" : /\.pdf$/i.test(f.name) ? "application/pdf" : "");
  const a = await geraeteUpload(ordner, typ);
  if (!a.ok) return { fehler: a.meldung };
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", f);
  const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
  if (!res?.ok) return { fehler: "Hochladen hat nicht geklappt. Bitte noch einmal versuchen." };
  return { pfad: a.pfad };
}

const groesse = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/**
 * Eine Datei (PDF oder Foto) in den privaten Speicher laden und Pfad, Name, Typ und Größe als versteckte Felder
 * ins Formular legen: `${feld}_pfad` usw. bzw. ohne Präfix `pfad`, `name`, `mime`, `groesse`.
 */
export function DateiHochladen({
  ordner,
  feld,
  label = "Datei",
  vorhanden,
  accept = "application/pdf,image/jpeg,image/png,image/webp,image/heic",
  kamera = false,
  pflicht = false,
}: {
  ordner: Ordner;
  feld?: string;
  label?: string;
  vorhanden?: { pfad: string; name: string } | null;
  accept?: string;
  kamera?: boolean;
  pflicht?: boolean;
}) {
  const n = (x: string) => (feld ? `${feld}_${x}` : x);
  const [datei, setDatei] = useState<{ pfad: string; name: string; mime: string; groesse: number } | null>(vorhanden ? { ...vorhanden, mime: "", groesse: 0 } : null);
  const [status, setStatus] = useState("");
  const waehlen = async (f: File | undefined) => {
    if (!f) return;
    setStatus("Wird hochgeladen …");
    const r = await hoch(ordner, f);
    if ("fehler" in r) return setStatus(r.fehler);
    setDatei({ pfad: r.pfad, name: f.name, mime: f.type, groesse: f.size });
    setStatus("");
  };
  return (
    <div>
      <span className="label">{label}</span>
      <input type="hidden" name={n("pfad")} value={datei?.pfad ?? ""} />
      <input type="hidden" name={n("name")} value={datei?.name ?? ""} />
      <input type="hidden" name={n("mime")} value={datei?.mime ?? ""} />
      <input type="hidden" name={n("groesse")} value={datei?.groesse ?? 0} />
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--radius)] border border-dashed border-linie bg-flaeche px-3 py-2">
        {datei ? (
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-semibold">{datei.name || "Datei"}</span>
            {datei.groesse ? <span className="text-grau"> · {groesse(datei.groesse)}</span> : null}
          </span>
        ) : (
          <span className="min-w-0 flex-1 text-sm text-grau">{status || (pflicht ? "Noch keine Datei" : "Keine Datei (freiwillig)")}</span>
        )}
        <label className="knopf knopf-rahmen knopf-klein cursor-pointer">
          {datei ? "Andere wählen" : kamera ? "Foto oder Datei" : "Datei wählen"}
          <input type="file" accept={accept} className="sr-only" onChange={(e) => waehlen(e.target.files?.[0])} />
        </label>
        {datei ? (
          <button type="button" className="text-sm text-grau underline" onClick={() => setDatei(null)}>
            entfernen
          </button>
        ) : null}
      </div>
      {datei && status ? <p className="mt-1 text-sm text-grau">{status}</p> : null}
    </div>
  );
}

/** Mehrere Fotos (Störung melden): Kamera am Handy, Vorschau, je Foto ein Feld `name`. */
export function FotosHochladen({ name = "foto_pfade", ordner = "stoerung" }: { name?: string; ordner?: Ordner }) {
  const [fotos, setFotos] = useState<{ pfad: string; url: string }[]>([]);
  const [status, setStatus] = useState("");
  const waehlen = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setStatus("Wird hochgeladen …");
    for (const f of Array.from(liste).slice(0, 10 - fotos.length)) {
      const r = await hoch(ordner, f);
      if ("fehler" in r) {
        setStatus(r.fehler);
        return;
      }
      setFotos((x) => [...x, { pfad: r.pfad, url: URL.createObjectURL(f) }]);
    }
    setStatus("");
  };
  return (
    <div>
      <span className="label">Fotos</span>
      {fotos.map((f) => (
        <input key={f.pfad} type="hidden" name={name} value={f.pfad} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {fotos.map((f) => (
          <div key={f.pfad} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt="" className="size-20 rounded-sm bg-boden object-cover" />
            <button type="button" aria-label="Foto entfernen" className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full bg-tinte text-sm text-weiss" onClick={() => setFotos((x) => x.filter((y) => y.pfad !== f.pfad))}>
              ×
            </button>
          </div>
        ))}
        {fotos.length < 10 ? (
          <label className="flex size-20 cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-linie bg-flaeche text-center text-xs font-semibold text-grau">
            + Foto
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => waehlen(e.target.files)} />
          </label>
        ) : null}
      </div>
      {status ? <p className="mt-1 text-sm text-grau">{status}</p> : null}
    </div>
  );
}

/** Bild (Foto, Typenschild) mit Vorschau; der Pfad geht als Feld `name` ins Formular. */
export function BildHochladen({ name, label, vorhanden, vorschau }: { name: string; label: string; vorhanden: string | null; vorschau: string | null }) {
  const [pfad, setPfad] = useState(vorhanden ?? "");
  const [bild, setBild] = useState(vorschau);
  const [status, setStatus] = useState("");
  const waehlen = async (f: File | undefined) => {
    if (!f) return;
    setStatus("Wird hochgeladen …");
    const r = await hoch("geraet", f);
    if ("fehler" in r) return setStatus(r.fehler);
    setPfad(r.pfad);
    setBild(URL.createObjectURL(f));
    setStatus("Speichern nicht vergessen.");
  };
  return (
    <div>
      <span className="label">{label}</span>
      <input type="hidden" name={name} value={pfad} />
      <div className="flex items-center gap-3">
        {bild ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bild} alt="" className="h-20 w-28 shrink-0 rounded-sm bg-boden object-cover" />
        ) : (
          <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-sm bg-boden text-xs text-grau">kein Bild</div>
        )}
        <div className="flex min-w-0 flex-col items-start gap-1">
          <label className="knopf knopf-rahmen knopf-klein cursor-pointer">
            {bild ? "Anderes Bild" : "Bild wählen"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => waehlen(e.target.files?.[0])} />
          </label>
          {pfad ? (
            <button
              type="button"
              className="text-sm text-grau underline"
              onClick={() => {
                setPfad("");
                setBild(null);
                setStatus("Entfernt. Speichern nicht vergessen.");
              }}
            >
              entfernen
            </button>
          ) : null}
          {status ? <span className="text-sm text-grau">{status}</span> : null}
        </div>
      </div>
    </div>
  );
}
