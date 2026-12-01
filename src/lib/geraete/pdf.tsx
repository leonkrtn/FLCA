import "server-only";
import path from "node:path";
import { Document, Font, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { einstellungen } from "../einstellungen";
import { ENV } from "../env";
import { datum } from "../format";
import type { SpiegelZeile } from "./afa";
import { anlagenspiegel } from "./export";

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
const linie = "#d6d3cd";

/** Adresse hinter dem QR-Code: kurz, damit der Code grob und am Handy leicht lesbar bleibt. */
export const qrAdresse = (inventarnummer: string) => `${ENV.siteUrl.replace(/\/$/, "")}/g/${inventarnummer}`;

// Etikettenbogen A4, 3 × 8 Etiketten à 70 × 37 mm (z. B. Avery Zweckform 3474), ohne Rand.
const SPALTEN = 3;
const ZEILEN = 8;
const e = StyleSheet.create({
  seite: { paddingTop: mm(0.5), fontFamily: "Barlow", color: tinte, flexDirection: "row", flexWrap: "wrap" },
  etikett: { width: mm(70), height: mm(37), padding: mm(3), flexDirection: "row", alignItems: "center", gap: mm(3) },
  qr: { width: mm(29), height: mm(29) },
  text: { flex: 1, justifyContent: "center" },
  nummer: { fontSize: 13, fontWeight: 600, marginBottom: 2 },
  name: { fontSize: 8.5, lineHeight: 1.25, maxLines: 3 },
  firma: { fontSize: 6.5, color: grau, marginTop: 4 },
});

/** QR-Etiketten; `start` = erstes freies Feld auf einem angebrauchten Bogen (1 bis 24). */
export async function etikettenPdf(geraete: { inventarnummer: string; name: string }[], start = 1): Promise<Buffer> {
  const { firma } = await einstellungen();
  const leer = Math.max(0, Math.min(SPALTEN * ZEILEN - 1, start - 1));
  const codes = await Promise.all(geraete.map((g) => QRCode.toDataURL(qrAdresse(g.inventarnummer), { errorCorrectionLevel: "M", margin: 0, width: 360 })));
  const felder: ({ inventarnummer: string; name: string; qr: string } | null)[] = [...Array(leer).fill(null), ...geraete.map((g, i) => ({ ...g, qr: codes[i] }))];
  const seiten: (typeof felder)[] = [];
  for (let i = 0; i < felder.length; i += SPALTEN * ZEILEN) seiten.push(felder.slice(i, i + SPALTEN * ZEILEN));
  return renderToBuffer(
    <Document title="Geräte-Etiketten" author={firma.name}>
      {seiten.map((s, i) => (
        <Page key={i} size="A4" style={e.seite}>
          {s.map((f, j) =>
            f ? (
              <View key={j} style={e.etikett} wrap={false}>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <Image src={f.qr} style={e.qr} />
                <View style={e.text}>
                  <Text style={e.nummer}>{f.inventarnummer}</Text>
                  <Text style={e.name}>{f.name}</Text>
                  <Text style={e.firma}>{firma.name}</Text>
                </View>
              </View>
            ) : (
              <View key={j} style={e.etikett} />
            ),
          )}
        </Page>
      ))}
    </Document>,
  );
}

const a = StyleSheet.create({
  seite: { padding: 32, paddingBottom: 44, fontFamily: "Barlow", fontSize: 7.5, color: tinte },
  titel: { fontSize: 15, fontWeight: 600, marginBottom: 2 },
  unter: { color: grau, marginBottom: 14 },
  kopf: { flexDirection: "row", borderBottom: `1.2pt solid ${tinte}`, paddingBottom: 4, fontWeight: 600, color: grau },
  zeile: { flexDirection: "row", borderBottom: `0.5pt solid ${linie}`, paddingVertical: 3 },
  gruppe: { flexDirection: "row", paddingTop: 8, paddingBottom: 3, fontWeight: 600 },
  summe: { flexDirection: "row", borderTop: `1.2pt solid ${tinte}`, paddingTop: 4, marginTop: 2, fontWeight: 600 },
  inv: { width: 52 },
  name: { flex: 1, paddingRight: 6 },
  datum: { width: 50 },
  zahl: { width: 58, textAlign: "right" },
  fuss: { position: "absolute", bottom: 20, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", color: grau, fontSize: 6.5 },
});

const euro = (cent: number | null) => (cent === null ? "" : new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cent / 100));

function Zahlen({ z }: { z: SpiegelZeile }) {
  return (
    <>
      <Text style={a.zahl}>{euro(z.akAnfang)}</Text>
      <Text style={a.zahl}>{euro(z.zugang)}</Text>
      <Text style={a.zahl}>{euro(z.abgangAk)}</Text>
      <Text style={a.zahl}>{euro(z.afaKumAnfang)}</Text>
      <Text style={a.zahl}>{euro(z.afaJahr)}</Text>
      <Text style={a.zahl}>{euro(z.afaKumEnde)}</Text>
      <Text style={a.zahl}>{euro(z.buchwertAnfang)}</Text>
      <Text style={a.zahl}>{euro(z.buchwertEnde)}</Text>
    </>
  );
}

/** Anlagenspiegel eines Jahres als PDF (quer), gegliedert nach Kategorie, mit Abgängen. */
export async function anlagenspiegelPdf(jahr: number, daten?: Awaited<ReturnType<typeof anlagenspiegel>>): Promise<Buffer> {
  const [{ firma }, s] = await Promise.all([einstellungen(), daten ?? anlagenspiegel(jahr)]);
  const gruppen = s.jeKategorie.map((k) => ({ ...k, eintraege: s.eintraege.filter((x) => (x.kategorie?.name ?? "Ohne Kategorie") === k.name) }));
  const abgaenge = s.eintraege.filter((x) => x.zeile.restbuchwertAbgang !== null);
  return renderToBuffer(
    <Document title={`Anlagenspiegel ${jahr}`} author={firma.name}>
      <Page size="A4" orientation="landscape" style={a.seite}>
        <Text style={a.titel}>Anlagenspiegel {jahr}</Text>
        <Text style={a.unter}>
          {firma.name} · {firma.strasse}, {firma.plz} {firma.ort} · erstellt am {datum(new Date())} · Beträge in Euro, netto
        </Text>
        <View style={a.kopf} fixed>
          <Text style={a.inv}>Inventar</Text>
          <Text style={a.name}>Bezeichnung</Text>
          <Text style={a.datum}>Anschaffung</Text>
          <Text style={a.zahl}>AK 01.01.</Text>
          <Text style={a.zahl}>Zugang</Text>
          <Text style={a.zahl}>Abgang</Text>
          <Text style={a.zahl}>AfA kum. 01.01.</Text>
          <Text style={a.zahl}>AfA {jahr}</Text>
          <Text style={a.zahl}>AfA kum. 31.12.</Text>
          <Text style={a.zahl}>Buchwert 01.01.</Text>
          <Text style={a.zahl}>Buchwert 31.12.</Text>
        </View>
        {gruppen.map((g) => (
          <View key={g.name}>
            <View style={a.gruppe} wrap={false}>
              <Text>{g.name}</Text>
            </View>
            {g.eintraege.map((x) => (
              <View key={x.geraet.id} style={a.zeile} wrap={false}>
                <Text style={a.inv}>{x.geraet.inventarnummer}</Text>
                <Text style={a.name}>
                  {x.geraet.name}
                  {x.art === "gwg" ? " (GWG)" : x.art === "sammelposten" ? " (Sammelposten)" : ""}
                </Text>
                <Text style={a.datum}>{datum(x.geraet.anschaffung_am)}</Text>
                <Zahlen z={x.zeile} />
              </View>
            ))}
            <View style={[a.zeile, { fontWeight: 600 }]} wrap={false}>
              <Text style={a.inv} />
              <Text style={a.name}>Summe {g.name}</Text>
              <Text style={a.datum} />
              <Zahlen z={g.summe} />
            </View>
          </View>
        ))}
        <View style={a.summe} wrap={false}>
          <Text style={a.inv} />
          <Text style={a.name}>Gesamt</Text>
          <Text style={a.datum} />
          <Zahlen z={s.summe} />
        </View>
        {abgaenge.length ? (
          <View style={{ marginTop: 18 }} wrap={false}>
            <Text style={{ fontWeight: 600, fontSize: 10, marginBottom: 4 }}>Abgänge {jahr}</Text>
            {abgaenge.map((x) => (
              <View key={x.geraet.id} style={a.zeile}>
                <Text style={a.inv}>{x.geraet.inventarnummer}</Text>
                <Text style={a.name}>{x.geraet.name}</Text>
                <Text style={a.datum}>{datum(x.geraet.abgang_am)}</Text>
                <Text style={[a.zahl, { width: 110 }]}>Restbuchwert {euro(x.zeile.restbuchwertAbgang)}</Text>
                <Text style={[a.zahl, { width: 90 }]}>Erlös {euro(x.zeile.erloes)}</Text>
                <Text style={[a.zahl, { width: 120 }]}>{(x.zeile.ergebnis ?? 0) >= 0 ? "Gewinn" : "Verlust"} {euro(Math.abs(x.zeile.ergebnis ?? 0))}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={a.fuss} fixed>
          <Text>Lineare AfA monatsgenau; GWG bis 800 € im Jahr der Anschaffung; Sammelposten über 5 Jahre. Sofort abgeschriebene (bis 250 €) und gemietete Geräte stehen nicht im Verzeichnis.</Text>
          <Text render={({ pageNumber, totalPages }) => `Seite ${pageNumber} von ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
