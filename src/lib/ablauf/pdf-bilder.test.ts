import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { blattAufteilen, qrInhalt } from "./blatt";
import { qrSuchen } from "./erkennen";
import { ablaufPdf } from "./pdf";
import { pdfBilder } from "./pdf-bilder";

const DRUCK = "0b6f6c1e-6a1d-4c51-9b0e-2f7c1d9a4e11";

describe("PDF vom Scanner", () => {
  it("holt das Seitenbild (FlateDecode) und der QR-Code darin ist lesbar", async () => {
    const png = await QRCode.toBuffer(qrInhalt("https://flc.example", DRUCK, 3), { errorCorrectionLevel: "M", margin: 4, width: 400 });
    const doc = await PDFDocument.create();
    const bild = await doc.embedPng(png);
    doc.addPage([400, 400]).drawImage(bild, { x: 0, y: 0, width: 400, height: 400 });
    const bytes = await doc.save();
    const seiten = await pdfBilder(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(seiten).toHaveLength(1);
    expect(seiten[0].art).toBe("roh");
    if (seiten[0].art !== "roh") return;
    expect(qrSuchen(seiten[0].bild)).toMatchObject({ druckId: DRUCK, seite: 3 });
  });

  it("meldet ein PDF ohne eingescanntes Bild", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const bytes = await doc.save();
    await expect(pdfBilder(bytes.buffer as ArrayBuffer)).rejects.toThrow(/kein eingescanntes Bild/);
  });
});

describe("Ausdruck", () => {
  it("erzeugt je Blattseite eine PDF-Seite", async () => {
    const punkte = Array.from({ length: 45 }, (_, i) => ({ id: String(i), text: `Punkt ${i} ${"lang ".repeat(i % 20)}`, erledigt: i % 3 === 0 }));
    const seiten = blattAufteilen(punkte);
    const pdf = await ablaufPdf(DRUCK, { nummer: "AP 7", titel: "Inspektion · F-AB 123", fahrzeug: "F-AB 123, VW Golf", kunde: "Max Muster", termin: { beginn: "2026-12-02T08:00:00Z", ende: null }, person: "Ali", hinweis: "Kunde wartet" }, seiten);
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(seiten.length);
  }, 30_000);
});
