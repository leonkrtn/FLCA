import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import logoMasse from "@/assets/logo-pfade.json";
import type { Einstellungen } from "../einstellungen";
import { KRAFTSTOFFE } from "../fahrzeug-daten";
import { datum, euro } from "../format";
import { pdfPuffer } from "../pdf-schrift";
import type { Fahrzeugakte } from "./daten";
import { kmAktuell } from "./regeln";

/**
 * Fahrzeughistorie als PDF, etwa für den Kunden beim Verkauf. Der Halter steht nicht darauf: Das Blatt geht oft an
 * jemand anderen. Interne Befunde bleiben weg, nur was dem Kunden angeboten und zurückgestellt wurde, steht dabei.
 */

const wurzel = process.cwd();
const logo = readFileSync(path.join(wurzel, "src/assets/logo-schwarz.png"));

const tinte = "#141414";
const grau = "#6b6862";
const linie = "#d6d3cd";
const BREITE = 104;

const s = StyleSheet.create({
  seite: { paddingTop: 40, paddingBottom: 70, paddingHorizontal: 56, fontFamily: "Barlow", fontSize: 9.5, color: tinte, lineHeight: 1.45 },
  kopf: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 },
  firma: { fontSize: 8.5, color: grau, textAlign: "right", lineHeight: 1.5 },
  titel: { fontSize: 17, lineHeight: 1.3, fontWeight: 600, marginBottom: 4 },
  angaben: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, marginBottom: 8, borderTop: `1.2pt solid ${tinte}`, paddingTop: 8 },
  angabe: { width: "33%", marginBottom: 6, paddingRight: 8 },
  label: { fontSize: 7.5, color: grau },
  zwischen: { fontSize: 11, fontWeight: 600, marginTop: 14, marginBottom: 4 },
  eintrag: { borderTop: `0.5pt solid ${linie}`, paddingVertical: 7 },
  eintragKopf: { flexDirection: "row", justifyContent: "space-between", fontWeight: 600 },
  zeile: { flexDirection: "row", color: grau },
  menge: { width: 62 },
  text: { flex: 1, paddingRight: 8 },
  betrag: { width: 70, textAlign: "right" },
  summe: { flexDirection: "row", justifyContent: "space-between", borderTop: `1.2pt solid ${tinte}`, marginTop: 6, paddingTop: 6, fontWeight: 600, fontSize: 11 },
  fuss: { position: "absolute", bottom: 30, left: 56, right: 56, borderTop: `0.5pt solid ${linie}`, paddingTop: 6, fontSize: 7, color: grau, flexDirection: "row", justifyContent: "space-between" },
});

const km = (n: number) => `${n.toLocaleString("de-DE")} km`;

export async function historiePdf(a: Fahrzeugakte, firma: Einstellungen["firma"]): Promise<Buffer> {
  const f = a.fahrzeug;
  const mitPreisen = a.kostenCent !== null;
  const letzter = kmAktuell(a.km, f.km_stand);
  const angaben: [string, string][] = (
    [
      ["Fahrzeug", f.marke_modell],
      ["FIN", f.fin],
      ["HSN / TSN", [f.hsn, f.tsn].filter(Boolean).join(" / ")],
      ["Erstzulassung", f.erstzulassung],
      ["Motor", [f.motorcode, f.leistung_kw ? `${f.leistung_kw} kW` : "", KRAFTSTOFFE.find(([w]) => w && w === f.kraftstoff)?.[1] ?? ""].filter(Boolean).join(", ")],
      ["Letzter Kilometerstand", letzter ? `${km(letzter.km)}${letzter.tag ? ` am ${datum(letzter.tag)}` : ""}` : ""],
    ] as [string, string][]
  ).filter(([, w]) => w);
  const zurueck = a.maengel.filter((m) => m.offen && m.stand === "zurückgestellt");
  return pdfPuffer(
    <Document title={`Fahrzeughistorie ${f.kennzeichen}`} author={firma.name}>
      <Page size="A4" style={s.seite}>
        <View style={s.kopf}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={logo} style={{ width: BREITE, height: (BREITE * logoMasse.hoehe) / logoMasse.breite }} />
          <Text style={s.firma}>{[firma.name, firma.strasse, `${firma.plz} ${firma.ort}`, firma.telefon].filter(Boolean).join("\n")}</Text>
        </View>
        <Text style={s.titel}>Fahrzeughistorie {f.kennzeichen}</Text>
        <Text style={{ color: grau }}>Stand {datum(new Date())}</Text>
        {angaben.length ? (
          <View style={s.angaben}>
            {angaben.map(([l, w]) => (
              <View key={l} style={s.angabe}>
                <Text style={s.label}>{l}</Text>
                <Text>{w}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={s.zwischen}>Durchgeführte Arbeiten</Text>
        {a.verlauf.length ? (
          a.verlauf.map((e) => (
            <View key={`${e.art}-${e.id}`} style={s.eintrag} wrap={e.arbeiten.length > 14}>
              <View style={s.eintragKopf}>
                <Text style={s.text}>
                  {e.tag ? datum(e.tag) : "ohne Datum"}
                  {e.km ? `, ${km(e.km)}` : ""}
                  {`: ${e.titel}`}
                </Text>
                {mitPreisen && e.cent !== null ? <Text style={s.betrag}>{euro(e.cent)}</Text> : null}
              </View>
              {e.arbeiten.map((p, i) => (
                <View key={i} style={s.zeile}>
                  <Text style={s.menge}>{p.menge}</Text>
                  <Text style={s.text}>{p.text}</Text>
                  {mitPreisen && p.cent !== null ? <Text style={s.betrag}>{euro(p.cent)}</Text> : null}
                </View>
              ))}
              {e.rechnungen.length ? <Text style={{ fontSize: 8, color: grau }}>Rechnung {e.rechnungen.map((r) => r.nummer).join(", ")}</Text> : null}
            </View>
          ))
        ) : (
          <Text style={{ color: grau }}>Noch keine Arbeiten erfasst.</Text>
        )}
        {a.kostenCent !== null && a.verlauf.length ? (
          <View style={s.summe} wrap={false}>
            <Text>Gesamt inkl. MwSt.</Text>
            <Text>{euro(a.kostenCent)}</Text>
          </View>
        ) : null}

        {zurueck.length ? (
          <View wrap={false}>
            <Text style={s.zwischen}>Empfohlen, noch nicht ausgeführt</Text>
            {zurueck.map((m) => (
              <Text key={m.id}>
                {datum(m.tag)}: {m.text}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={s.fuss} fixed>
          <Text>Zusammenstellung der bei uns erfassten Arbeiten. Sie ersetzt keine Rechnung.</Text>
          <Text render={({ pageNumber, totalPages }) => `Seite ${pageNumber} von ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}

/** Antwort der beiden PDF-Routen (Verwaltung und Team-App). */
export function historieAntwort(pdf: Buffer, kennzeichen: string): Response {
  const name = `Fahrzeughistorie-${kennzeichen.replace(/[^A-Za-z0-9]+/g, "-") || "Fahrzeug"}.pdf`;
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
}
