/** Personalkosten: rechnen ohne Datenbank (getestet). Beträge in Cent, Zeiten in Stunden. */
import type { PlanPerson } from "../planung";

export type Lohnart = "monat" | "stunde";

export type Personalkosten = {
  /** Festes Monatsgehalt oder Bezahlung nach Stunden */
  lohnart: Lohnart;
  /** Bruttogehalt im Monat, 0 bei Stundenlohn */
  gehalt_monat_cent: number;
  /** Bruttolohn je Stunde, null bei Monatsgehalt */
  stundenlohn_cent: number | null;
  /** Arbeitgeberanteil zur Sozialversicherung samt Umlagen, Prozent vom Brutto */
  nebenkosten_prozent: number;
  /** Urlaubs-, Weihnachtsgeld, Prämien im Jahr (brutto) */
  sonderzahlung_jahr_cent: number;
  /** Feiertage und Krankheitstage im Jahr */
  fehltage: number;
};

/** Vorgabe für neue Personen: übliche Größenordnung, der Inhaber passt sie an. */
export const KOSTEN_STANDARD = { nebenkosten_prozent: 21, fehltage: 15 };

const WOCHEN_IM_JAHR = 365.25 / 7;

/** Stunden und Arbeitstage je Woche laut Wochenplan; bei wechselnden Wochen der Durchschnitt aus beiden. */
export function wochenzeit(plan: PlanPerson["wochenplan"]): { stunden: number; tage: number } {
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const woche = (art: "gerade" | "ungerade") => {
    const zeilen = plan.filter((z) => z.woche === "jede" || z.woche === art);
    return { min: zeilen.reduce((s, z) => s + min(z.ende) - min(z.beginn), 0), tage: new Set(zeilen.map((z) => z.wochentag)).size };
  };
  const [a, b] = [woche("gerade"), woche("ungerade")];
  return { stunden: (a.min + b.min) / 120, tage: (a.tage + b.tage) / 2 };
}

export type Kostenrechnung = {
  /** Was die Person den Betrieb im Jahr und im Durchschnitt je Monat kostet; null bei Stundenlohn ohne Wochenplan */
  jahr_cent: number | null;
  monat_cent: number | null;
  /** null bei Monatsgehalt ohne Wochenplan: Dann fehlt die Zahl der Stunden */
  je_bezahlte_stunde_cent: number | null;
  /** Kosten je Stunde, in der die Person wirklich da ist (ohne Urlaub, Feiertage, Krankheit) */
  je_arbeitsstunde_cent: number | null;
  arbeitsstunden_jahr: number | null;
};

export function kostenRechnen(k: Personalkosten, plan: PlanPerson["wochenplan"], urlaubstage: number): Kostenrechnung {
  const w = wochenzeit(plan);
  const bezahlt = w.stunden * WOCHEN_IM_JAHR;
  const mitNebenkosten = (cent: number) => Math.round(cent * (1 + k.nebenkosten_prozent / 100));
  if (k.lohnart === "stunde" && bezahlt <= 0) {
    // Der Satz je Stunde steht auch ohne Wochenplan fest, Monat und Jahr nicht. Sonderzahlungen fehlen darin.
    return { jahr_cent: null, monat_cent: null, je_bezahlte_stunde_cent: mitNebenkosten(k.stundenlohn_cent ?? 0), je_arbeitsstunde_cent: null, arbeitsstunden_jahr: null };
  }
  // Auch nach Stunden Bezahlte bekommen Urlaub, Feiertage und Krankheit bezahlt, also zählen alle Stunden des Plans
  const lohn = k.lohnart === "stunde" ? (k.stundenlohn_cent ?? 0) * bezahlt : k.gehalt_monat_cent * 12;
  const jahr = mitNebenkosten(lohn + k.sonderzahlung_jahr_cent);
  // Ein freier Tag kostet so viele Stunden wie ein durchschnittlicher Arbeitstag dieser Person (Teilzeit!)
  const gearbeitet = w.tage ? bezahlt - (urlaubstage + k.fehltage) * (w.stunden / w.tage) : 0;
  return {
    jahr_cent: jahr,
    monat_cent: Math.round(jahr / 12),
    je_bezahlte_stunde_cent: bezahlt > 0 ? Math.round(jahr / bezahlt) : null,
    je_arbeitsstunde_cent: gearbeitet > 0 ? Math.round(jahr / gearbeitet) : null,
    arbeitsstunden_jahr: gearbeitet > 0 ? Math.round(gearbeitet) : null,
  };
}
