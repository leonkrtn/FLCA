import "server-only";
import path from "node:path";
import { Document, Font, Image, Line, Page, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { ENV } from "../env";
import { datum, datumLangText, zeit } from "../format";
import { type BlattSeite, KASTEN, KUERZEL_X, LINKS, MARKE, MARKEN, NOTIZ_ABSTAND, NOTIZ_ZEILEN, QR, qrInhalt, RECHTS, SEITE, START_Y, TEXT_X, umbrechen, ZEILE } from "./blatt";

/**
 * Ausdruck eines Ablaufplans. Alles steht an festen Stellen aus `blatt.ts` (in mm), nichts fließt: Nur so liegen
 * die Kästen im Scan genau dort, wo das gespeicherte Layout sie erwartet.
 */

const wurzel = process.cwd();
Font.register({
  family: "Barlow",
  fonts: [
    { src: path.join(wurzel, "src/fonts/barlow-400.ttf"), fontWeight: 400 },
    { src: path.join(wurzel, "src/fonts/barlow-600.ttf"), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((wort) => [wort]);

const mm = (x: number) => x * 2.8346;
const tinte = "#141414";
const grau = "#6b6862";
// Hell genug, dass die Linien beim Einlesen nicht als Schrift zählen (siehe flaechenAnteil)
const linie = "#c9c6c0";

const s = StyleSheet.create({
  seite: { fontFamily: "Barlow", color: tinte, fontSize: 10, position: "relative" },
  marke: { position: "absolute", width: mm(MARKE), height: mm(MARKE), backgroundColor: "#000000" },
  klein: { position: "absolute", fontSize: 7.5, color: grau },
  titel: { position: "absolute", fontSize: 15, fontWeight: 600 },
  info: { position: "absolute", fontSize: 9.5 },
  zeile: { position: "absolute", fontSize: 10, lineHeight: 1 },
  kasten: { position: "absolute", width: mm(KASTEN), height: mm(KASTEN), borderWidth: 0.9, borderColor: tinte },
});

const at = (x: number, y: number, breite?: number) => ({ left: mm(x), top: mm(y), ...(breite !== undefined && { width: mm(breite) }) });

export type DruckKopf = {
  nummer: string;
  titel: string;
  fahrzeug: string;
  kunde: string;
  termin: { beginn: string; ende: string | null } | null;
  person: string | null;
  hinweis: string;
};

export async function ablaufPdf(druckId: string, kopf: DruckKopf, seiten: BlattSeite[]): Promise<Buffer> {
  const codes = await Promise.all(seiten.map((x) => QRCode.toDataURL(qrInhalt(ENV.siteUrl, druckId, x.nummer), { errorCorrectionLevel: "M", margin: 0, width: 600 })));
  const gedruckt = datum(new Date());
  const hinweis = kopf.hinweis ? umbrechen(`Hinweis: ${kopf.hinweis}`, 74, 2) : [];
  const info = [
    [kopf.fahrzeug, kopf.kunde].filter(Boolean).join(" · "),
    [kopf.termin ? `${datumLangText(kopf.termin.beginn)}, ${zeit(kopf.termin.beginn)}${kopf.termin.ende ? `–${zeit(kopf.termin.ende)}` : ""} Uhr` : "", kopf.person ? `Mitarbeiter: ${kopf.person}` : ""]
      .filter(Boolean)
      .join(" · "),
  ].filter(Boolean);

  return renderToBuffer(
    <Document title={`Ablaufplan ${kopf.nummer}`} author="FLC Automotive">
      {seiten.map((seite, i) => (
        <Page key={seite.nummer} size="A4" style={s.seite}>
          {MARKEN.map((m, j) => (
            <View key={j} style={[s.marke, at(m.x - MARKE / 2, m.y - MARKE / 2)]} />
          ))}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={codes[i]} style={{ position: "absolute", ...at(QR.x, QR.y, QR.b), height: mm(QR.h) }} />

          <Text style={[s.klein, at(LINKS, 21)]}>Ablaufplan {kopf.nummer}{i ? ` · Fortsetzung` : ""}</Text>
          <Text style={[s.titel, at(LINKS, 25, 136)]}>{umbrechen(kopf.titel, 48, 1)[0]}</Text>
          {i === 0
            ? [...info, ...hinweis].map((z, j) => (
                <Text key={j} style={[s.info, at(LINKS, 33 + j * 4.6, 136), j >= info.length ? { color: grau } : {}]}>
                  {z}
                </Text>
              ))
            : null}

          {seite.zeilen.length ? (
            <>
              <Text style={[s.klein, at(LINKS - 1, START_Y - 5)]}>Erledigt</Text>
              <Text style={[s.klein, at(TEXT_X, START_Y - 5)]}>Arbeitsschritt</Text>
              <Text style={[s.klein, at(KUERZEL_X, START_Y - 5)]}>Kürzel</Text>
            </>
          ) : null}
          {seite.zeilen.map((z) => (
            <View key={z.id}>
              <View style={[s.kasten, at(z.kasten.x, z.kasten.y)]} />
              {z.erledigt ? (
                // Schon in der App abgehakt: vorgedrucktes Kreuz, damit ein Scan es nicht zurücknimmt
                <Svg style={{ position: "absolute", ...at(z.kasten.x, z.kasten.y, KASTEN), height: mm(KASTEN) }} viewBox="0 0 60 60">
                  <Line x1="12" y1="12" x2="48" y2="48" strokeWidth={5} stroke={tinte} />
                  <Line x1="48" y1="12" x2="12" y2="48" strokeWidth={5} stroke={tinte} />
                </Svg>
              ) : null}
              {z.zeilen.map((t, j) => (
                <Text key={j} style={[s.zeile, at(TEXT_X, z.y + 1.6 + j * ZEILE, KUERZEL_X - TEXT_X - 3)]}>
                  {t}
                </Text>
              ))}
              <View style={{ position: "absolute", ...at(KUERZEL_X, z.y + 5.8, RECHTS - KUERZEL_X), borderBottomWidth: 0.6, borderBottomColor: linie }} />
            </View>
          ))}

          {seite.abschluss ? (
            <>
              <Text style={[s.info, { fontWeight: 600 }, at(LINKS, seite.abschluss.y)]}>Bemerkungen</Text>
              {Array.from({ length: NOTIZ_ZEILEN }, (_, j) => (
                <View
                  key={j}
                  style={{ position: "absolute", ...at(LINKS, seite.abschluss!.notizen.y + (j + 1) * NOTIZ_ABSTAND, RECHTS - LINKS), borderBottomWidth: 0.6, borderBottomColor: linie }}
                />
              ))}
              <View style={[s.kasten, at(seite.abschluss.fertig.x, seite.abschluss.fertig.y)]} />
              <Text style={[s.info, { fontWeight: 600 }, at(TEXT_X, seite.abschluss.fertig.y + 1.4)]}>Alle Punkte erledigt</Text>
              <View style={{ position: "absolute", ...at(112, seite.abschluss.fertig.y + 6, RECHTS - 112), borderBottomWidth: 0.6, borderBottomColor: tinte }} />
              <Text style={[s.klein, at(112, seite.abschluss.fertig.y + 7)]}>Name, Datum</Text>
            </>
          ) : null}

          <Text style={[s.klein, at(24, SEITE.hoehe - 13.5, 162), { textAlign: "center" }]}>
            {kopf.nummer} · Seite {seite.nummer} von {seiten.length} · gedruckt am {gedruckt} · Haken bitte deutlich in die Kästen, die Ecken frei lassen
          </Text>
        </Page>
      ))}
    </Document>,
  );
}
