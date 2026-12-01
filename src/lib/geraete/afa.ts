/**
 * Abschreibung (AfA) der Geräte, ohne Datenbank und getestet.
 *
 * Regeln (EStG § 6 Abs. 2, 2a und § 7 Abs. 1):
 * - bis 250 € netto: sofort Aufwand, kein Anlagenverzeichnis („sofort“)
 * - bis 800 € netto: geringwertiges Wirtschaftsgut, voll im Jahr der Anschaffung („gwg“)
 * - 250 bis 1.000 € wahlweise Sammelposten: je ein Fünftel in fünf Jahren, ohne Monatsrechnung; ein Abgang ändert
 *   den Posten nicht („sammelposten“). Das Wahlrecht gilt einheitlich für alle Güter eines Jahres
 *   (`sammelpostenGemischt` warnt).
 * - darüber linear, monatsgenau ab dem Monat der Anschaffung („linear“); im Monat des Abgangs zählt die AfA noch.
 * - gemietet oder geleast: keine AfA („keine“).
 * Gerechnet wird in Cent; die aufgelaufene AfA wird aus dem Anteil der Monate gerundet, so bleibt keine
 * Rundungsdifferenz am Ende stehen.
 */

export type AfaMethode = "auto" | "sofort" | "gwg" | "sammelposten" | "linear" | "keine";
export type AfaArt = Exclude<AfaMethode, "auto">;
export type Anschaffungsart = "kauf" | "finanzierung" | "leasing" | "miete";

export const GRENZE_SOFORT = 25_000;
export const GRENZE_GWG = 80_000;
export const GRENZE_SAMMELPOSTEN = 100_000;
export const SAMMELPOSTEN_JAHRE = 5;

export const AFA_NAMEN: Record<AfaMethode, string> = {
  auto: "Automatisch nach Betrag",
  sofort: "Sofort Aufwand (bis 250 €)",
  gwg: "Geringwertiges Wirtschaftsgut (bis 800 €)",
  sammelposten: "Sammelposten (250 bis 1.000 €, 5 Jahre)",
  linear: "Linear über die Nutzungsdauer",
  keine: "Keine Abschreibung",
};

export type Anlage = {
  /** Anschaffungskosten netto in Cent (Kaufpreis und Nebenkosten) */
  akCent: number;
  anschaffungAm: string | null;
  anschaffungsart: Anschaffungsart;
  methode: AfaMethode;
  nutzungsdauerMonate: number | null;
  abgangAm?: string | null;
};

/** Welche Abschreibung tatsächlich gilt. Eine gewählte, die zum Betrag nicht erlaubt ist, fällt auf „auto“ zurück. */
export function afaArt(a: Pick<Anlage, "akCent" | "anschaffungAm" | "anschaffungsart" | "methode">): AfaArt {
  if (a.anschaffungsart === "leasing" || a.anschaffungsart === "miete") return "keine";
  if (!a.anschaffungAm || !(a.akCent > 0)) return "keine";
  const erlaubt: Record<AfaArt, boolean> = {
    sofort: a.akCent <= GRENZE_SOFORT,
    gwg: a.akCent <= GRENZE_GWG,
    sammelposten: a.akCent > GRENZE_SOFORT && a.akCent <= GRENZE_SAMMELPOSTEN,
    linear: true,
    keine: true,
  };
  if (a.methode !== "auto" && erlaubt[a.methode]) return a.methode;
  if (a.akCent <= GRENZE_SOFORT) return "sofort";
  if (a.akCent <= GRENZE_GWG) return "gwg";
  return "linear";
}

/** Was der Nutzer gewählt hat, gilt aber nicht (Betrag passt nicht zur Methode): Hinweis für die Oberfläche. */
export function methodeUngueltig(a: Pick<Anlage, "akCent" | "anschaffungAm" | "anschaffungsart" | "methode">): boolean {
  return a.methode !== "auto" && a.methode !== "keine" && afaArt(a) !== a.methode && a.anschaffungsart !== "leasing" && a.anschaffungsart !== "miete" && Boolean(a.anschaffungAm) && a.akCent > 0;
}

const monatIndex = (datum: string) => Number(datum.slice(0, 4)) * 12 + Number(datum.slice(5, 7)) - 1;

/** Aufgelaufene AfA bis zum Ende des Jahres (inklusive), Abgang berücksichtigt. */
export function aufgelaufen(a: Anlage, jahr: number): number {
  const art = afaArt(a);
  if (art === "keine" || !a.anschaffungAm) return 0;
  const startJahr = Number(a.anschaffungAm.slice(0, 4));
  if (jahr < startJahr) return 0;
  if (art === "sofort" || art === "gwg") return a.akCent;
  if (art === "sammelposten") return Math.round((a.akCent * Math.min(SAMMELPOSTEN_JAHRE, jahr - startJahr + 1)) / SAMMELPOSTEN_JAHRE);
  const n = Math.max(1, a.nutzungsdauerMonate ?? 12);
  const start = monatIndex(a.anschaffungAm);
  let ende = jahr * 12 + 11;
  if (a.abgangAm) ende = Math.min(ende, monatIndex(a.abgangAm));
  const monate = Math.max(0, Math.min(n, ende - start + 1));
  return Math.round((a.akCent * monate) / n);
}

/** Restbuchwert zum Ende eines Jahres; nach dem Abgang 0 (außer Sammelposten, der unberührt weiterläuft). */
export function buchwertEnde(a: Anlage, jahr: number): number {
  const art = afaArt(a);
  if (art === "keine") return 0;
  if (a.abgangAm && art !== "sammelposten" && Number(a.abgangAm.slice(0, 4)) <= jahr) return 0;
  return a.akCent - aufgelaufen(a, jahr);
}

/** Buchwert an einem Tag (monatsgenau): für die Anzeige am Gerät. */
export function buchwertAm(a: Anlage, datum: string): number {
  const art = afaArt(a);
  if (art === "keine" || !a.anschaffungAm || datum < a.anschaffungAm) return 0;
  if (a.abgangAm && art !== "sammelposten" && datum >= a.abgangAm) return 0;
  if (art !== "linear") return buchwertEnde(a, Number(datum.slice(0, 4)));
  const n = Math.max(1, a.nutzungsdauerMonate ?? 12);
  const monate = Math.max(0, Math.min(n, monatIndex(datum) - monatIndex(a.anschaffungAm) + 1));
  return a.akCent - Math.round((a.akCent * monate) / n);
}

export type PlanJahr = { jahr: number; buchwertAnfang: number; afa: number; buchwertEnde: number };

/** Abschreibungsplan je Jahr, vom Jahr der Anschaffung bis abgeschrieben oder ausgeschieden. */
export function afaPlan(a: Anlage): PlanJahr[] {
  const art = afaArt(a);
  if (art === "keine" || !a.anschaffungAm) return [];
  const start = Number(a.anschaffungAm.slice(0, 4));
  const plan: PlanJahr[] = [];
  for (let jahr = start; jahr < start + 60; jahr++) {
    const vorher = jahr === start ? 0 : aufgelaufen(a, jahr - 1);
    const kum = aufgelaufen(a, jahr);
    plan.push({ jahr, buchwertAnfang: a.akCent - vorher, afa: kum - vorher, buchwertEnde: buchwertEnde(a, jahr) });
    const abgang = a.abgangAm && art !== "sammelposten" && Number(a.abgangAm.slice(0, 4)) <= jahr;
    if (kum >= a.akCent || abgang) break;
  }
  return plan;
}

export type SpiegelZeile = {
  akAnfang: number;
  zugang: number;
  abgangAk: number;
  akEnde: number;
  afaKumAnfang: number;
  afaJahr: number;
  /** AfA, die mit dem Abgang ausscheidet */
  afaAbgang: number;
  afaKumEnde: number;
  buchwertAnfang: number;
  buchwertEnde: number;
  /** Nur im Jahr des Abgangs: Restbuchwert beim Ausscheiden, Erlös und Gewinn (+) oder Verlust (−) */
  restbuchwertAbgang: number | null;
  erloes: number | null;
  ergebnis: number | null;
};

/**
 * Eine Zeile des Anlagenspiegels für ein Jahr; null, wenn das Gerät in dem Jahr nicht im Verzeichnis steht
 * (sofort abgeschrieben, gemietet, noch nicht angeschafft, schon vorher ausgeschieden, Sammelposten aufgelöst).
 */
export function spiegelZeile(a: Anlage & { erloesCent?: number | null }, jahr: number): SpiegelZeile | null {
  const art = afaArt(a);
  if (art === "keine" || art === "sofort" || !a.anschaffungAm) return null;
  const start = Number(a.anschaffungAm.slice(0, 4));
  if (jahr < start) return null;
  const abgangJahr = a.abgangAm && art !== "sammelposten" ? Number(a.abgangAm.slice(0, 4)) : null;
  if (abgangJahr !== null && abgangJahr < jahr) return null;
  if (art === "sammelposten" && jahr >= start + SAMMELPOSTEN_JAHRE) return null;
  const akAnfang = jahr > start ? a.akCent : 0;
  const zugang = jahr === start ? a.akCent : 0;
  const afaKumAnfang = jahr > start ? aufgelaufen(a, jahr - 1) : 0;
  const kum = aufgelaufen(a, jahr);
  const afaJahr = kum - afaKumAnfang;
  const geht = abgangJahr === jahr;
  const restbuchwert = geht ? a.akCent - kum : null;
  const erloes = geht ? (a.erloesCent ?? 0) : null;
  return {
    akAnfang,
    zugang,
    abgangAk: geht ? a.akCent : 0,
    akEnde: geht ? 0 : a.akCent,
    afaKumAnfang,
    afaJahr,
    afaAbgang: geht ? kum : 0,
    afaKumEnde: geht ? 0 : kum,
    buchwertAnfang: akAnfang - afaKumAnfang,
    buchwertEnde: geht ? 0 : a.akCent - kum,
    restbuchwertAbgang: restbuchwert,
    erloes,
    ergebnis: geht ? erloes! - restbuchwert! : null,
  };
}

/** Summe mehrerer Zeilen (Fuß des Anlagenspiegels). */
export function spiegelSumme(zeilen: SpiegelZeile[]): SpiegelZeile {
  const s = (k: keyof SpiegelZeile) => zeilen.reduce((x, z) => x + ((z[k] as number | null) ?? 0), 0);
  const mitAbgang = zeilen.some((z) => z.restbuchwertAbgang !== null);
  return {
    akAnfang: s("akAnfang"),
    zugang: s("zugang"),
    abgangAk: s("abgangAk"),
    akEnde: s("akEnde"),
    afaKumAnfang: s("afaKumAnfang"),
    afaJahr: s("afaJahr"),
    afaAbgang: s("afaAbgang"),
    afaKumEnde: s("afaKumEnde"),
    buchwertAnfang: s("buchwertAnfang"),
    buchwertEnde: s("buchwertEnde"),
    restbuchwertAbgang: mitAbgang ? s("restbuchwertAbgang") : null,
    erloes: mitAbgang ? s("erloes") : null,
    ergebnis: mitAbgang ? s("ergebnis") : null,
  };
}

/**
 * Sammelposten-Wahlrecht: einheitlich für alle Güter von 250 bis 1.000 € eines Jahres. Gemischt heißt, im selben
 * Jahr steht eines im Sammelposten und eines zwischen 250 und 800 € als GWG. Liefert die betroffenen Jahre.
 */
export function sammelpostenGemischt(anlagen: Anlage[]): number[] {
  const jahre = new Map<number, Set<AfaArt>>();
  for (const a of anlagen) {
    if (!a.anschaffungAm || a.akCent <= GRENZE_SOFORT || a.akCent > GRENZE_SAMMELPOSTEN) continue;
    const art = afaArt(a);
    if (art !== "gwg" && art !== "sammelposten") continue;
    const j = Number(a.anschaffungAm.slice(0, 4));
    jahre.set(j, (jahre.get(j) ?? new Set()).add(art));
  }
  return [...jahre].filter(([, arten]) => arten.size > 1).map(([j]) => j).sort();
}
