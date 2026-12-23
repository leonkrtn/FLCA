"use client";

import jsQR from "jsqr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { inventarAusText } from "@/lib/geraete/regeln";

/**
 * QR-Code am Gerät scannen, in der App selbst: Die Kamera des iPhones öffnet Links in Safari, dort ist man aber
 * nicht angemeldet (die Web-App auf dem Home-Bildschirm hat ihre eigene Anmeldung). Erkannt wird mit jsQR auf
 * einem Canvas, weil Safari keinen BarcodeDetector hat. Daneben geht die Inventarnummer auch per Hand.
 */
export function Scanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const strom = useRef<MediaStream | null>(null);
  const [an, setAn] = useState(false);
  const [meldung, setMeldung] = useState("");
  const [eingabe, setEingabe] = useState("");

  const stopp = () => {
    strom.current?.getTracks().forEach((t) => t.stop());
    strom.current = null;
    setAn(false);
  };

  const oeffnen = (nummer: string) => {
    stopp();
    router.push(`/g/${encodeURIComponent(nummer)}`);
  };

  useEffect(() => {
    if (!an) return;
    let laeuft = true;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const schritt = () => {
      if (!laeuft) return;
      const v = video.current;
      if (v && ctx && v.readyState >= 2 && v.videoWidth) {
        // Verkleinert lesen: schneller, und QR-Codes auf Aufklebern sind groß genug
        const f = Math.min(1, 640 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * f);
        canvas.height = Math.round(v.videoHeight * f);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const bild = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(bild.data, bild.width, bild.height, { inversionAttempts: "dontInvert" });
        if (code?.data) {
          const nummer = inventarAusText(code.data);
          if (nummer) {
            navigator.vibrate?.(40);
            oeffnen(nummer);
            return;
          }
          setMeldung("Das ist kein Geräte-Code.");
        }
      }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
    return () => {
      laeuft = false;
    };
    // oeffnen ändert sich nicht sinnvoll; nur bei an/aus neu starten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [an]);

  useEffect(() => stopp, []);

  const starten = async () => {
    setMeldung("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setMeldung("Die Kamera ist hier nicht verfügbar. Bitte die Nummer unten eingeben.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      strom.current = s;
      setAn(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch {
      setMeldung("Kein Zugriff auf die Kamera. In den Einstellungen des iPhones erlauben oder die Nummer unten eingeben.");
    }
  };

  return (
    <div className="grid gap-3">
      {an ? (
        <div className="relative overflow-hidden rounded-lg bg-tinte">
          <video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" />
          <div className="pointer-events-none absolute inset-[18%] rounded-lg border-2 border-hell/80" />
          <button type="button" onClick={stopp} className="knopf knopf-klein absolute bottom-3 right-3 bg-hell text-tinte">
            Abbrechen
          </button>
        </div>
      ) : (
        <button type="button" onClick={starten} className="knopf knopf-dunkel w-full">
          QR-Code scannen
        </button>
      )}
      {meldung ? <p className="text-sm text-fehler">{meldung}</p> : null}
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const nr = inventarAusText(eingabe);
          if (nr) oeffnen(nr);
          else setMeldung("Bitte eine Inventarnummer wie INV-0007 eingeben.");
        }}
      >
        <input value={eingabe} onChange={(e) => setEingabe(e.target.value)} placeholder="z. B. INV-0007" className="feld min-w-0 flex-1" aria-label="Inventarnummer" autoCapitalize="characters" />
        <button type="submit" className="knopf knopf-rahmen !w-auto">
          Öffnen
        </button>
      </form>
    </div>
  );
}
