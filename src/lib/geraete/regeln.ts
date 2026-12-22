/**
 * Regeln der Geräteverwaltung ohne Datenbank (getestet, läuft auch im Browser): Intervalle, Fristen, Status,
 * Fälligkeiten, Ausfälle und ihre Wirkung auf die Terminplanung.
 */
import { plusMonate, plusTage } from "../zeit";

export type Einheit = "tag" | "woche" | "monat" | "jahr";
export type AufgabenArt = "pruefung" | "wartung" | "kalibrierung" | "pflege";
export type VertragsTyp = "garantie" | "wartung" | "service" | "versicherung" | "lizenz";
export type StoerungsArt = "schaden" | "defekt";

export const EINHEITEN: Record<Einheit, [string, string]> = {
  tag: ["Tag", "Tage"],
  woche: ["Woche", "Wochen"],
  monat: ["Monat", "Monate"],
  jahr: ["Jahr", "Jahre"],
};

export const AUFGABEN_ARTEN: Record<AufgabenArt, string> = {
  pruefung: "Prüfung",
  wartung: "Wartung",
  kalibrierung: "Kalibrierung",
  pflege: "Pflege",
};

export const VERTRAGS_TYPEN: Record<VertragsTyp, string> = {
  garantie: "Garantie",
  wartung: "Wartungsvertrag",
  service: "Service und Support",
  versicherung: "Versicherung",
  lizenz: "Lizenz oder Abo",
};

export const PARTNER_ROLLEN = {
  lieferant: "Lieferant",
  hersteller: "Hersteller",
  service: "Service",
  pruefer: "Prüfer",
  software: "Software",
  leasing: "Leasing und Finanzierung",
  versicherung: "Versicherung",
  sonstiges: "Sonstiges",
} as const;
export type PartnerRolle = keyof typeof PARTNER_ROLLEN;

export const ANSCHAFFUNGSARTEN = { kauf: "Kauf", finanzierung: "Finanzierung (Ratenkauf)", leasing: "Leasing", miete: "Miete" } as const;

export const ABGANG_ARTEN = { verkauf: "Verkauf", verschrottung: "Verschrottung", diebstahl: "Diebstahl oder Verlust", rueckgabe: "Rückgabe (Leasing, Miete)", sonstiges: "Sonstiges" } as const;

export const KOSTENARTEN = {
  anschaffung: "Anschaffung",
  wartung: "Wartung und Prüfung",
  reparatur: "Reparatur",
  teile: "Teile und Material",
  lizenz: "Lizenz und Software",
  miete: "Miete",
  leasing: "Leasing und Raten",
  versicherung: "Versicherung",
  sonstiges: "Sonstiges",
} as const;
export type Kostenart = keyof typeof KOSTENARTEN;

export const DOKUMENT_ARTEN = {
  rechnung: "Rechnung",
  anleitung: "Bedienungsanleitung",
  betriebsanweisung: "Betriebsanweisung",
  protokoll: "Prüfprotokoll",
  konformitaet: "Konformitätserklärung",
  foto: "Foto",
  vertrag: "Vertrag",
  sonstiges: "Sonstiges",
} as const;
export type DokumentArt = keyof typeof DOKUMENT_ARTEN;
/** Diese Arten sind in der Team-App sichtbar, die übrigen (Rechnung, Vertrag) nie. */
export const DOKUMENT_FUER_TEAM: DokumentArt[] = ["anleitung", "betriebsanweisung", "protokoll", "konformitaet", "foto"];

export function intervallText(wert: number, einheit: Einheit): string {
  if (wert === 1) return { tag: "täglich", woche: "wöchentlich", monat: "monatlich", jahr: "jährlich" }[einheit];
  return `alle ${wert} ${EINHEITEN[einheit][1]}`;
}

/** Datum plus Intervall (Monatsende bleibt Monatsende: 31.01. + 1 Monat = 28./29.02.). */
export function plusIntervall(datum: string, wert: number, einheit: Einheit): string {
  if (einheit === "tag") return plusTage(datum, wert);
  if (einheit === "woche") return plusTage(datum, wert * 7);
  if (einheit === "monat") return plusMonate(datum, wert);
  return plusMonate(datum, wert * 12);
}

export function minusIntervall(datum: string, wert: number, einheit: Einheit): string {
  return plusIntervall(datum, -wert, einheit);
}

/** Tage zwischen zwei Daten (b − a). */
export function tageZwischen(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export type GeraetStatus = "in_betrieb" | "schaden" | "defekt" | "ausgemustert";

export const STATUS_TEXT: Record<GeraetStatus, string> = {
  in_betrieb: "in Betrieb",
  schaden: "Schaden gemeldet",
  defekt: "außer Betrieb",
  ausgemustert: "ausgemustert",
};

/** Ausgemustert schlägt alles; ein offener Defekt schlägt einen Schaden. Nie gespeichert, immer abgeleitet. */
export function geraetStatus(g: { abgang_am: string | null }, offene: { art: StoerungsArt }[]): GeraetStatus {
  if (g.abgang_am) return "ausgemustert";
  if (offene.some((s) => s.art === "defekt")) return "defekt";
  if (offene.length) return "schaden";
  return "in_betrieb";
}

/** Eine fällige Prüfung (nicht Pflege oder Wartung) ist überschritten: Das Gerät gilt als nicht prüfgerecht. */
export function pruefgerecht(aufgaben: { art: AufgabenArt; naechste_am: string; aktiv: boolean }[], heute: string): boolean {
  return !aufgaben.some((a) => a.aktiv && (a.art === "pruefung" || a.art === "kalibrierung") && a.naechste_am < heute);
}

// ---------------------------------------------------------------------------
// Verträge
// ---------------------------------------------------------------------------

export type VertragFristen = {
  ende: string | null;
  beginn?: string | null;
  automatische_verlaengerung: boolean;
  verlaengerung_monate: number;
  kuendigungsfrist_wert: number | null;
  kuendigungsfrist_einheit: "tag" | "woche" | "monat";
  gekuendigt_am: string | null;
};

/**
 * Wo ein Vertrag heute steht. Verlängert er sich von selbst und ist nicht gekündigt, rückt ein abgelaufenes Ende
 * um die Verlängerung weiter, bis es in der Zukunft liegt. `kuendigenBis`: letzter Tag, an dem die Kündigung beim
 * Partner sein muss (nur wenn sich der Vertrag sonst verlängert).
 */
export function vertragStand(v: VertragFristen, heute: string): { ende: string | null; kuendigenBis: string | null; abgelaufen: boolean } {
  if (!v.ende) return { ende: null, kuendigenBis: null, abgelaufen: false };
  let ende = v.ende;
  const verlaengert = v.automatische_verlaengerung && !v.gekuendigt_am;
  if (verlaengert) {
    for (let i = 0; ende < heute && i < 600; i++) ende = plusMonate(ende, Math.max(1, v.verlaengerung_monate));
  }
  const kuendigenBis = verlaengert && v.kuendigungsfrist_wert != null ? minusIntervall(ende, v.kuendigungsfrist_wert, v.kuendigungsfrist_einheit) : null;
  return { ende, kuendigenBis, abgelaufen: ende < heute };
}

/** Laufende Kosten auf ein Jahr gerechnet (für Summen am Gerät). */
export function jahresKosten(cent: number | null, intervall: "einmalig" | "monat" | "quartal" | "jahr"): number {
  if (!cent) return 0;
  return intervall === "monat" ? cent * 12 : intervall === "quartal" ? cent * 4 : intervall === "jahr" ? cent : 0;
}

// ---------------------------------------------------------------------------
// Ausfälle und Planung
// ---------------------------------------------------------------------------

export type Ausfall = { geraetId: string; von: string; bis: string | null };

/**
 * Zeitraum (Berliner Tage), in dem ein Defekt die Planung trifft: vom Tag der Meldung bis zur Behebung. Ohne
 * Behebung bis „voraussichtlich bis“, ist das schon vorbei, mindestens bis heute; ohne Angabe offen. Schäden
 * treffen die Planung nie.
 */
export function ausfallVon(
  s: { geraet_id: string; art: StoerungsArt; gemeldet_tag: string; behoben_tag: string | null; voraussichtlich_bis: string | null },
  heute: string,
): Ausfall | null {
  if (s.art !== "defekt") return null;
  if (s.behoben_tag) return s.behoben_tag <= s.gemeldet_tag ? null : { geraetId: s.geraet_id, von: s.gemeldet_tag, bis: plusTage(s.behoben_tag, -1) };
  if (s.voraussichtlich_bis) return { geraetId: s.geraet_id, von: s.gemeldet_tag, bis: s.voraussichtlich_bis < heute ? heute : s.voraussichtlich_bis };
  return { geraetId: s.geraet_id, von: s.gemeldet_tag, bis: null };
}

const trifft = (a: Ausfall, datum: string) => a.von <= datum && (a.bis === null || datum <= a.bis);

export type PlanGeraet = { id: string; ist_arbeitsplatz: boolean; leistung_ids: string[]; abgang_am: string | null };

/** Arbeitsplätze an einem Tag: Einstellung „Fahrzeuge gleichzeitig“ minus defekte Arbeitsplätze, nie unter 0. */
export function kapazitaetAm(basis: number, geraete: PlanGeraet[], ausfaelle: Ausfall[], datum: string): number {
  const plaetze = new Set(geraete.filter((g) => g.ist_arbeitsplatz && !g.abgang_am).map((g) => g.id));
  const weg = new Set(ausfaelle.filter((a) => plaetze.has(a.geraetId) && trifft(a, datum)).map((a) => a.geraetId));
  return Math.max(0, basis - weg.size);
}

/** Leistungen, die an einem Tag nicht gehen: Alle Geräte, die sie brauchen, sind defekt. */
export function gesperrteLeistungen(geraete: PlanGeraet[], ausfaelle: Ausfall[], datum: string): Set<string> {
  const defekt = new Set(ausfaelle.filter((a) => trifft(a, datum)).map((a) => a.geraetId));
  const brauchen = new Map<string, string[]>();
  for (const g of geraete) {
    if (g.abgang_am) continue;
    for (const l of g.leistung_ids) brauchen.set(l, [...(brauchen.get(l) ?? []), g.id]);
  }
  return new Set([...brauchen].filter(([, ids]) => ids.every((id) => defekt.has(id))).map(([l]) => l));
}

/**
 * Termine, bei denen mehr Fahrzeuge gleichzeitig da sind, als Arbeitsplätze zur Verfügung stehen. Ein Termin ist
 * überbucht, wenn irgendwann während seiner Zeit (mit ihm) mehr Termine laufen als an seinem Tag Plätze frei sind.
 */
export function ueberbuchte(termine: { id: string; beginn: number; bis: number; tag: string }[], kapazitaet: (tag: string) => number): Set<string> {
  const ergebnis = new Set<string>();
  for (const t of termine) {
    const andere = termine.filter((o) => o.id !== t.id && o.beginn < t.bis && o.bis > t.beginn);
    // Gleichzeitigkeit nur an Startpunkten prüfen: Dort ändert sie sich nach oben.
    const punkte = [t.beginn, ...andere.map((o) => o.beginn).filter((p) => p > t.beginn && p < t.bis)];
    const max = Math.max(...punkte.map((p) => 1 + andere.filter((o) => o.beginn <= p && o.bis > p).length));
    if (max > kapazitaet(t.tag)) ergebnis.add(t.id);
  }
  return ergebnis;
}

// ---------------------------------------------------------------------------
// Unterweisung
// ---------------------------------------------------------------------------

export function unterweisungGueltigBis(bestaetigtTag: string, monate: number): string {
  return plusMonate(bestaetigtTag, monate);
}

/** Braucht die Person eine (neue) Unterweisung? Ohne Nachweis oder abgelaufen. */
export function unterweisungOffen(letzte: { gueltig_bis: string | null } | undefined, heute: string): boolean {
  return !letzte || (letzte.gueltig_bis !== null && letzte.gueltig_bis < heute);
}

// ---------------------------------------------------------------------------
// Fälligkeiten
// ---------------------------------------------------------------------------

export type FaelligArt = "aufgabe" | "kuendigung" | "vertragsende" | "leasing" | "update" | "unterweisung";
export type Stufe = "ueberfaellig" | "bald" | "spaeter";

export type Faelligkeit = {
  /** Eindeutig je Anlass und Datum: für Erinnerungen genau einmal (automatik_log) */
  schluessel: string;
  art: FaelligArt;
  titel: string;
  detail: string;
  datum: string;
  stufe: Stufe;
  geraetId: string | null;
  vertragId?: string;
  aufgabeId?: string;
  aufgabenArt?: AufgabenArt;
};

export function stufe(datum: string, heute: string, vorlaufTage: number): Stufe {
  if (datum < heute) return "ueberfaellig";
  return tageZwischen(heute, datum) <= vorlaufTage ? "bald" : "spaeter";
}

export type FaelligGeraet = {
  id: string;
  name: string;
  inventarnummer: string;
  abgang_am: string | null;
  anschaffungsart: string;
  laufzeit_ende: string | null;
  kuendigungsfrist_wert: number | null;
  kuendigungsfrist_einheit: "tag" | "woche" | "monat";
  software_stand_am: string | null;
  update_intervall_wert: number | null;
  update_intervall_einheit: Einheit;
};

export type FaelligAufgabe = { id: string; geraet_id: string; art: AufgabenArt; name: string; naechste_am: string; aktiv: boolean };
export type FaelligVertrag = VertragFristen & { id: string; typ: VertragsTyp; bezeichnung: string; geraet_ids: string[]; erinnern: boolean };

/**
 * Alles, was an Geräten ansteht, nach Datum sortiert. Pflege ist kurzfristig und steht in der Team-App; sie zählt
 * hier nur, wenn sie überfällig ist (`mitPflege`). Ausgemusterte Geräte zählen nicht.
 */
export function faelligkeiten(
  d: { geraete: FaelligGeraet[]; aufgaben: FaelligAufgabe[]; vertraege: FaelligVertrag[]; unterweisungen?: { geraetId: string; personName: string; datum: string | null }[] },
  heute: string,
  vorlaufTage: number,
  mitPflege = true,
): Faelligkeit[] {
  const aktiv = new Map(d.geraete.filter((g) => !g.abgang_am).map((g) => [g.id, g]));
  const name = (id: string) => {
    const g = aktiv.get(id);
    return g ? `${g.name} · ${g.inventarnummer}` : "";
  };
  const liste: Faelligkeit[] = [];
  for (const a of d.aufgaben) {
    if (!a.aktiv || !aktiv.has(a.geraet_id)) continue;
    const s = stufe(a.naechste_am, heute, a.art === "pflege" ? 0 : vorlaufTage);
    if (a.art === "pflege" && (!mitPflege || s !== "ueberfaellig")) continue;
    // „Wartung: Wartung“ vermeiden, wenn die Art schon im Namen steht
    const titel = a.name.toLowerCase().includes(AUFGABEN_ARTEN[a.art].toLowerCase()) ? a.name : `${AUFGABEN_ARTEN[a.art]}: ${a.name}`;
    liste.push({ schluessel: `aufgabe:${a.id}:${a.naechste_am}`, art: "aufgabe", titel, detail: name(a.geraet_id), datum: a.naechste_am, stufe: s, geraetId: a.geraet_id, aufgabeId: a.id, aufgabenArt: a.art });
  }
  for (const v of d.vertraege) {
    if (!v.erinnern) continue;
    const geraete = v.geraet_ids.filter((id) => aktiv.has(id));
    if (v.geraet_ids.length && !geraete.length) continue;
    const st = vertragStand(v, heute);
    const detail = geraete.map(name).join(", ");
    if (st.kuendigenBis) {
      liste.push({ schluessel: `kuendigung:${v.id}:${st.kuendigenBis}`, art: "kuendigung", titel: `Kündigungsfrist: ${v.bezeichnung}`, detail, datum: st.kuendigenBis, stufe: stufe(st.kuendigenBis, heute, vorlaufTage), geraetId: geraete[0] ?? null, vertragId: v.id });
    } else if (st.ende && !st.abgelaufen) {
      const titel = v.typ === "garantie" ? `Garantie endet: ${v.bezeichnung}` : `${VERTRAGS_TYPEN[v.typ]} endet: ${v.bezeichnung}`;
      liste.push({ schluessel: `vertragsende:${v.id}:${st.ende}`, art: "vertragsende", titel, detail, datum: st.ende, stufe: stufe(st.ende, heute, vorlaufTage), geraetId: geraete[0] ?? null, vertragId: v.id });
    }
  }
  for (const g of aktiv.values()) {
    if ((g.anschaffungsart === "leasing" || g.anschaffungsart === "miete" || g.anschaffungsart === "finanzierung") && g.laufzeit_ende && g.laufzeit_ende >= heute) {
      const frist = g.anschaffungsart !== "finanzierung" && g.kuendigungsfrist_wert != null ? minusIntervall(g.laufzeit_ende, g.kuendigungsfrist_wert, g.kuendigungsfrist_einheit) : null;
      const datum = frist ?? g.laufzeit_ende;
      const was = g.anschaffungsart === "finanzierung" ? "Finanzierung endet" : frist ? `Kündigungsfrist ${g.anschaffungsart === "leasing" ? "Leasing" : "Miete"}` : `${g.anschaffungsart === "leasing" ? "Leasing" : "Miete"} endet`;
      liste.push({ schluessel: `leasing:${g.id}:${datum}`, art: "leasing", titel: was, detail: name(g.id), datum, stufe: stufe(datum, heute, vorlaufTage), geraetId: g.id });
    }
    if (g.update_intervall_wert) {
      const datum = g.software_stand_am ? plusIntervall(g.software_stand_am, g.update_intervall_wert, g.update_intervall_einheit) : heute;
      liste.push({ schluessel: `update:${g.id}:${datum}`, art: "update", titel: g.software_stand_am ? "Software aktualisieren" : "Software-Stand eintragen", detail: name(g.id), datum, stufe: stufe(datum, heute, vorlaufTage), geraetId: g.id });
    }
  }
  for (const u of d.unterweisungen ?? []) {
    if (!aktiv.has(u.geraetId)) continue;
    const datum = u.datum ?? heute;
    liste.push({ schluessel: `unterweisung:${u.geraetId}:${u.personName}:${datum}`, art: "unterweisung", titel: `Unterweisung: ${u.personName}`, detail: name(u.geraetId), datum, stufe: stufe(datum, heute, vorlaufTage), geraetId: u.geraetId });
  }
  return liste.sort((a, b) => a.datum.localeCompare(b.datum) || a.titel.localeCompare(b.titel));
}

// ---------------------------------------------------------------------------
// Eingangsrechnungen
// ---------------------------------------------------------------------------

export type ErPosition = { netto_cent: number; mwst_satz: number };

/** Summen einer Eingangsrechnung: Steuer je Satz gerundet (wie auf dem Beleg des Lieferanten üblich). */
export function erSummen(positionen: ErPosition[]): { netto: number; steuer: number; brutto: number; jeSatz: { satz: number; netto: number; steuer: number }[] } {
  const saetze = new Map<number, number>();
  for (const p of positionen) saetze.set(Number(p.mwst_satz), (saetze.get(Number(p.mwst_satz)) ?? 0) + p.netto_cent);
  const jeSatz = [...saetze].sort(([a], [b]) => b - a).map(([satz, netto]) => ({ satz, netto, steuer: Math.round((netto * satz) / 100) }));
  const netto = jeSatz.reduce((s, x) => s + x.netto, 0);
  const steuer = jeSatz.reduce((s, x) => s + x.steuer, 0);
  return { netto, steuer, brutto: netto + steuer, jeSatz };
}

/** Ist eine Eingangsrechnung offen, überfällig oder bezahlt? Gutschriften (negativ) gelten nie als überfällig. */
export function erStand(r: { bezahlt_am: string | null; faellig_am: string | null; summe_brutto_cent: number }, heute: string): "bezahlt" | "ueberfaellig" | "offen" {
  if (r.bezahlt_am) return "bezahlt";
  if (r.summe_brutto_cent > 0 && r.faellig_am && r.faellig_am < heute) return "ueberfaellig";
  return "offen";
}

/**
 * Vergleichsform einer Rechnungsnummer des Lieferanten: Groß-/Kleinschreibung, Leerzeichen und Trennzeichen
 * zählen nicht („RE 2026/0042“ = „re-2026-0042“), reine Zahlen ohne führende Nullen („0042“ = „42“). Großzügig,
 * weil daraus nur ein Hinweis wird: Lieber einmal zu oft „schon erfasst“ als dieselbe Rechnung doppelt gebucht.
 */
export function rechnungsnummerSchluessel(nummer: string): string {
  const s = nummer.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, "") : s;
}

/** Partner einer Mail: über eine eingetragene Adresse oder die Domain. Groß- und Kleinschreibung egal. */
export function partnerZurAdresse<T extends { id: string; email: string; mail_domain: string; kontakte: { email: string }[] }>(partner: T[], adresse: string): T | null {
  const a = adresse.trim().toLowerCase();
  if (!a.includes("@")) return null;
  const domain = a.split("@")[1];
  return (
    partner.find((p) => p.email.toLowerCase() === a || p.kontakte.some((k) => k.email.toLowerCase() === a)) ??
    partner.find((p) => p.mail_domain && (domain === p.mail_domain.toLowerCase().replace(/^@/, "") || domain.endsWith(`.${p.mail_domain.toLowerCase().replace(/^@/, "")}`))) ??
    null
  );
}

/** Inventarnummer aus einem gescannten Text: ganze Adresse (…/g/INV-0007) oder nur die Nummer. */
export function inventarAusText(text: string): string | null {
  const t = text.trim();
  const m = /\/g\/([A-Za-z0-9-]{1,40})\/?(?:[?#].*)?$/.exec(t) ?? /^([A-Za-z]{2,5}-?\d{1,8})$/.exec(t);
  if (!m) return null;
  const roh = m[1].toUpperCase();
  const z = /^([A-Z]+)-?(\d+)$/.exec(roh);
  return z ? `${z[1]}-${z[2].padStart(4, "0")}` : roh;
}

/** Die je Steuersatz gerundete Belegsteuer auf die Sachkonten verteilen.
 * Differenzen der kumulierten Steuer ergeben auch bei Gutschriften exakt die Belegsumme. */
export function kontenMitSteuer(gruppen: { konto: string; satz: number; netto: number }[]) {
  const summen = new Map<number, number>();
  return [...gruppen].sort((a, b) => a.konto.localeCompare(b.konto) || a.satz - b.satz).map((g) => {
    const vorher = summen.get(g.satz) ?? 0;
    const jetzt = vorher + g.netto;
    summen.set(g.satz, jetzt);
    const steuer = Math.round(jetzt * g.satz / 100) - Math.round(vorher * g.satz / 100);
    return { ...g, brutto: g.netto + steuer };
  });
}
