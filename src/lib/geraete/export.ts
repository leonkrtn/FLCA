import "server-only";
import { alle } from "../supabase/seiten";
import { zipSync } from "fflate";
import { einstellungen, type Einstellungen } from "../einstellungen";
import { type Buchung, buchungsstapel } from "../rechnung/datev";
import { db } from "../supabase/admin";
import { afaArt, type SpiegelZeile, spiegelSumme, spiegelZeile } from "./afa";
import { anlageVon, type Eingangsrechnung, einrichtung, erNummer, type ErPositionZeile, type Geraet, type Kategorie } from "./daten";
import { kontenMitSteuer, type Kostenart } from "./regeln";

/**
 * Exporte für den Steuerberater: Eingangsrechnungen als DATEV-Buchungsstapel (mit PDFs), Abschreibungen eines
 * Jahres als Buchungsstapel und der Anlagenspiegel als CSV und PDF. Konten aus Geräte → Einrichtung (SKR03-Vorschlag);
 * vor dem ersten echten Export mit dem Steuerberater abgleichen.
 */

type Konten = Einstellungen["geraete"]["konten"];
const bu = (satz: number) => (satz === 19 ? "9" : satz === 7 ? "8" : "");

/** Sachkonto einer Position: eigenes Konto, sonst nach Kostenart; Anschaffung nach Art der Abschreibung des Geräts. */
export function kontoFuer(p: { kostenart: Kostenart; konto: string }, geraet: Geraet | null, kategorie: Kategorie | null, k: Konten): string {
  if (p.konto) return p.konto;
  if (p.kostenart !== "anschaffung") return k[p.kostenart];
  if (!geraet) return k.anlagenSonstige;
  const art = afaArt(anlageVon(geraet, kategorie));
  if (art === "sofort") return k.sofort;
  if (art === "gwg") return k.gwg;
  if (art === "sammelposten") return k.sammelposten;
  if (art === "keine") return k.leasing;
  return kategorie?.anlagenkonto || k.anlagenSonstige;
}

type ErMit = Eingangsrechnung & { partner: { name: string; kreditor_nr: string } | null; positionen: ErPositionZeile[] };

/** Eingangsrechnungen mit Rechnungsdatum im Zeitraum und Zahlungen im Zeitraum. `bis` exklusiv. */
export async function eingangBuchungen(von: string, bis: string, e?: Einstellungen): Promise<{ buchungen: Buchung[]; rechnungen: ErMit[] }> {
  const einst = e ?? (await einstellungen());
  const k = einst.geraete.konten;
  const [rechnungen, z, { kategorien }] = await Promise.all([
    alle<ErMit>((ab, ende) => db().from("eingangsrechnungen").select("*, partner:partner(name, kreditor_nr), positionen:eingangsrechnung_positionen(*)").gte("rechnungsdatum", von).lt("rechnungsdatum", bis).order("rechnungsdatum").order("id").range(ab, ende)),
    alle<ErMit>((ab, ende) => db().from("eingangsrechnungen").select("*, partner:partner(name, kreditor_nr)").gte("bezahlt_am", von).lt("bezahlt_am", bis).order("bezahlt_am").order("id").range(ab, ende)),
    einrichtung(),
  ]);
  const gids = [...new Set(rechnungen.flatMap((x) => x.positionen.map((p) => p.geraet_id)).filter((x): x is string => Boolean(x)))];
  const { data: g } = gids.length ? await db().from("geraete").select("*").in("id", gids) : { data: [] };
  const geraete = new Map(((g ?? []) as Geraet[]).map((x) => [x.id, x]));
  const buchungen: Buchung[] = [];
  for (const x of rechnungen) {
    const kreditor = x.partner?.kreditor_nr || k.kreditorSammel;
    const name = x.partner?.name ?? "Eingangsrechnung";
    // Je Sachkonto und Steuersatz eine Buchung, brutto mit BU-Schlüssel: DATEV rechnet die Vorsteuer heraus.
    const gruppen = new Map<string, { konto: string; satz: number; netto: number }>();
    for (const p of x.positionen) {
      const geraet = p.geraet_id ? (geraete.get(p.geraet_id) ?? null) : null;
      const konto = kontoFuer(p, geraet, kategorien.find((c) => c.id === geraet?.kategorie_id) ?? null, k);
      const schl = `${konto}:${p.mwst_satz}`;
      const alt = gruppen.get(schl) ?? { konto, satz: Number(p.mwst_satz), netto: 0 };
      alt.netto += Number(p.netto_cent);
      gruppen.set(schl, alt);
    }
    for (const { brutto, ...gr } of kontenMitSteuer([...gruppen.values()])) {
      if (!brutto) continue;
      buchungen.push({ cent: brutto, konto: gr.konto, gegenkonto: kreditor, bu: bu(gr.satz), datum: x.rechnungsdatum, beleg: x.rechnungsnummer || erNummer(x.nummer), beleg2: erNummer(x.nummer), text: name });
    }
  }
  for (const x of z) {
    if (!x.summe_brutto_cent) continue;
    buchungen.push({
      cent: x.summe_brutto_cent,
      konto: x.partner?.kreditor_nr || k.kreditorSammel,
      gegenkonto: x.zahlungsart === "bar" ? einst.automatik.datev.kasse : einst.automatik.datev.bank,
      datum: x.bezahlt_am!,
      beleg: x.rechnungsnummer || erNummer(x.nummer),
      beleg2: erNummer(x.nummer),
      text: `Zahlung ${x.partner?.name ?? erNummer(x.nummer)}`,
    });
  }
  return { buchungen, rechnungen };
}

const dateiname = (x: ErMit) => `${erNummer(x.nummer)}${x.partner?.name ? `-${x.partner.name.replace(/[^\wäöüÄÖÜß-]+/g, "-").slice(0, 40)}` : ""}${x.pdf_pfad?.match(/\.\w+$/)?.[0] ?? ".pdf"}`;

/** Dateien der Eingangsrechnungen eines Monats für die ZIP des Steuerberaters (Buchungsstapel und Belege). */
export async function eingangDateien(monat: string, e?: Einstellungen): Promise<{ dateien: Record<string, Uint8Array>; anzahl: number }> {
  const einst = e ?? (await einstellungen());
  const von = `${monat}-01`;
  const [j, m] = monat.split("-").map(Number);
  const bis = new Date(Date.UTC(j, m, 1)).toISOString().slice(0, 10);
  const { buchungen, rechnungen } = await eingangBuchungen(von, bis, einst);
  if (!buchungen.length) return { dateien: {}, anzahl: 0 };
  const dateien: Record<string, Uint8Array> = {
    [`EXTF_Eingangsrechnungen_${monat}.csv`]: new Uint8Array(Buffer.from(buchungsstapel(buchungen, monat, einst.automatik.datev, "Eingangsrechnungen"), "latin1")),
  };
  for (const x of rechnungen) {
    if (!x.pdf_pfad) continue;
    const { data, error } = await db().storage.from("geraete").download(x.pdf_pfad);
    if (error || !data) throw error ?? new Error("Beleg fehlt.");
    dateien[`Eingangsrechnungen/${dateiname(x)}`] = new Uint8Array(await data.arrayBuffer());
  }
  return { dateien, anzahl: rechnungen.length };
}

export async function eingangZip(monat: string): Promise<Buffer> {
  const { dateien } = await eingangDateien(monat);
  return Buffer.from(zipSync(dateien));
}

// ---------------------------------------------------------------------------
// Anlagen
// ---------------------------------------------------------------------------

export type SpiegelEintrag = { geraet: Geraet; kategorie: Kategorie | null; zeile: SpiegelZeile; art: ReturnType<typeof afaArt> };

/** Anlagenspiegel eines Jahres: alle Geräte im Verzeichnis, nach Kategorie und Inventarnummer. */
export async function anlagenspiegel(jahr: number): Promise<{ eintraege: SpiegelEintrag[]; summe: SpiegelZeile; jeKategorie: { name: string; summe: SpiegelZeile }[] }> {
  const [{ data }, { kategorien }] = await Promise.all([db().from("geraete").select("*").order("inventarnummer"), einrichtung()]);
  const eintraege: SpiegelEintrag[] = [];
  for (const g of (data ?? []) as Geraet[]) {
    const kategorie = kategorien.find((k) => k.id === g.kategorie_id) ?? null;
    const a = anlageVon(g, kategorie);
    const zeile = spiegelZeile(a, jahr);
    if (zeile) eintraege.push({ geraet: g, kategorie, zeile, art: afaArt(a) });
  }
  eintraege.sort((a, b) => (a.kategorie?.sortierung ?? 999) - (b.kategorie?.sortierung ?? 999) || a.geraet.inventarnummer.localeCompare(b.geraet.inventarnummer));
  const namen = [...new Set(eintraege.map((x) => x.kategorie?.name ?? "Ohne Kategorie"))];
  return {
    eintraege,
    summe: spiegelSumme(eintraege.map((x) => x.zeile)),
    jeKategorie: namen.map((name) => ({ name, summe: spiegelSumme(eintraege.filter((x) => (x.kategorie?.name ?? "Ohne Kategorie") === name).map((x) => x.zeile)) })),
  };
}

const geld = (cent: number | null) => (cent === null ? "" : (cent / 100).toFixed(2).replace(".", ","));

export async function anlagenspiegelCsv(jahr: number): Promise<string> {
  const { eintraege, summe } = await anlagenspiegel(jahr);
  const kopf = ["Inventarnummer", "Bezeichnung", "Kategorie", "Anlagenkonto", "Anschaffung", "Abschreibung", "Nutzungsdauer (Monate)", "AK 01.01.", "Zugang", "Abgang", "AK 31.12.", "AfA kumuliert 01.01.", `AfA ${jahr}`, "AfA Abgang", "AfA kumuliert 31.12.", "Buchwert 01.01.", "Buchwert 31.12.", "Abgang am", "Restbuchwert Abgang", "Erlös", "Gewinn/Verlust"];
  const zelle = (w: string | number) => `"${String(w).replace(/"/g, '""')}"`;
  const e = await einstellungen();
  const zeilen = eintraege.map(({ geraet: g, kategorie: k, zeile: z, art }) =>
    [
      g.inventarnummer,
      g.name,
      k?.name ?? "",
      art === "gwg" ? e.geraete.konten.gwg : art === "sammelposten" ? e.geraete.konten.sammelposten : k?.anlagenkonto || e.geraete.konten.anlagenSonstige,
      g.anschaffung_am?.split("-").reverse().join(".") ?? "",
      art,
      art === "linear" ? (g.nutzungsdauer_monate ?? (k ? k.nutzungsdauer_jahre * 12 : 120)) : "",
      geld(z.akAnfang),
      geld(z.zugang),
      geld(z.abgangAk),
      geld(z.akEnde),
      geld(z.afaKumAnfang),
      geld(z.afaJahr),
      geld(z.afaAbgang),
      geld(z.afaKumEnde),
      geld(z.buchwertAnfang),
      geld(z.buchwertEnde),
      g.abgang_am && Number(g.abgang_am.slice(0, 4)) === jahr ? g.abgang_am.split("-").reverse().join(".") : "",
      geld(z.restbuchwertAbgang),
      geld(z.erloes),
      geld(z.ergebnis),
    ]
      .map(zelle)
      .join(";"),
  );
  const fuss = ["", "Summe", "", "", "", "", "", geld(summe.akAnfang), geld(summe.zugang), geld(summe.abgangAk), geld(summe.akEnde), geld(summe.afaKumAnfang), geld(summe.afaJahr), geld(summe.afaAbgang), geld(summe.afaKumEnde), geld(summe.buchwertAnfang), geld(summe.buchwertEnde), "", geld(summe.restbuchwertAbgang), geld(summe.erloes), geld(summe.ergebnis)].map(zelle).join(";");
  // Mit BOM: Excel öffnet die Datei sonst mit falschen Umlauten.
  return `﻿${[kopf.map(zelle).join(";"), ...zeilen, fuss].join("\r\n")}\r\n`;
}

/** AfA-Buchungen eines Jahres (31.12.) und Restbuchwerte der Abgänge als DATEV-Buchungsstapel. */
export async function afaStapel(jahr: number): Promise<string> {
  const e = await einstellungen();
  const k = e.geraete.konten;
  const { eintraege } = await anlagenspiegel(jahr);
  const buchungen: Buchung[] = [];
  for (const { geraet: g, kategorie, zeile: z, art } of eintraege) {
    const anlagenkonto = art === "gwg" ? k.gwg : art === "sammelposten" ? k.sammelposten : kategorie?.anlagenkonto || k.anlagenSonstige;
    const afaKonto = art === "gwg" ? k.afaGwg : art === "sammelposten" ? k.afaSammelposten : k.afa;
    const ende = g.abgang_am && Number(g.abgang_am.slice(0, 4)) === jahr ? g.abgang_am : `${jahr}-12-31`;
    if (z.afaJahr) buchungen.push({ cent: z.afaJahr, konto: afaKonto, gegenkonto: anlagenkonto, datum: ende, beleg: g.inventarnummer, text: `AfA ${g.name}`.slice(0, 60) });
    if (z.restbuchwertAbgang) buchungen.push({ cent: z.restbuchwertAbgang, konto: k.abgangRestbuchwert, gegenkonto: anlagenkonto, datum: g.abgang_am!, beleg: g.inventarnummer, text: `Abgang ${g.name}`.slice(0, 60) });
  }
  return buchungsstapel(buchungen, String(jahr), e.automatik.datev, "Abschreibungen");
}
