/**
 * Wann die Erinnerungen an Kunden rausgehen (HU, Service, Termin am Vortag). Ohne Datenbank, getestet; der Takt
 * (`src/lib/automatik.ts`) lädt nur und schickt.
 *
 * Jede Erinnerung hat ein Fenster von einigen Tagen statt eines einzelnen Tags: Fällt der Takt einen Tag aus,
 * wird nachgeholt. Doppelt geht nichts raus, `automatik_log` hält je Fahrzeug und Anlass fest, was gesendet ist.
 * Ein Fenster statt „alles Überfällige“ verhindert, dass beim Einschalten auf einen Schlag alle alten Kunden
 * angeschrieben werden.
 */
import { plusMonate, plusTage } from "../zeit";

/** So viele Tage nach dem eigentlichen Sendetag holt der Takt eine HU-Erinnerung noch nach. */
export const HU_NACHHOLEN_TAGE = 7;
/** Dasselbe für die Service-Erinnerung (der Tag ist ohnehin nur geschätzt). */
export const SERVICE_NACHHOLEN_TAGE = 14;

/** Grenzen der Einstellungen, auch beim Speichern geprüft. */
export const GRENZEN = {
  erinnerungStunden: [6, 72],
  huTage: [7, 90],
  serviceMonate: [6, 36],
} as const;

/** Tag, an dem die HU-Erinnerung fällig ist: so viele Tage vor dem 1. des HU-Monats („YYYY-MM“). Ungültig: null. */
export function huSendetag(huMonat: string, tageVorher: number): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(huMonat)) return null;
  return plusTage(`${huMonat}-01`, -tageVorher);
}

export function huErinnerungFaellig(heute: string, huMonat: string, tageVorher: number): boolean {
  const tag = huSendetag(huMonat, tageVorher);
  return tag !== null && heute >= tag && heute <= plusTage(tag, HU_NACHHOLEN_TAGE);
}

/** HU-Monate, deren Erinnerung heute dran ist (für die Abfrage der Fahrzeuge). */
export function huMonateFaellig(heute: string, tageVorher: number): string[] {
  const monate: string[] = [];
  // Bei höchstens 90 Tagen Vorlauf liegt der HU-Monat im laufenden oder einem der nächsten vier Monate.
  for (let i = 0; i <= 4; i++) {
    const monat = plusMonate(`${heute.slice(0, 7)}-01`, i).slice(0, 7);
    if (huErinnerungFaellig(heute, monat, tageVorher)) monate.push(monat);
  }
  return monate;
}

/** Ist die Service-Erinnerung heute dran, wenn der letzte erledigte Termin am Tag `letzterBesuch` war? */
export function serviceFaellig(heute: string, letzterBesuch: string, monateNach: number): boolean {
  const tag = plusMonate(letzterBesuch, monateNach);
  return heute >= tag && heute <= plusTage(tag, SERVICE_NACHHOLEN_TAGE);
}

/** Zeitraum der letzten Besuche, die heute dran sein können (großzügig, `serviceFaellig` entscheidet genau). */
export function serviceZeitraum(heute: string, monateNach: number): { von: string; bis: string } {
  return { von: plusTage(plusMonate(heute, -monateNach), -SERVICE_NACHHOLEN_TAGE - 3), bis: plusTage(plusMonate(heute, -monateNach), 3) };
}

export type Besuch = {
  id: string;
  kunde_id: string;
  fahrzeug_id: string | null;
  status: string;
  /** Berliner Tag des Termins („YYYY-MM-DD“), leer bei einem Auftrag ohne Termin */
  tag: string | null;
};

/** Noch offen: Der Kunde ist ohnehin im Gespräch mit uns, dann keine Erinnerung. */
const OFFEN = new Set(["angefragt", "bestaetigt", "ungeplant"]);

/**
 * Termine, zu denen heute eine Service-Erinnerung rausgeht: je Fahrzeug (ohne Fahrzeug: je Kunde) der letzte
 * erledigte Termin, wenn er genau so lange her ist und beim Kunden nichts Offenes ansteht (Anfrage, Termin,
 * Auftrag ohne Termin). `besuche` sind alle Termine der fraglichen Kunden.
 */
export function serviceErinnerungen(besuche: Besuch[], heute: string, monateNach: number): Besuch[] {
  const offen = new Set(besuche.filter((b) => OFFEN.has(b.status) && (b.tag === null || b.tag >= heute)).map((b) => b.kunde_id));
  const letzter = new Map<string, Besuch>();
  for (const b of besuche) {
    if (b.status !== "erledigt" || !b.tag) continue;
    const schluessel = b.fahrzeug_id ?? `kunde:${b.kunde_id}`;
    const bisher = letzter.get(schluessel);
    if (!bisher || b.tag > bisher.tag!) letzter.set(schluessel, b);
  }
  return [...letzter.values()].filter((b) => !offen.has(b.kunde_id) && serviceFaellig(heute, b.tag!, monateNach));
}

/** Fenster für die Termin-Erinnerung in Stunden ab jetzt: etwas früher bis etwas später als eingestellt. */
export function erinnerungsFenster(stundenVorher: number): { abStd: number; bisStd: number } {
  return { abStd: Math.max(1, stundenVorher - 4), bisStd: stundenVorher + 2 };
}

/** Für `{tag}`: „heute“, „morgen“, „übermorgen“ oder „am <Datum>“ (das Datum lang, vom Aufrufer formatiert). */
export function tagWort(heute: string, tag: string, langText: string): string {
  if (tag === heute) return "heute";
  if (tag === plusTage(heute, 1)) return "morgen";
  if (tag === plusTage(heute, 2)) return "übermorgen";
  return `am ${langText}`;
}
