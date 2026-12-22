import { kennzeichenNorm } from "../format";
import { alsNetto, berechne, type Position } from "../rechnung/berechnung";
import { plusMonate } from "../zeit";
import type { ZusatzStatus } from "../zusatz/regeln";

/**
 * Digitale Fahrzeugakte: Aus Terminen, Rechnungen, früheren Rechnungen und Kostenvoranschlägen wird eine
 * chronologische Historie je Fahrzeug. Ohne Datenbank, getestet; geladen wird in `daten.ts`.
 */

export type AkteArbeit = { menge: string; text: string; cent: number | null; teil: boolean; rabatt: boolean };

export type AkteEintrag = {
  /** besuch = erledigter Termin (mit seiner Rechnung), rechnung = ohne Termin, frueher = aus der Zeit vor dem System */
  art: "besuch" | "rechnung" | "frueher";
  id: string;
  tag: string;
  titel: string;
  km: number | null;
  arbeiten: AkteArbeit[];
  /** Was das Fahrzeug gekostet hat (brutto). null = keine gestellte Rechnung dazu. */
  cent: number | null;
  rechnungen: { id: string | null; nummer: string; status: string }[];
};

export type AkteTermin = { id: string; status: string; beginn: string | null; tag: string | null; leistung_name: string; km_stand: number | null; auftrag_positionen: Position[] | null };
export type AkteRechnung = {
  id: string;
  nummer: string | null;
  status: string;
  storno_zu: string | null;
  termin_id: string | null;
  rechnungsdatum: string | null;
  leistungsdatum: string | null;
  summe_brutto_cent: number;
  positionen: Position[];
  fahrzeug: { kennzeichen?: string; km?: number | null } | null;
};
export type AkteAlt = {
  id: string;
  nummer: string;
  rechnungsdatum: string | null;
  leistungsdatum: string | null;
  km_stand: number | null;
  endbetrag_cent: number | null;
  steuer: string;
  positionen: { text: string; menge: string; summe_cent: number }[];
};

const zahl = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 2 });

/** Zählt die Rechnung zur Historie? Entwürfe noch nicht, Stornos und stornierte Originale nicht mehr (die berichtigte Fassung schon). */
export const giltAlsGestellt = (r: Pick<AkteRechnung, "status" | "storno_zu">) => !r.storno_zu && (r.status === "gestellt" || r.status === "bezahlt");

/**
 * Teil heißt: Einkaufspreis hinterlegt oder in Stück, Liter und Ähnlichem verkauft, ohne aus der Preisliste
 * zu stammen. Lohn („Std“) und Leistungen der Preisliste (Ölwechsel, Radwechsel) sind Arbeiten.
 */
export function istTeil(p: Position): boolean {
  if (p.rabatt || p.lohnart || p.einheit === "Std") return false;
  if (p.ek_cent) return true;
  return !p.artikel_id && !["pauschal", "pausch.", "psch", ""].includes(p.einheit.toLowerCase());
}

/** Positionen als Zeilen der Historie. Preise brutto je Zeile, damit sie zum Endbetrag passen. */
export function arbeitenAus(positionen: Position[]): AkteArbeit[] {
  const netto = positionen.map(alsNetto);
  const { zeilenNetto } = berechne(netto);
  return netto.map((p, i) => ({
    menge: p.rabatt ? "" : `${zahl(p.menge)} ${p.einheit}`.trim(),
    text: p.text,
    cent: Math.round(zeilenNetto[i] * (1 + p.mwst_satz / 100)),
    teil: istTeil(p),
    rabatt: Boolean(p.rabatt),
  }));
}

/** Gehört der Beleg zu diesem Fahrzeug? Über seinen Termin oder, ohne Termin, über das Kennzeichen darauf. */
export function gehoertZu(beleg: { termin_id: string | null; fahrzeug: { kennzeichen?: string } | null }, termine: ReadonlySet<string>, kennzeichen: string): boolean {
  if (beleg.termin_id) return termine.has(beleg.termin_id);
  const norm = kennzeichenNorm(beleg.fahrzeug?.kennzeichen ?? "");
  return norm !== "" && norm === kennzeichenNorm(kennzeichen);
}

/** Die Historie, jüngstes zuerst: ein Eintrag je Besuch mit seiner Rechnung, dazu Rechnungen ohne Termin und frühere. */
export function historie(termine: AkteTermin[], rechnungen: AkteRechnung[], frueher: AkteAlt[]): AkteEintrag[] {
  const gestellt = rechnungen.filter(giltAlsGestellt);
  const besuche = termine.filter((t) => t.status === "erledigt" || gestellt.some((r) => r.termin_id === t.id));
  const amTermin = new Set(besuche.map((t) => t.id));
  const liste: AkteEintrag[] = besuche.map((t) => {
    const re = gestellt.filter((r) => r.termin_id === t.id);
    return {
      art: "besuch",
      id: t.id,
      // Ohne Zeit (Auftrag ohne Termin) zählt der Tag der Rechnung
      tag: t.tag ?? re[0]?.leistungsdatum ?? re[0]?.rechnungsdatum ?? "",
      titel: t.leistung_name,
      km: t.km_stand ?? re.find((r) => r.fahrzeug?.km)?.fahrzeug?.km ?? null,
      // Abgerechnet schlägt beauftragt: Auf der Rechnung steht, was wirklich gemacht wurde
      arbeiten: arbeitenAus(re.length ? re.flatMap((r) => r.positionen) : (t.auftrag_positionen ?? [])),
      cent: re.length ? re.reduce((s, r) => s + Number(r.summe_brutto_cent), 0) : null,
      rechnungen: re.map((r) => ({ id: r.id, nummer: r.nummer ?? "Entwurf", status: r.status })),
    };
  });
  for (const r of gestellt.filter((x) => !x.termin_id || !amTermin.has(x.termin_id))) {
    liste.push({
      art: "rechnung",
      id: r.id,
      tag: r.leistungsdatum ?? r.rechnungsdatum ?? "",
      titel: r.positionen.find((p) => !p.rabatt)?.text ?? "Rechnung",
      km: r.fahrzeug?.km ?? null,
      arbeiten: arbeitenAus(r.positionen),
      cent: Number(r.summe_brutto_cent),
      rechnungen: [{ id: r.id, nummer: r.nummer ?? "Entwurf", status: r.status }],
    });
  }
  for (const a of frueher) {
    liste.push({
      art: "frueher",
      id: a.id,
      tag: a.leistungsdatum ?? a.rechnungsdatum ?? "",
      titel: a.positionen[0]?.text ?? "Frühere Rechnung",
      km: a.km_stand,
      // Die Beträge der alten Belege sind netto (oder ohne USt.), der Endbetrag darunter gilt
      arbeiten: a.positionen.map((p) => ({ menge: p.menge, text: p.text, cent: a.steuer === "19" ? Math.round(p.summe_cent * 1.19) : p.summe_cent, teil: false, rabatt: false })),
      cent: a.endbetrag_cent,
      rechnungen: [{ id: null, nummer: a.nummer, status: "frueher" }],
    });
  }
  return liste.sort((a, b) => b.tag.localeCompare(a.tag));
}

export const gesamtkosten = (liste: Pick<AkteEintrag, "cent">[]) => liste.reduce((s, e) => s + (e.cent ?? 0), 0);

export type KmPunkt = { tag: string; km: number; auffaellig: boolean };

/**
 * Kilometerstände im Zeitverlauf, ältester zuerst, je Tag der höchste. Auffällig ist ein Stand, der unter einem
 * früheren liegt: Tippfehler oder getauschter Tacho, beides will man sehen und nicht wegrechnen.
 */
export function kmVerlauf(staende: { tag: string; km: number | null }[]): KmPunkt[] {
  const jeTag = new Map<string, number>();
  for (const s of staende) if (s.tag && s.km && s.km > 0) jeTag.set(s.tag, Math.max(jeTag.get(s.tag) ?? 0, s.km));
  let hoechster = 0;
  return [...jeTag].sort(([a], [b]) => a.localeCompare(b)).map(([tag, km]) => {
    const auffaellig = km < hoechster;
    hoechster = Math.max(hoechster, km);
    return { tag, km, auffaellig };
  });
}

/**
 * Der aktuelle Stand: der letzte aus Besuchen und Rechnungen, oder der von Hand am Fahrzeug eingetragene, wenn er
 * höher ist. Der hat kein Datum (`tag` null), deshalb steht er auch nicht im Verlauf.
 */
export function kmAktuell(punkte: KmPunkt[], eingetragen: number | null | undefined): { km: number; tag: string | null } | null {
  const letzter = punkte[punkte.length - 1];
  if (eingetragen && eingetragen > Math.max(0, ...punkte.map((p) => p.km))) return { km: eingetragen, tag: null };
  return letzter ? { km: letzter.km, tag: letzter.tag } : null;
}

/** Gefahrene Kilometer im Jahr, auf Tausend gerundet. null, wenn die Stände zu dicht beieinander oder unstimmig sind. */
export function kmImJahr(punkte: KmPunkt[]): number | null {
  if (punkte.length < 2 || punkte.some((p) => p.auffaellig)) return null;
  const [erster, letzter] = [punkte[0], punkte[punkte.length - 1]];
  const tage = (Date.parse(letzter.tag) - Date.parse(erster.tag)) / 86400000;
  if (tage < 180) return null;
  return Math.round((((letzter.km - erster.km) / tage) * 365) / 1000) * 1000;
}

export type Anstehend = { text: string; tag: string | null; faellig: boolean };

/**
 * Was als Nächstes ansteht: HU aus dem Fahrzeugschein und der Service nach dem eingestellten Abstand. Der Service ist
 * nur geschätzt (letzter Besuch plus Abstand), deshalb steht das dabei.
 */
export function anstehend(a: { hu: string; letzterBesuch: string | null; serviceMonate: number; heute: string }): Anstehend[] {
  const liste: Anstehend[] = [];
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(a.hu)) {
    liste.push({ text: `HU ${a.hu < a.heute.slice(0, 7) ? "abgelaufen seit" : "fällig"} ${a.hu.slice(5)}/${a.hu.slice(0, 4)}`, tag: `${a.hu}-01`, faellig: a.hu <= a.heute.slice(0, 7) });
  }
  if (a.letzterBesuch) {
    const tag = plusMonate(a.letzterBesuch, a.serviceMonate);
    liste.push({ text: `Service, geschätzt ${a.serviceMonate} Monate nach dem letzten Besuch`, tag, faellig: tag <= a.heute });
  }
  return liste.sort((x, y) => (x.tag ?? "").localeCompare(y.tag ?? ""));
}

export type AkteMangel = { id: string; tag: string; text: string; stand: string; offen: boolean; terminId: string; zusatzId: string | null; cent: number | null };

/** Stand eines Mangels in Worten: aus der Zusatzarbeit, sonst aus der Meldung der Werkstatt. */
export function mangelStand(z: { status: ZusatzStatus; abgehakt_am: string | null }, zurueckgestellt: boolean, terminStatus: string): string {
  if (z.abgehakt_am) return "erledigt";
  if (zurueckgestellt) return z.status === "abgelehnt" ? "zurückgestellt" : "nicht beantwortet";
  // Genehmigt heißt erst beauftragt; gemacht ist es mit dem abgeschlossenen Termin
  if (z.status === "genehmigt") return terminStatus === "erledigt" ? "behoben" : "beauftragt";
  if (z.status === "entwurf") return "noch nicht angeboten";
  return z.status === "zurueckgezogen" ? "zurückgezogen" : "beim Kunden";
}
