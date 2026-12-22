import "server-only";
import path from "node:path";
import { Font, renderToBuffer } from "@react-pdf/renderer";

/**
 * Schrift aller PDFs. Jedes PDF entsteht über `pdfPuffer`, nie direkt über `renderToBuffer`.
 *
 * Warum: fontkit merkt sich jedes Zeichen beim ersten Laden. Umlaute sind aus zwei Zeichen zusammengesetzt; kam „Ö“
 * vor dem ersten „O“, lag das „O“ danach ohne Buchstaben im Speicher, und react-pdf ließ es in diesem und allen
 * weiteren PDFs weg („F-AB 123“ statt „OF-AB 123“). Deshalb laden wir die einfachen Zeichen einmal vorab.
 */
Font.register({
  family: "Barlow",
  fonts: [
    { src: path.join(process.cwd(), "src/fonts/barlow-400.ttf"), fontWeight: 400 },
    { src: path.join(process.cwd(), "src/fonts/barlow-600.ttf"), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((wort) => [wort]);

type Zeichensatz = { glyphForCodePoint(zeichen: number): unknown };

let bereit: Promise<void> | null = null;

async function vorladen(): Promise<void> {
  for (const fontWeight of [400, 600]) {
    const art = { fontFamily: "Barlow", fontWeight, fontStyle: "normal" as const };
    await Font.load(art);
    const satz = Font.getFont(art)?.data as unknown as Zeichensatz | null | undefined;
    // Aufsteigend: A bis z stehen vor allen Umlauten
    for (let zeichen = 0x20; satz && zeichen <= 0xff; zeichen++) satz.glyphForCodePoint(zeichen);
  }
}

export async function pdfPuffer(dokument: Parameters<typeof renderToBuffer>[0]): Promise<Buffer> {
  // Scheitert das Laden, soll der nächste Aufruf es neu versuchen statt den Fehler zu behalten
  bereit ??= vorladen().catch((fehler) => {
    bereit = null;
    throw fehler;
  });
  await bereit;
  return renderToBuffer(dokument);
}
