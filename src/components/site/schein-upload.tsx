"use client";

import { useState } from "react";
import { scheinUploadVorbereiten } from "@/lib/aktionen/fahrzeugschein";
import { Haken } from "@/components/icons";

/**
 * Fahrzeugschein hochladen (Foto oder PDF). Die Datei geht direkt in den privaten Speicher; das Formular
 * schickt nur den Pfad im Feld `name` mit. Auf dem Handy öffnet „Foto aufnehmen“ gleich die Kamera.
 * `vorher`: der Pfad aus dem letzten Absenden. Nach einem Eingabefehler baut sich das Formular neu auf, das Foto liegt aber
 * schon im Speicher und muss nicht noch einmal hochgeladen werden.
 */
export function ScheinUpload({ name = "schein", fehler, pflicht = true, id = "schein", vorher }: { name?: string; fehler?: string; pflicht?: boolean; id?: string; vorher?: string }) {
  const [datei, setDatei] = useState<{ pfad: string; name: string } | null>(vorher && !fehler ? { pfad: vorher, name: "Fahrzeugschein ist hochgeladen" } : null);
  const [zustand, setZustand] = useState<"" | "laeuft" | string>("");

  async function hochladen(f: File | undefined) {
    setDatei(null);
    if (!f) return;
    setZustand("laeuft");
    // iPhones melden HEIC-Fotos teils ohne Typ
    const typ = f.type || (/\.heic$/i.test(f.name) ? "image/heic" : "");
    const v = await scheinUploadVorbereiten(typ, f.size);
    if (!v.ok) return setZustand(v.meldung);
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", f);
    const res = await fetch(v.url, { method: "PUT", body, headers: { "x-upsert": "false" } }).catch(() => null);
    if (!res?.ok) return setZustand("Upload fehlgeschlagen. Bitte noch einmal versuchen.");
    setDatei({ pfad: v.pfad, name: f.name });
    setZustand("");
  }

  const meldung = zustand && zustand !== "laeuft" ? zustand : fehler;
  return (
    <div>
      <input type="hidden" name={name} value={datei?.pfad ?? ""} />
      <p className="label" id={`${id}-titel`}>
        Fahrzeugschein {pflicht ? null : <span className="font-normal text-grau">(optional)</span>}
      </p>
      <p className="mb-3 text-sm text-grau">
        Foto der Vorderseite (Zulassungsbescheinigung Teil I) oder PDF. Daraus übernehmen wir Fahrzeug-Ident-Nummer, Schlüsselnummern und Motorkennung, damit die richtigen
        Teile bereitliegen. Name und Anschrift des Halters brauchen wir dafür nicht, die dürfen Sie abdecken. Das Foto löschen wir, sobald wir die Angaben übernommen haben.
      </p>
      <div className="knopfreihe">
        <label className="knopf knopf-rahmen cursor-pointer">
          Foto aufnehmen
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} aria-describedby={`${id}-titel`} />
        </label>
        <label className="knopf knopf-rahmen cursor-pointer">
          Datei wählen
          <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} aria-describedby={`${id}-titel`} />
        </label>
      </div>
      <p className={`mt-2 text-sm ${meldung ? "text-fehler" : ""}`} role="status">
        {zustand === "laeuft" ? (
          "Wird hochgeladen …"
        ) : datei ? (
          <span className="inline-flex items-center gap-2">
            <Haken className="size-4" /> {datei.name}
          </span>
        ) : (
          meldung ?? ""
        )}
      </p>
    </div>
  );
}
