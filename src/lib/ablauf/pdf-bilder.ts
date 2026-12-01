import { unzlibSync } from "fflate";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from "pdf-lib";
import type { Bild } from "./erkennen";

/**
 * Holt die Seitenbilder aus einem PDF vom Scanner (im Browser, ohne PDF-Renderer): Scanner legen je Seite ein
 * Bild ab, meist als JPEG (DCTDecode), sonst als gepackte Rohdaten (FlateDecode, Graustufen, Farbe oder
 * Schwarzweiß). Je Seite zählt das größte Bild. Andere Formate (JBIG2, CCITT, JPEG 2000) melden einen Fehler,
 * dann hilft ein Foto oder ein Scan als JPG.
 */

export type SeitenBild = { art: "jpeg"; blob: Blob } | { art: "roh"; bild: Bild };

const n = (x: unknown) => (x instanceof PDFNumber ? x.asNumber() : 0);

function filterVon(dict: PDFDict): string[] {
  const f = dict.get(PDFName.of("Filter"));
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) return f.asArray().map((x) => (x instanceof PDFName ? x.decodeText() : ""));
  return [];
}

/** Farbanteile je Bildpunkt (1 = grau, 3 = RGB, 4 = CMYK); 0 = unbekannt. */
function farben(doc: PDFDocument, dict: PDFDict): number {
  let cs = dict.get(PDFName.of("ColorSpace"));
  if (cs instanceof PDFRef) cs = doc.context.lookup(cs);
  if (cs instanceof PDFName) return { DeviceGray: 1, DeviceRGB: 3, DeviceCMYK: 4 }[cs.decodeText()] ?? 0;
  if (cs instanceof PDFArray) {
    const art = cs.get(0);
    if (art instanceof PDFName && art.decodeText() === "ICCBased") {
      const profil = doc.context.lookup(cs.get(1));
      if (profil instanceof PDFRawStream) return n(profil.dict.get(PDFName.of("N")));
    }
    if (art instanceof PDFName && art.decodeText() === "Indexed") return 0;
  }
  return 0;
}

/** PNG-Vorhersage rückgängig machen (Predictor ≥ 10): jede Zeile beginnt mit einem Filterbyte. */
function pngZurueck(daten: Uint8Array, zeilenBytes: number, bpp: number): Uint8Array {
  const zeilen = Math.floor(daten.length / (zeilenBytes + 1));
  const aus = new Uint8Array(zeilen * zeilenBytes);
  for (let z = 0; z < zeilen; z++) {
    const art = daten[z * (zeilenBytes + 1)];
    const ein = z * (zeilenBytes + 1) + 1;
    const o = z * zeilenBytes;
    for (let i = 0; i < zeilenBytes; i++) {
      const a = i >= bpp ? aus[o + i - bpp] : 0;
      const b = z ? aus[o - zeilenBytes + i] : 0;
      const c = z && i >= bpp ? aus[o - zeilenBytes + i - bpp] : 0;
      const x = daten[ein + i];
      let v = x;
      if (art === 1) v = x + a;
      else if (art === 2) v = x + b;
      else if (art === 3) v = x + ((a + b) >> 1);
      else if (art === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      aus[o + i] = v & 255;
    }
  }
  return aus;
}

function rohBild(doc: PDFDocument, s: PDFRawStream): Bild {
  const d = s.dict;
  const breite = n(d.get(PDFName.of("Width")));
  const hoehe = n(d.get(PDFName.of("Height")));
  const bpc = n(d.get(PDFName.of("BitsPerComponent"))) || 8;
  const k = farben(doc, d);
  if (!k || k === 4 || (bpc !== 8 && !(bpc === 1 && k === 1))) throw new Error("Dieses PDF-Bildformat kann nicht gelesen werden. Bitte als JPG scannen oder fotografieren.");
  let roh: Uint8Array = unzlibSync(s.contents);
  const zeilenBytes = Math.ceil((breite * k * bpc) / 8);
  let parms = d.get(PDFName.of("DecodeParms"));
  if (parms instanceof PDFArray) parms = parms.get(0);
  if (parms instanceof PDFDict && n(parms.get(PDFName.of("Predictor"))) >= 10) roh = pngZurueck(roh, zeilenBytes, Math.max(1, (k * bpc) >> 3));
  // Decode [1 0] dreht Schwarz und Weiß (bei Schwarzweiß-Scans üblich, je nach Scanner)
  const decode = d.get(PDFName.of("Decode"));
  const umkehren = decode instanceof PDFArray && n(decode.get(0)) === 1;
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const o = (y * breite + x) * 4;
      let r: number;
      let g: number;
      let b: number;
      if (bpc === 1) {
        const bit = (roh[y * zeilenBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
        r = g = b = bit ? 255 : 0;
      } else if (k === 1) {
        r = g = b = roh[y * zeilenBytes + x];
      } else {
        const i = y * zeilenBytes + x * 3;
        r = roh[i];
        g = roh[i + 1];
        b = roh[i + 2];
      }
      if (umkehren) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      daten[o] = r;
      daten[o + 1] = g;
      daten[o + 2] = b;
      daten[o + 3] = 255;
    }
  }
  return { daten, breite, hoehe };
}

/** Alle Bilder einer Ressourcen-Sammlung, auch in eingebetteten Formularen (manche Scanner verschachteln). */
function bilderIn(doc: PDFDocument, res: PDFDict | undefined, tiefe = 0): PDFRawStream[] {
  if (!res || tiefe > 2) return [];
  const xo = res.lookup(PDFName.of("XObject"));
  if (!(xo instanceof PDFDict)) return [];
  return xo.entries().flatMap(([, ref]) => {
    const obj = ref instanceof PDFRef ? doc.context.lookup(ref) : ref;
    if (!(obj instanceof PDFRawStream)) return [];
    const art = obj.dict.get(PDFName.of("Subtype"));
    if (art instanceof PDFName && art.decodeText() === "Image") return [obj];
    if (art instanceof PDFName && art.decodeText() === "Form") {
      const innen = obj.dict.lookup(PDFName.of("Resources"));
      return bilderIn(doc, innen instanceof PDFDict ? innen : undefined, tiefe + 1);
    }
    return [];
  });
}

export async function pdfBilder(bytes: ArrayBuffer): Promise<SeitenBild[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const seiten: SeitenBild[] = [];
  for (const seite of doc.getPages()) {
    const bilder = bilderIn(doc, seite.node.Resources());
    if (!bilder.length) throw new Error("Im PDF steht auf einer Seite kein eingescanntes Bild. Bitte das Blatt scannen oder fotografieren.");
    const groesstes = bilder.reduce((a, b) => (n(b.dict.get(PDFName.of("Width"))) * n(b.dict.get(PDFName.of("Height"))) > n(a.dict.get(PDFName.of("Width"))) * n(a.dict.get(PDFName.of("Height"))) ? b : a));
    const filter = filterVon(groesstes.dict);
    if (filter.length === 1 && filter[0] === "DCTDecode") seiten.push({ art: "jpeg", blob: new Blob([new Uint8Array(groesstes.contents)], { type: "image/jpeg" }) });
    else if (filter.length === 1 && filter[0] === "FlateDecode") seiten.push({ art: "roh", bild: rohBild(doc, groesstes) });
    else throw new Error("Dieses PDF-Bildformat kann nicht gelesen werden. Bitte als JPG scannen oder fotografieren.");
  }
  return seiten;
}
