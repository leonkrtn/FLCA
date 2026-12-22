import { Document, Font, Page, Text } from "@react-pdf/renderer";
import { createElement as h } from "react";
import { describe, expect, it } from "vitest";
import { pdfPuffer } from "./pdf-schrift";

describe("Schrift der PDFs", () => {
  it("verliert das O nicht, wenn vorher ein Ö gedruckt wurde", async () => {
    await pdfPuffer(h(Document, null, h(Page, { style: { fontFamily: "Barlow" } }, h(Text, null, "Ölwechsel"))));
    for (const fontWeight of [400, 600]) {
      const satz = Font.getFont({ fontFamily: "Barlow", fontWeight, fontStyle: "normal" })!.data as unknown as { glyphForCodePoint(z: number): { codePoints: number[] } };
      for (const zeichen of "OAUoau") expect(satz.glyphForCodePoint(zeichen.codePointAt(0)!).codePoints).toEqual([zeichen.codePointAt(0)]);
    }
  });
});
