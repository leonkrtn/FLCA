import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { blattAufteilen, druckLayout, istDruckLayout, MARKE, MARKEN, QR, qrInhalt, qrLesen, type Rechteck, umbrechen } from "./blatt";
import { abbilden, auswerten, blattFinden, type Bild, entzerren, grau, homographie, type Matrix, umkehren } from "./erkennen";

const DRUCK = "0b6f6c1e-6a1d-4c51-9b0e-2f7c1d9a4e11";

type Strich = { von: { x: number; y: number }; nach: { x: number; y: number }; dicke: number };

/**
 * Zeichnet ein Blatt wie gedruckt und dann „fotografiert“: jeder Bildpunkt wird über die Umkehrung von `h`
 * (mm → Bild) auf das Blatt zurückgerechnet und bekommt die Farbe, die dort gedruckt bzw. geschrieben ist.
 */
function blattBild(breite: number, hoehe: number, h: Matrix, kaesten: Rechteck[], striche: Strich[], seite = 1, hell = 245): Bild {
  const qr = QRCode.create(qrInhalt("https://flc.example", DRUCK, seite), { errorCorrectionLevel: "M" }).modules;
  const zurueck = umkehren(h)!;
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  const abstand = (p: { x: number; y: number }, s: Strich) => {
    const dx = s.nach.x - s.von.x;
    const dy = s.nach.y - s.von.y;
    const t = Math.max(0, Math.min(1, ((p.x - s.von.x) * dx + (p.y - s.von.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p.x - (s.von.x + t * dx), p.y - (s.von.y + t * dy));
  };
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const p = abbilden(zurueck, { x: x + 0.5, y: y + 0.5 });
      let v = p.x < 0 || p.y < 0 || p.x > 210 || p.y > 297 ? 90 : hell;
      if (MARKEN.some((m) => Math.abs(p.x - m.x) <= MARKE / 2 && Math.abs(p.y - m.y) <= MARKE / 2)) v = 20;
      if (p.x >= QR.x && p.x < QR.x + QR.b && p.y >= QR.y && p.y < QR.y + QR.h) {
        const c = Math.floor(((p.x - QR.x) / QR.b) * qr.size);
        const r = Math.floor(((p.y - QR.y) / QR.h) * qr.size);
        if (qr.get(r, c)) v = 20;
      }
      // Ruhezone um den QR-Code weiß lassen, sonst nur Kastenränder und Striche
      for (const k of kaesten) {
        const aussen = p.x >= k.x && p.x <= k.x + k.b && p.y >= k.y && p.y <= k.y + k.h;
        const drin = p.x >= k.x + 0.3 && p.x <= k.x + k.b - 0.3 && p.y >= k.y + 0.3 && p.y <= k.y + k.h - 0.3;
        if (aussen && !drin) v = 30;
      }
      if (striche.some((s) => abstand(p, s) <= s.dicke / 2)) v = 40;
      const o = (y * breite + x) * 4;
      daten[o] = v;
      daten[o + 1] = v;
      daten[o + 2] = v;
      daten[o + 3] = 255;
    }
  }
  return { daten, breite, hoehe };
}

/** Kreuz in einem Kasten, wie mit dem Kuli gemacht */
const kreuz = (k: Rechteck): Strich[] => [
  { von: { x: k.x + 1, y: k.y + 1 }, nach: { x: k.x + k.b - 1, y: k.y + k.h - 1 }, dicke: 0.6 },
  { von: { x: k.x + k.b - 1, y: k.y + 1 }, nach: { x: k.x + 1, y: k.y + k.h - 1 }, dicke: 0.6 },
];
/** Haken (✓) */
const haken = (k: Rechteck): Strich[] => [
  { von: { x: k.x + 1.2, y: k.y + 3.2 }, nach: { x: k.x + 2.6, y: k.y + 4.8 }, dicke: 0.6 },
  { von: { x: k.x + 2.6, y: k.y + 4.8 }, nach: { x: k.x + 5.2, y: k.y + 0.8 }, dicke: 0.6 },
];

const punkte = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, text: `Schritt ${i + 1}: Öl ablassen und Filter wechseln`, erledigt: false }));

/** Lage des Blatts im Bild: etwa 6 px/mm, gedreht, verschoben und leicht perspektivisch (Handy schräg). */
function schraeg(grad: number, perspektive = 0, versatz = { x: 140, y: 90 }): Matrix {
  const w = (grad * Math.PI) / 180;
  const s = 6;
  const ecken = [
    { x: 0, y: 0 },
    { x: 210, y: 0 },
    { x: 210, y: 297 },
    { x: 0, y: 297 },
  ];
  const nach = ecken.map((p, i) => {
    const x = p.x * s;
    const y = p.y * s;
    const gedreht = { x: x * Math.cos(w) - y * Math.sin(w) + versatz.x, y: x * Math.sin(w) + y * Math.cos(w) + versatz.y };
    // oben etwas schmaler als unten
    if (i < 2) gedreht.x += (i === 0 ? 1 : -1) * perspektive;
    return gedreht;
  });
  return homographie(ecken.map((von, i) => ({ von, nach: nach[i] })))!;
}

describe("Blatt", () => {
  it("bricht nach Wörtern um und kürzt sehr lange Texte", () => {
    expect(umbrechen("Räder abnehmen und Bremsen prüfen", 12)).toEqual(["Räder", "abnehmen und", "Bremsen", "prüfen"]);
    const lang = umbrechen("wort ".repeat(200), 20, 3);
    expect(lang).toHaveLength(3);
    expect(lang[2].endsWith("…")).toBe(true);
    expect(umbrechen("")).toEqual([""]);
  });

  it("verteilt viele Punkte auf mehrere Seiten, der Abschluss steht auf der letzten", () => {
    const viele = Array.from({ length: 40 }, (_, i) => ({ id: String(i), text: `Punkt ${i}`, erledigt: false }));
    const seiten = blattAufteilen(viele);
    expect(seiten.length).toBeGreaterThan(1);
    expect(seiten.flatMap((s) => s.zeilen).map((z) => z.id)).toEqual(viele.map((p) => p.id));
    expect(seiten.slice(0, -1).every((s) => !s.abschluss)).toBe(true);
    expect(seiten.at(-1)!.abschluss).not.toBeNull();
    for (const s of seiten) for (const z of s.zeilen) expect(z.y + z.hoehe).toBeLessThanOrEqual(272);
  });

  it("ohne Punkte gibt es eine Seite mit Abschluss", () => {
    const seiten = blattAufteilen([]);
    expect(seiten).toHaveLength(1);
    expect(seiten[0].abschluss).not.toBeNull();
  });

  it("liest die Adresse im QR-Code und prüft gespeicherte Layouts", () => {
    expect(qrLesen(qrInhalt("https://www.example.de/", DRUCK, 2))).toEqual({ druckId: DRUCK, seite: 2 });
    expect(qrLesen("https://example.de/g/INV-0001")).toBeNull();
    expect(istDruckLayout(druckLayout(blattAufteilen(punkte)))).toBe(true);
    expect(istDruckLayout({ version: 1, seiten: [{ kaesten: [{ id: 1 }] }] })).toBe(false);
  });
});

describe("Scan erkennen", () => {
  const seiten = blattAufteilen(punkte);
  const layout = druckLayout(seiten);
  const kaesten = layout.seiten[0].kaesten;
  // Angekreuzt: 0 (Kreuz), 2 (Haken), 5 (Kreuz) und „alles erledigt“
  const striche = [...kreuz(kaesten[0].r), ...haken(kaesten[2].r), ...kreuz(kaesten[5].r), ...kreuz(layout.seiten[0].fertig!)];
  // Etwas Handschrift in den Bemerkungen
  const notiz = layout.seiten[0].notizen!;
  striche.push({ von: { x: notiz.x + 5, y: notiz.y + 5 }, nach: { x: notiz.x + 60, y: notiz.y + 6 }, dicke: 0.5 });

  it("findet Ausdruck, Seite und Haken auf einem schräg fotografierten Blatt", () => {
    const bild = blattBild(1500, 2050, schraeg(3, 25), [...kaesten.map((k) => k.r), layout.seiten[0].fertig!], striche);
    const g = blattFinden(bild);
    if ("fehler" in g) throw new Error(g.fehler);
    expect(g.qr.druckId).toBe(DRUCK);
    expect(g.qr.seite).toBe(1);
    expect(g.lage.marken).toBe(4);
    const a = auswerten(bild, grau(bild), g.lage, layout.seiten[0]);
    expect(a.kaesten.map((k) => k.stand)).toEqual(["ja", "nein", "ja", "nein", "nein", "ja", "nein", "nein"]);
    expect(a.fertig?.stand).toBe("ja");
    expect(a.notizen).toBe(true);
  });

  it("liest auch ein auf dem Kopf liegendes, graues Blatt ohne Notizen", () => {
    const leer = [...kreuz(kaesten[1].r)];
    // auf dem Kopf: Die obere linke Ecke des Blatts liegt unten rechts im Bild
    const bild = blattBild(1500, 2050, schraeg(181, 0, { x: 1400, y: 1900 }), [...kaesten.map((k) => k.r), layout.seiten[0].fertig!], leer, 1, 190);
    const g = blattFinden(bild);
    if ("fehler" in g) throw new Error(g.fehler);
    const a = auswerten(bild, grau(bild), g.lage, layout.seiten[0]);
    expect(a.kaesten.map((k) => k.stand)).toEqual(["nein", "ja", "nein", "nein", "nein", "nein", "nein", "nein"]);
    expect(a.fertig?.stand).toBe("nein");
    expect(a.notizen).toBe(false);
  });

  it("meldet ein Bild ohne QR-Code", () => {
    const bild: Bild = { daten: new Uint8ClampedArray(200 * 200 * 4).fill(255), breite: 200, hoehe: 200 };
    expect("fehler" in blattFinden(bild)).toBe(true);
  });

  it("rückt einen Ausschnitt gerade", () => {
    const h = schraeg(3, 25);
    const bild = blattBild(1500, 2050, h, [], []);
    const marke = { x: 10, y: 10, b: 8, h: 8 };
    const aus = entzerren(bild, h, marke, 4);
    expect(aus.breite).toBe(32);
    // Mitte der Marke ist dunkel
    expect(aus.daten[(16 * 32 + 16) * 4]).toBeLessThan(60);
  });
});
