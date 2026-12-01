import jsQR from "jsqr";
import { type DruckSeite, MARKE, MARKEN, type Punkt, QR, qrLesen, type Rechteck } from "./blatt";

/**
 * Liest ein eingescanntes oder fotografiertes Blatt eines Ablaufplans: findet den QR-Code (welcher Ausdruck,
 * welche Seite), daraus und aus den vier Ecken-Marken die Lage des Blatts im Bild (Homographie von Millimetern
 * auf Bildpunkte, auch bei schräg gehaltenem Handy), und misst dann, wie viel Tinte in jedem Kasten ist.
 *
 * Feste Regeln, kein KI-Dienst: Was nicht eindeutig ist, kommt als „unsicher“ zurück und wird vor dem
 * Übernehmen gezeigt. Ohne Abhängigkeiten außer jsQR, läuft im Browser (Einlesen) und in den Tests.
 */

export type Bild = { daten: Uint8ClampedArray; breite: number; hoehe: number };
/** 3 × 3, zeilenweise, mm → Bildpunkte */
export type Matrix = number[];
export type Stand = "ja" | "nein" | "unsicher";

/** Ab diesem Anteil dunkler Punkte im Inneren gilt ein Kasten als angekreuzt, bis zum unteren als leer. */
export const JA_AB = 0.1;
export const NEIN_BIS = 0.035;

export function stand(anteil: number): Stand {
  return anteil >= JA_AB ? "ja" : anteil <= NEIN_BIS ? "nein" : "unsicher";
}

/** Helligkeit je Bildpunkt (0 = schwarz, 255 = weiß). */
export function grau(bild: Bild): Uint8Array {
  const g = new Uint8Array(bild.breite * bild.hoehe);
  const d = bild.daten;
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return g;
}

// ---------------------------------------------------------------------------
// Homographie
// ---------------------------------------------------------------------------

export function abbilden(h: Matrix, p: Punkt): Punkt {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

function mal(a: Matrix, b: Matrix): Matrix {
  const c = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) c[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return c;
}

export function umkehren(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

/** Verschiebt auf den Schwerpunkt und skaliert auf mittleren Abstand √2 (rechnet stabiler). */
function normierung(punkte: Punkt[]): Matrix {
  const mx = punkte.reduce((s, p) => s + p.x, 0) / punkte.length;
  const my = punkte.reduce((s, p) => s + p.y, 0) / punkte.length;
  const d = punkte.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / punkte.length || 1;
  const k = Math.SQRT2 / d;
  return [k, 0, -k * mx, 0, k, -k * my, 0, 0, 1];
}

/** Löst A·x = b (n × n) mit Spaltenpivotsuche; null, wenn singulär. */
function loesen(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((z, i) => [...z, b[i]]);
  for (let s = 0; s < n; s++) {
    let p = s;
    for (let z = s + 1; z < n; z++) if (Math.abs(m[z][s]) > Math.abs(m[p][s])) p = z;
    if (Math.abs(m[p][s]) < 1e-12) return null;
    [m[s], m[p]] = [m[p], m[s]];
    for (let z = 0; z < n; z++) {
      if (z === s) continue;
      const f = m[z][s] / m[s][s];
      for (let k = s; k <= n; k++) m[z][k] -= f * m[s][k];
    }
  }
  return m.map((z, i) => z[n] / z[i]);
}

/**
 * Homographie aus mindestens vier Punktpaaren (mm → Bild), bei mehr nach kleinsten Quadraten. `gewicht` lässt
 * verlässliche Paare (die großen Ecken-Marken) stärker zählen als die Ecken des kleinen QR-Codes.
 */
export function homographie(paare: { von: Punkt; nach: Punkt; gewicht?: number }[]): Matrix | null {
  if (paare.length < 4) return null;
  const tv = normierung(paare.map((p) => p.von));
  const tn = normierung(paare.map((p) => p.nach));
  const ata = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
  const atb = new Array<number>(8).fill(0);
  for (const p of paare) {
    const v = abbilden(tv, p.von);
    const n = abbilden(tn, p.nach);
    const w = p.gewicht ?? 1;
    const zeilen: [number[], number][] = [
      [[v.x, v.y, 1, 0, 0, 0, -v.x * n.x, -v.y * n.x], n.x],
      [[0, 0, 0, v.x, v.y, 1, -v.x * n.y, -v.y * n.y], n.y],
    ];
    for (const [z, rechts] of zeilen) {
      for (let i = 0; i < 8; i++) {
        atb[i] += w * z[i] * rechts;
        for (let j = 0; j < 8; j++) ata[i][j] += w * z[i] * z[j];
      }
    }
  }
  const h = loesen(ata, atb);
  const tnInv = umkehren(tn);
  if (!h || !tnInv) return null;
  const ergebnis = mal(mal(tnInv, [...h, 1]), tv);
  return ergebnis.map((x) => x / ergebnis[8]);
}

// ---------------------------------------------------------------------------
// QR-Code und Ecken-Marken
// ---------------------------------------------------------------------------

export type QrFund = { druckId: string; seite: number; text: string; ecken: [Punkt, Punkt, Punkt, Punkt] };

/** QR-Code des Blatts suchen; null, wenn keiner da ist oder er nicht zu einem Ablaufplan gehört. */
export function qrSuchen(bild: Bild): QrFund | null {
  const code = jsQR(bild.daten, bild.breite, bild.hoehe);
  if (!code) return null;
  const inhalt = qrLesen(code.data);
  if (!inhalt) return null;
  const l = code.location;
  return { ...inhalt, text: code.data, ecken: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner] };
}

/** Schwelle nach Otsu: trennt dunkel und hell im Ausschnitt bestmöglich. */
function otsu(werte: Uint8Array | number[]): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of werte) hist[v]++;
  const n = werte.length;
  let summe = 0;
  for (let i = 0; i < 256; i++) summe += i * hist[i];
  let sb = 0;
  let wb = 0;
  let beste = 0;
  let schwelle = 127;
  for (let t = 0; t < 256; t++) {
    wb += hist[t];
    if (!wb) continue;
    const wf = n - wb;
    if (!wf) break;
    sb += t * hist[t];
    const mb = sb / wb;
    const mf = (summe - sb) / wf;
    const zwischen = wb * wf * (mb - mf) * (mb - mf);
    if (zwischen > beste) {
      beste = zwischen;
      schwelle = t;
    }
  }
  return schwelle;
}

/**
 * Volles dunkles Quadrat in der Nähe der erwarteten Stelle: zusammenhängende dunkle Fläche in passender Größe,
 * annähernd quadratisch und gut gefüllt (der Rahmen eines Kastens oder ein Buchstabe fällt so heraus).
 */
export function markeSuchen(g: Uint8Array, breite: number, hoehe: number, mitte: Punkt, pxProMm: number): Punkt | null {
  const r = Math.round(22 * pxProMm);
  const x0 = Math.max(0, Math.round(mitte.x) - r);
  const y0 = Math.max(0, Math.round(mitte.y) - r);
  const x1 = Math.min(breite, Math.round(mitte.x) + r);
  const y1 = Math.min(hoehe, Math.round(mitte.y) + r);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 4 || h < 4) return null;
  const fenster = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) fenster.set(g.subarray((y0 + y) * breite + x0, (y0 + y) * breite + x1), y * w);
  const schwelle = otsu(fenster);
  const marke = new Int32Array(w * h);
  const stapel = new Int32Array(w * h);
  const erwartet = MARKE * pxProMm;
  let beste: { p: Punkt; abstand: number } | null = null;
  let nr = 0;
  for (let start = 0; start < fenster.length; start++) {
    if (marke[start] || fenster[start] > schwelle) continue;
    nr++;
    let oben = 0;
    stapel[oben++] = start;
    marke[start] = nr;
    let flaeche = 0;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (oben) {
      const i = stapel[--oben];
      const x = i % w;
      const y = (i - x) / w;
      flaeche++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const nachbarn = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const n of nachbarn) {
        if (n >= 0 && !marke[n] && fenster[n] <= schwelle) {
          marke[n] = nr;
          stapel[oben++] = n;
        }
      }
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const seite = Math.sqrt(flaeche);
    if (seite < erwartet * 0.55 || seite > erwartet * 1.6) continue;
    if (bw / bh < 0.5 || bw / bh > 2) continue;
    if (flaeche / (bw * bh) < 0.45) continue;
    const p = { x: x0 + sx / flaeche + 0.5, y: y0 + sy / flaeche + 0.5 };
    const abstand = Math.hypot(p.x - mitte.x, p.y - mitte.y);
    if (!beste || abstand < beste.abstand) beste = { p, abstand };
  }
  return beste?.p ?? null;
}

export type Lage = { h: Matrix; marken: number; pxProMm: number };

/**
 * Lage des Blatts im Bild. Der QR-Code gibt eine erste Schätzung, mit ihr werden die Ecken-Marken gesucht; aus
 * allen gefundenen Punkten (Marken zählen vierfach) wird die Homographie gerechnet.
 */
export function ausrichten(bild: Bild, g: Uint8Array, qr: QrFund): Lage | null {
  const qrEcken: Punkt[] = [
    { x: QR.x, y: QR.y },
    { x: QR.x + QR.b, y: QR.y },
    { x: QR.x + QR.b, y: QR.y + QR.h },
    { x: QR.x, y: QR.y + QR.h },
  ];
  const paare = qrEcken.map((von, i) => ({ von, nach: qr.ecken[i], gewicht: 1 }));
  const grob = homographie(paare);
  if (!grob) return null;
  const seiten = qr.ecken.map((p, i) => Math.hypot(p.x - qr.ecken[(i + 1) % 4].x, p.y - qr.ecken[(i + 1) % 4].y));
  const pxProMm = seiten.reduce((s, x) => s + x, 0) / 4 / QR.b;
  let marken = 0;
  for (const m of MARKEN) {
    const gefunden = markeSuchen(g, bild.breite, bild.hoehe, abbilden(grob, m), pxProMm);
    if (gefunden) {
      marken++;
      paare.push({ von: m, nach: gefunden, gewicht: 4 });
    }
  }
  const h = marken ? homographie(paare) : grob;
  return h ? { h, marken, pxProMm } : null;
}

// ---------------------------------------------------------------------------
// Kästen auswerten
// ---------------------------------------------------------------------------

function wert(g: Uint8Array, breite: number, hoehe: number, p: Punkt): number | null {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  if (x < 0 || y < 0 || x >= breite || y >= hoehe) return null;
  return g[y * breite + x];
}

function proben(g: Uint8Array, breite: number, hoehe: number, h: Matrix, r: Rechteck, nx: number, ny: number): number[] {
  const werte: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = wert(g, breite, hoehe, abbilden(h, { x: r.x + ((i + 0.5) / nx) * r.b, y: r.y + ((j + 0.5) / ny) * r.h }));
      if (v !== null) werte.push(v);
    }
  }
  return werte;
}

function median(werte: number[]): number {
  if (!werte.length) return 255;
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const innen = (r: Rechteck, d: number): Rechteck => ({ x: r.x + d, y: r.y + d, b: r.b - 2 * d, h: r.h - 2 * d });

/**
 * Anteil dunkler Punkte im Inneren eines Kastens (ohne seinen gedruckten Rand). Was „dunkel“ ist, misst sich am
 * Papier gleich daneben, damit Schatten und graue Scans nicht als Haken gelten.
 */
export function kastenAnteil(g: Uint8Array, breite: number, hoehe: number, h: Matrix, r: Rechteck): number {
  const papier = median(proben(g, breite, hoehe, h, { x: r.x + r.b + 0.8, y: r.y, b: 2.4, h: r.h }, 4, 8));
  const werte = proben(g, breite, hoehe, h, innen(r, 1.2), 16, 16);
  if (!werte.length) return 0;
  const schwelle = Math.min(papier * 0.62, papier - 40);
  return werte.filter((v) => v < schwelle).length / werte.length;
}

/** Anteil Tinte in der Fläche für Bemerkungen (die gedruckten Linien sind hellgrau und zählen nicht). */
export function flaechenAnteil(g: Uint8Array, breite: number, hoehe: number, h: Matrix, r: Rechteck): number {
  const werte = proben(g, breite, hoehe, h, innen(r, 1), Math.round(r.b * 2), Math.round(r.h * 2));
  const papier = median(werte);
  const schwelle = Math.min(papier * 0.62, papier - 40);
  return werte.length ? werte.filter((v) => v < schwelle).length / werte.length : 0;
}

export type Auswertung = {
  kaesten: { id: string; anteil: number; stand: Stand }[];
  fertig: { anteil: number; stand: Stand } | null;
  /** Auf der Fläche für Bemerkungen steht etwas */
  notizen: boolean;
};

/** Ab diesem Anteil Tinte gilt die Fläche für Bemerkungen als beschrieben (wenige Wörter reichen). */
export const NOTIZEN_AB = 0.0015;

export function auswerten(bild: Bild, g: Uint8Array, lage: Lage, seite: DruckSeite): Auswertung {
  const anteil = (r: Rechteck) => Math.round(kastenAnteil(g, bild.breite, bild.hoehe, lage.h, r) * 1000) / 1000;
  return {
    kaesten: seite.kaesten.map((k) => {
      const a = anteil(k.r);
      return { id: k.id, anteil: a, stand: stand(a) };
    }),
    fertig: seite.fertig ? (() => {
      const a = anteil(seite.fertig);
      return { anteil: a, stand: stand(a) };
    })() : null,
    notizen: seite.notizen ? flaechenAnteil(g, bild.breite, bild.hoehe, lage.h, seite.notizen) >= NOTIZEN_AB : false,
  };
}

/**
 * Ausschnitt des Blatts gerade gerückt (für die Bemerkungen und die Vorschau der Kästen): Rechteck in mm,
 * Auflösung in Bildpunkten je mm. Bilinear, damit Handschrift lesbar bleibt.
 */
export function entzerren(bild: Bild, h: Matrix, r: Rechteck, pxProMm: number): Bild {
  const breite = Math.max(1, Math.round(r.b * pxProMm));
  const hoehe = Math.max(1, Math.round(r.h * pxProMm));
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  const d = bild.daten;
  const W = bild.breite;
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const p = abbilden(h, { x: r.x + (x + 0.5) / pxProMm, y: r.y + (y + 0.5) / pxProMm });
      const o = (y * breite + x) * 4;
      const fx = p.x - 0.5;
      const fy = p.y - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= W || y0 + 1 >= bild.hoehe) {
        daten.set([255, 255, 255, 255], o);
        continue;
      }
      const ax = fx - x0;
      const ay = fy - y0;
      const i00 = (y0 * W + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + W * 4;
      const i11 = i01 + 4;
      for (let k = 0; k < 3; k++) {
        daten[o + k] = (d[i00 + k] * (1 - ax) + d[i10 + k] * ax) * (1 - ay) + (d[i01 + k] * (1 - ax) + d[i11 + k] * ax) * ay;
      }
      daten[o + 3] = 255;
    }
  }
  return { daten, breite, hoehe };
}

export type Gelesen = { qr: QrFund; lage: Lage };

/** Erster Schritt beim Einlesen: QR-Code und Lage. Danach lädt der Browser das Layout zum Ausdruck nach. */
export function blattFinden(bild: Bild): Gelesen | { fehler: string } {
  const qr = qrSuchen(bild);
  if (!qr) return { fehler: "Kein QR-Code eines Ablaufplans gefunden. Ist die Seite ganz im Bild und scharf?" };
  const lage = ausrichten(bild, grau(bild), qr);
  if (!lage) return { fehler: "Die Lage des Blatts ließ sich nicht bestimmen." };
  return { qr, lage };
}
