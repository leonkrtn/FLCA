"use client";

import Link from "next/link";
import { useState } from "react";
import { Kamera } from "@/components/icons";
import type { Rechteck } from "@/lib/ablauf/blatt";
import { type Auswertung, auswerten, type Bild, blattFinden, entzerren, grau, type Lage } from "@/lib/ablauf/erkennen";
import { ablaufUploadAdresse, type ScanVorlage, scanUebernehmen, scanVorlage } from "@/lib/aktionen/ablauf";

/**
 * Ausgefüllte Ablaufpläne einlesen: Fotos oder Scans (auch mehrseitige PDFs vom Scanner) wählen, jede Seite wird
 * im Browser erkannt (QR-Code, Ecken, Haken). Danach steht je Seite da, was erkannt wurde, mit einem Ausschnitt
 * jedes Kastens zum Gegenprüfen; Unsicheres ist markiert. Erst „Übernehmen“ speichert: Bild der Seite, Ausschnitt
 * der Bemerkungen und die Haken.
 */

/** Längste Seite beim Auswerten: genug für Haken und QR-Code, schnell genug fürs Handy. */
const MAX_KANTE = 2600;

type Fertig = { meldung: string; planId?: string };
type Seite = {
  schluessel: string;
  name: string;
  fehler?: string;
  bild?: Bild;
  lage?: Lage;
  druckId?: string;
  vorlage?: ScanVorlage;
  auswertung?: Auswertung;
  ausschnitte?: Record<string, string>;
  notizen?: string;
  haken?: Record<string, boolean>;
  fertig?: boolean;
  laeuft?: boolean;
  erledigt?: Fertig;
};

function alsCanvas(bild: Bild): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = bild.breite;
  c.height = bild.hoehe;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(bild.daten), bild.breite, bild.hoehe), 0, 0);
  return c;
}

/** Beliebige Quelle auf höchstens MAX_KANTE verkleinern und als Pixel holen. */
function pixel(quelle: CanvasImageSource, breite: number, hoehe: number): Bild {
  const f = Math.min(1, MAX_KANTE / Math.max(breite, hoehe));
  const c = document.createElement("canvas");
  c.width = Math.round(breite * f);
  c.height = Math.round(hoehe * f);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(quelle, 0, 0, c.width, c.height);
  return { daten: ctx.getImageData(0, 0, c.width, c.height).data, breite: c.width, hoehe: c.height };
}

async function seitenAus(datei: File): Promise<Bild[]> {
  if (datei.type === "application/pdf" || /\.pdf$/i.test(datei.name)) {
    const { pdfBilder } = await import("@/lib/ablauf/pdf-bilder");
    const seiten = await pdfBilder(await datei.arrayBuffer());
    return Promise.all(
      seiten.map(async (s) => {
        if (s.art === "roh") return s.bild.breite * s.bild.hoehe > MAX_KANTE * MAX_KANTE ? pixel(alsCanvas(s.bild), s.bild.breite, s.bild.hoehe) : s.bild;
        const bm = await createImageBitmap(s.blob);
        return pixel(bm, bm.width, bm.height);
      }),
    );
  }
  // Fotos vom iPhone tragen die Drehung in den EXIF-Daten; createImageBitmap berücksichtigt sie.
  const bm = await createImageBitmap(datei, { imageOrientation: "from-image" });
  return [pixel(bm, bm.width, bm.height)];
}

function jpeg(bild: Bild, qualitaet = 0.82, maxKante = 2000): Promise<Blob> {
  const f = Math.min(1, maxKante / Math.max(bild.breite, bild.hoehe));
  const c = document.createElement("canvas");
  c.width = Math.round(bild.breite * f);
  c.height = Math.round(bild.hoehe * f);
  c.getContext("2d")!.drawImage(alsCanvas(bild), 0, 0, c.width, c.height);
  return new Promise((ok, nein) => c.toBlob((b) => (b ? ok(b) : nein(new Error("Bild ließ sich nicht speichern."))), "image/jpeg", qualitaet));
}

const umKasten = (r: Rechteck): Rechteck => ({ x: r.x - 2, y: r.y - 2, b: r.b + 4, h: r.h + 4 });

async function hochladen(ordner: "scans" | "notizen", blob: Blob): Promise<string> {
  const a = await ablaufUploadAdresse(ordner, "image/jpeg");
  if (!a.ok) throw new Error(a.meldung);
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", blob);
  const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
  if (!res?.ok) throw new Error("Upload fehlgeschlagen.");
  return a.pfad;
}

export function ScanEinlesen() {
  const [seiten, setSeiten] = useState<Seite[]>([]);
  const [lesen, setLesen] = useState(false);
  const aendern = (schluessel: string, f: (s: Seite) => Seite) => setSeiten((alle) => alle.map((s) => (s.schluessel === schluessel ? f(s) : s)));

  async function dateienLesen(dateien: FileList | null) {
    if (!dateien?.length) return;
    setLesen(true);
    for (const datei of Array.from(dateien)) {
      let bilder: Bild[] = [];
      try {
        bilder = await seitenAus(datei);
      } catch (e) {
        setSeiten((alle) => [...alle, { schluessel: crypto.randomUUID(), name: datei.name, fehler: e instanceof Error ? e.message : "Datei ließ sich nicht lesen." }]);
        continue;
      }
      for (const [i, bild] of bilder.entries()) {
        const name = bilder.length > 1 ? `${datei.name}, Seite ${i + 1}` : datei.name;
        const schluessel = crypto.randomUUID();
        // Kurz Luft holen, damit die Seite beim Rechnen nicht einfriert
        await new Promise((r) => setTimeout(r, 0));
        const g = blattFinden(bild);
        if ("fehler" in g) {
          setSeiten((alle) => [...alle, { schluessel, name, fehler: g.fehler }]);
          continue;
        }
        const v = await scanVorlage(g.qr.druckId, g.qr.seite);
        if (!v.ok) {
          setSeiten((alle) => [...alle, { schluessel, name, fehler: v.meldung }]);
          continue;
        }
        const a = auswerten(bild, grau(bild), g.lage, v.vorlage.layout);
        const ausschnitte: Record<string, string> = {};
        for (const k of v.vorlage.layout.kaesten) ausschnitte[k.id] = alsCanvas(entzerren(bild, g.lage.h, umKasten(k.r), 8)).toDataURL("image/png");
        if (v.vorlage.layout.fertig) ausschnitte.fertig = alsCanvas(entzerren(bild, g.lage.h, umKasten(v.vorlage.layout.fertig), 8)).toDataURL("image/png");
        const notizen = v.vorlage.layout.notizen && a.notizen ? alsCanvas(entzerren(bild, g.lage.h, v.vorlage.layout.notizen, 5)).toDataURL("image/jpeg", 0.85) : undefined;
        const haken = Object.fromEntries(a.kaesten.map((k) => [k.id, k.stand === "ja"]));
        setSeiten((alle) => [
          ...alle,
          { schluessel, name, bild, lage: g.lage, druckId: g.qr.druckId, vorlage: v.vorlage, auswertung: a, ausschnitte, notizen, haken, fertig: a.fertig?.stand === "ja" },
        ]);
      }
    }
    setLesen(false);
  }

  async function uebernehmen(s: Seite) {
    if (!s.bild || !s.lage || !s.vorlage || !s.druckId) return;
    aendern(s.schluessel, (x) => ({ ...x, laeuft: true }));
    try {
      const pfad = await hochladen("scans", await jpeg(s.bild));
      // Die Bemerkungen immer als eigener Ausschnitt, auch wenn nichts erkannt wurde: Wer nachsehen will, findet ihn
      const notizenPfad = s.vorlage.layout.notizen ? await hochladen("notizen", await jpeg(entzerren(s.bild, s.lage.h, s.vorlage.layout.notizen, 6), 0.85, 1400)) : null;
      const e = await scanUebernehmen(s.druckId, s.vorlage.seite, {
        haken: s.haken ?? {},
        fertig: Boolean(s.fertig),
        pfad,
        notizenPfad,
        ergebnis: { marken: s.lage.marken, notizen: s.auswertung?.notizen ?? false, anteile: Object.fromEntries((s.auswertung?.kaesten ?? []).map((k) => [k.id, k.anteil])) },
      });
      aendern(s.schluessel, (x) => ({ ...x, laeuft: false, ...(e.status === "ok" ? { erledigt: { meldung: e.meldung ?? "Übernommen.", planId: e.daten?.planId as string | undefined } } : { fehler: e.meldung }) }));
    } catch (e) {
      aendern(s.schluessel, (x) => ({ ...x, laeuft: false, fehler: e instanceof Error ? e.message : "Das hat nicht geklappt." }));
    }
  }

  return (
    <div className="grid gap-6">
      <div className="bg-weiss p-4 md:p-6">
        <p className="mb-4 max-w-2xl text-grau">
          Scan (JPG, PNG oder PDF vom Scanner, auch mehrere Seiten) oder Foto vom Handy wählen. Das Blatt muss ganz zu sehen sein, mit den vier schwarzen Ecken und dem QR-Code. Erkannt wird hier im Browser, gespeichert erst mit „Übernehmen“.
        </p>
        <div className="knopfreihe">
          <label className={`knopf knopf-dunkel cursor-pointer ${lesen ? "cursor-progress opacity-60" : ""}`}>
            {lesen ? "Wird gelesen …" : "Dateien wählen"}
            <input type="file" multiple accept="image/*,application/pdf" className="sr-only" disabled={lesen} onChange={(e) => void dateienLesen(e.target.files).finally(() => (e.target.value = ""))} />
          </label>
          <label className="knopf knopf-rahmen cursor-pointer">
            <Kamera /> Foto aufnehmen
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={lesen} onChange={(e) => void dateienLesen(e.target.files).finally(() => (e.target.value = ""))} />
          </label>
        </div>
      </div>

      {seiten.map((s) => (
        <section key={s.schluessel} className="bg-weiss p-4 md:p-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {s.vorlage ? `${s.vorlage.plan.nummer} · ${s.vorlage.plan.titel}` : s.name}
            </h2>
            {s.vorlage ? (
              <span className="text-sm text-grau">
                Seite {s.vorlage.seite} von {s.vorlage.seiten} · gedruckt {s.vorlage.gedruckt} · {s.name}
              </span>
            ) : null}
          </div>
          {s.fehler ? <p className="mb-3 font-semibold text-rot">{s.fehler}</p> : null}
          {s.erledigt ? (
            <p className="font-semibold text-ok">
              {s.erledigt.meldung}{" "}
              {s.erledigt.planId ? (
                <Link href={`/admin/ablaufplaene/${s.erledigt.planId}`} className="font-normal text-tinte underline">
                  Plan öffnen
                </Link>
              ) : null}
            </p>
          ) : s.vorlage && s.auswertung ? (
            <>
              {s.lage && s.lage.marken < 4 ? (
                <p className="mb-3 text-sm text-warnung">
                  Nur {s.lage.marken} von 4 Ecken gefunden. Die Lage ist geschätzt, bitte jeden Kasten genau prüfen.
                </p>
              ) : null}
              {s.vorlage.plan.erledigt ? <p className="mb-3 text-sm text-grau">Der Plan ist schon abgeschlossen; Haken werden trotzdem übernommen.</p> : null}
              <ul className="divide-y divide-linie">
                {s.vorlage.punkte.map((p) => {
                  const k = s.auswertung!.kaesten.find((x) => x.id === p.id);
                  const appHaken = p.erledigt && !p.per_scan;
                  return (
                    <li key={p.id} className={`flex items-center gap-3 py-2 ${k?.stand === "unsicher" ? "bg-kreide px-2" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.ausschnitte?.[p.id]} alt="Kasten auf dem Blatt" className="size-12 shrink-0 border border-linie" />
                      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          className="size-5 shrink-0 accent-tinte"
                          checked={appHaken || Boolean(s.haken?.[p.id])}
                          disabled={appHaken}
                          onChange={(e) => aendern(s.schluessel, (x) => ({ ...x, haken: { ...x.haken, [p.id]: e.target.checked } }))}
                        />
                        <span className="min-w-0">
                          {p.text}
                          <span className="block text-xs text-grau">
                            {appHaken ? "in der App schon abgehakt" : k?.stand === "unsicher" ? "unsicher, bitte prüfen" : k?.stand === "ja" ? "angekreuzt erkannt" : "leer erkannt"}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {s.vorlage.layout.fertig ? (
                <div className={`mt-3 flex items-center gap-3 border-t border-linie pt-3 ${s.auswertung.fertig?.stand === "unsicher" ? "bg-kreide px-2" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.ausschnitte?.fertig} alt="Kasten „Alle Punkte erledigt“" className="size-12 shrink-0 border border-linie" />
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                    <input type="checkbox" className="size-5 accent-tinte" checked={Boolean(s.fertig)} onChange={(e) => aendern(s.schluessel, (x) => ({ ...x, fertig: e.target.checked }))} />
                    Alle Punkte erledigt (Plan abschließen)
                  </label>
                </div>
              ) : null}
              {s.notizen ? (
                <div className="mt-4">
                  <p className="text-sm font-semibold">Bemerkungen auf dem Blatt</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.notizen} alt="Handschriftliche Bemerkungen" className="mt-1 w-full max-w-3xl border border-linie" />
                </div>
              ) : null}
              <div className="mt-4 knopfreihe">
                <button type="button" disabled={s.laeuft} onClick={() => void uebernehmen(s)} className={`knopf knopf-dunkel ${s.laeuft ? "cursor-progress opacity-60" : ""}`}>
                  {s.laeuft ? "Wird übernommen …" : "Übernehmen"}
                </button>
                <button type="button" disabled={s.laeuft} onClick={() => setSeiten((alle) => alle.filter((x) => x.schluessel !== s.schluessel))} className="knopf knopf-rahmen">
                  Verwerfen
                </button>
              </div>
            </>
          ) : null}
        </section>
      ))}
    </div>
  );
}
