"use client";

import { useState } from "react";
import { uploadAdresse } from "@/app/admin/upload-actions";
import { Kamera } from "@/components/icons";

/**
 * Fotos der Räder beim Einlagern (mindestens eins, Wunsch des Betreibers): gehen direkt in den privaten
 * Speicher, das Formular schickt nur die Pfade im Feld `foto` mit.
 */
export function EinlagerungFotoFeld({ pflicht = true }: { pflicht?: boolean }) {
  const [fotos, setFotos] = useState<{ pfad: string; vorschau: string }[]>([]);
  const [stand, setStand] = useState("");

  async function hochladen(liste: FileList | null) {
    if (!liste?.length) return;
    for (const f of Array.from(liste).slice(0, 8)) {
      setStand("Wird hochgeladen …");
      const a = await uploadAdresse("auftragsfotos", "einlagerung", f.type || "image/jpeg");
      if (!a.ok) return setStand(a.meldung);
      const body = new FormData();
      body.append("cacheControl", "3600");
      body.append("", f);
      const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
      if (!res?.ok) return setStand("Upload fehlgeschlagen. Bitte noch einmal.");
      setFotos((alt) => [...alt, { pfad: a.pfad, vorschau: URL.createObjectURL(f) }]);
    }
    setStand("");
  }

  return (
    <fieldset className="grid gap-2 sm:col-span-2">
      <legend className="label">Fotos der Räder{pflicht ? " (mindestens eins)" : ""}</legend>
      {fotos.map((f) => (
        <input key={f.pfad} type="hidden" name="foto" value={f.pfad} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {fotos.map((f, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- Vorschau aus dem Browser (blob:)
          <img key={f.pfad} src={f.vorschau} alt={`Foto ${i + 1}`} className="size-16 rounded-sm object-cover" />
        ))}
        <label className="knopf knopf-rahmen cursor-pointer">
          <Kamera /> {fotos.length ? "Weiteres Foto" : "Foto aufnehmen"}
          <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => hochladen(e.target.files)} />
        </label>
      </div>
      {stand ? <p className="text-sm text-grau">{stand}</p> : null}
    </fieldset>
  );
}
