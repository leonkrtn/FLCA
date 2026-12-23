/**
 * Treueprogramm ohne Datenbank (getestet in regeln.test.ts): Stufen nach Besuchen, Punktestand mit Verfall,
 * Punkte für eine Rechnung und der Stufen-Rabatt auf den Arbeitslohn. Läuft auf dem Server und im Browser,
 * deshalb ohne Abhängigkeiten.
 *
 * Es zählt nur, was seit dem Anlegen des Kundenkontos passiert (Wunsch des Betreibers): Wer kein Konto hat,
 * sammelt nicht, und frühere Besuche zählen nicht nach.
 */

export type Stufe = {
  /** Ab so vielen Besuchen (erledigte Termine) */
  ab: number;
  name: string;
  /** Keine Anzahlung mehr bei Online-Terminen */
  ohneAnzahlung: boolean;
  /** Rabatt auf Arbeitslohn in Prozent (0 = keiner) */
  rabattProzent: number;
};

export const STUFEN_STANDARD: Stufe[] = [
  { ab: 3, name: "Stammkunde", ohneAnzahlung: true, rabattProzent: 0 },
  { ab: 5, name: "Stammkunde Silber", ohneAnzahlung: true, rabattProzent: 5 },
  { ab: 10, name: "Stammkunde Gold", ohneAnzahlung: true, rabattProzent: 10 },
];

export type Besuch = { status: string; beginn: string | null };

/**
 * Besuche, die für die Stufe zählen: erledigte Termine seit dem Konto, in zeitlicher Folge. Ein „nicht
 * erschienen“ setzt den Zähler auf 0, danach geht es von vorn los.
 */
export function besucheZaehlen(termine: Besuch[], seit: string | null): number {
  if (!seit) return 0;
  const ab = new Date(seit).getTime();
  return termine
    .filter((t) => t.beginn && new Date(t.beginn).getTime() >= ab && (t.status === "erledigt" || t.status === "nicht_erschienen"))
    .sort((a, b) => new Date(a.beginn!).getTime() - new Date(b.beginn!).getTime())
    .reduce((n, t) => (t.status === "erledigt" ? n + 1 : 0), 0);
}

/** Die erreichte Stufe (höchste, deren Schwelle erreicht ist), oder null. */
export function stufeFuer(besuche: number, stufen: Stufe[]): Stufe | null {
  return [...stufen].sort((a, b) => b.ab - a.ab).find((s) => besuche >= s.ab) ?? null;
}

/** Die nächste Stufe mit den noch fehlenden Besuchen, oder null an der Spitze. */
export function naechsteStufe(besuche: number, stufen: Stufe[]): { stufe: Stufe; fehlen: number } | null {
  const s = [...stufen].sort((a, b) => a.ab - b.ab).find((x) => x.ab > besuche);
  return s ? { stufe: s, fehlen: s.ab - besuche } : null;
}

export type Buchung = { punkte: number; erstellt_am: string };

/**
 * Punktestand am Stichtag. Gutschriften verfallen `verfallJahre` nach ihrem Datum; Einlösungen und
 * Rücknahmen verbrauchen zuerst die ältesten noch gültigen Punkte. Was beim Verfall noch übrig war, ist weg.
 * Reichen die Punkte nicht (zwei Einlösungen gleichzeitig, Storno nach dem Einlösen), geht der Stand unter 0 und
 * spätere Gutschriften gleichen das zuerst aus: `praemieEinloesen` erkennt daran, dass es zurücknehmen muss.
 * Was schon verfallen ist, zählt bei einer Rücknahme nicht als Schuld.
 * `baldVerfallend`: wie viele davon in den nächsten 90 Tagen ablaufen (Hinweis im Konto), ab `baldAm`.
 */
export function punkteStand(buchungen: Buchung[], heute: string, verfallJahre: number): { stand: number; baldVerfallend: number; baldAm: string | null } {
  const stichtag = new Date(`${heute}T12:00:00Z`).getTime();
  const plusJahre = (iso: string) => {
    const d = new Date(iso);
    d.setUTCFullYear(d.getUTCFullYear() + verfallJahre);
    return d.getTime();
  };
  const sortiert = [...buchungen].sort((a, b) => new Date(a.erstellt_am).getTime() - new Date(b.erstellt_am).getTime());
  // Offene Gutschriften als Töpfe, älteste zuerst
  const toepfe: { rest: number; ablauf: number }[] = [];
  let verfallen = 0;
  let schuld = 0;
  const verfallenBis = (zeit: number) => {
    for (const t of toepfe) {
      if (verfallJahre <= 0 || t.ablauf > zeit) continue;
      verfallen += t.rest;
      t.rest = 0;
    }
  };
  for (const b of sortiert) {
    const zeit = new Date(b.erstellt_am).getTime();
    verfallenBis(zeit);
    if (b.punkte > 0) {
      const ausgleich = Math.min(schuld, b.punkte);
      schuld -= ausgleich;
      toepfe.push({ rest: b.punkte - ausgleich, ablauf: plusJahre(b.erstellt_am) });
      continue;
    }
    let offen = -b.punkte;
    for (const t of toepfe) {
      if (!offen) break;
      const weg = Math.min(t.rest, offen);
      t.rest -= weg;
      offen -= weg;
    }
    const ausVerfallenem = Math.min(verfallen, offen);
    verfallen -= ausVerfallenem;
    schuld += offen - ausVerfallenem;
  }
  verfallenBis(stichtag);
  const stand = toepfe.reduce((s, t) => s + t.rest, 0) - schuld;
  const grenze = stichtag + 90 * 86400000;
  const bald = toepfe.filter((t) => t.rest > 0 && verfallJahre > 0 && t.ablauf <= grenze);
  const baldAm = bald.length ? new Date(Math.min(...bald.map((t) => t.ablauf))).toISOString().slice(0, 10) : null;
  return { stand, baldVerfallend: bald.reduce((s, t) => s + t.rest, 0), baldAm };
}

/** Punkte für einen gezahlten Betrag: je vollem Euro (abgerundet), nie negativ. */
export function punkteFuerBetrag(bruttoCent: number, jeEuro: number): number {
  return Math.max(0, Math.floor((bruttoCent / 100) * jeEuro));
}

type Pos = {
  text: string;
  menge: number;
  einzel_netto_cent?: number;
  einzel_brutto_cent?: number;
  mwst_satz: number;
  artikel_id?: string | null;
  lohnart?: string | null;
  ek_cent?: number | null;
  rabatt?: unknown;
  angebot?: string | null;
};

/**
 * Arbeitslohn einer Position: Lohnzeilen (Stundensatz) und Leistungen aus der Preisliste mit Dauer (Radwechsel,
 * Ölservice), nicht Teile (Einkaufspreis), Rabattzeilen und Positionen mit laufendem Angebot (dort gilt der
 * bessere Preis, nicht beides).
 */
export function istArbeitslohn(p: Pos, leistungIds: ReadonlySet<string>): boolean {
  if (p.rabatt || p.angebot || p.ek_cent != null) return false;
  if (p.lohnart) return true;
  return Boolean(p.artikel_id && leistungIds.has(p.artikel_id));
}

/** Stufen-Rabatt als feste Rabattzeile (netto), damit er nur den Arbeitslohn mindert. null = nichts abzuziehen. */
export function treueRabattZeile(positionen: Pos[], prozent: number, stufe: string, leistungIds: ReadonlySet<string>) {
  if (!prozent || positionen.some((p) => p.einzel_netto_cent == null && p.einzel_brutto_cent != null)) return null;
  const lohn = positionen.filter((p) => istArbeitslohn(p, leistungIds)).reduce((s, p) => s + Math.round(p.menge * (p.einzel_netto_cent ?? 0)), 0);
  const betrag = Math.round((lohn * prozent) / 100);
  if (betrag <= 0) return null;
  return {
    text: `Treuerabatt ${stufe}: ${prozent} % auf Arbeitslohn`,
    menge: 1,
    einheit: "",
    einzel_netto_cent: 0,
    mwst_satz: 19,
    rabatt: { betrag_cent: betrag },
  };
}

/** Satz unten auf der Rechnung (beim Stellen festgehalten). */
export function treueHinweis(a: { punkte: number; stand: number; stufe: Stufe | null }): string {
  const zahl = (n: number) => new Intl.NumberFormat("de-DE").format(n);
  const teile = [
    a.punkte > 0 ? `Mit dieser Rechnung sammeln Sie ${zahl(a.punkte)} Punkte, sobald sie bezahlt ist.` : "",
    `Ihr Punktestand: ${zahl(a.stand)} Punkte.`,
    a.stufe ? `Ihre Stufe: ${a.stufe.name}${a.stufe.rabattProzent ? ` (${a.stufe.rabattProzent} % auf Arbeitslohn)` : ""}.` : "",
  ];
  return teile.filter(Boolean).join(" ");
}

/** Einlöse-Code ohne verwechselbare Zeichen (0/O, 1/I/L), aus Zufallszahlen des Aufrufers. */
export function codeAus(zufall: number[]): string {
  const zeichen = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  return zufall
    .slice(0, 6)
    .map((z) => zeichen[Math.abs(Math.floor(z)) % zeichen.length])
    .join("");
}
