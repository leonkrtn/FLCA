/**
 * Welche Seiten die Handy-Apps im Voraus laden. Ohne Browser und Datenbank; das Laden selbst macht
 * `src/components/mobil/vorladen.tsx`.
 *
 * Warum überhaupt: Zeigt React einmal das Ladegerüst, tauscht es den Inhalt frühestens 300 ms später ein, egal wie
 * schnell der Server war. Schnell wirkt ein Seitenwechsel also nur, wenn der Inhalt schon da ist, bevor getippt wird.
 */

/**
 * So lange hält der Router eine Seite vor (`staleTimes` in next.config.ts), gerechnet ab dem Vorladen und beim Öffnen
 * noch einmal von vorn. Ohne `Alter` darunter wären Daten deshalb bis zu doppelt so alt.
 */
export const HALTBAR_SEKUNDEN = 30;
const HALTBAR_MS = HALTBAR_SEKUNDEN * 1000;
/** Der Router zählt ab der Antwort, wir ab der Anfrage; bis hierhin könnte noch die alte Fassung gelten */
const ZUGABE_MS = 2000;
/** Nach so langer Zeit ist sicher, dass erneutes Vorladen wirklich beim Server fragt */
export const ERNEUERN_MS = HALTBAR_MS + ZUGABE_MS + 100;

/** Von wann die Daten einer Seite sind (`stand`) und wann sie zuletzt offen war (`besucht`, 0 = noch nie) */
export type Alter = { stand: number; besucht: number };

/**
 * Stand einer Seite, die jetzt vorgeladen oder geöffnet wird: der gemerkte, solange der Router sie noch vorhält, sonst
 * jetzt, weil er sie dann neu holt. Im Zweifel gilt der ältere.
 */
export function alterBeimAbruf(bisher: Alter | undefined, jetzt: number): Alter {
  const vorgehalten = bisher && jetzt <= Math.max(bisher.stand, bisher.besucht) + HALTBAR_MS + ZUGABE_MS;
  return vorgehalten ? bisher : { stand: jetzt, besucht: 0 };
}

/**
 * Älter bleibt keine geöffnete Seite stehen. Kürzer als die Vorhaltezeit, sonst fehlt nach dem Tipp auf „Neue Anfrage“
 * genau diese Anfrage; nicht null, sonst baute der Server beim schnellen Blättern jede Seite doppelt.
 */
const FRISCH_MS = 10_000;

/** Zu alt, um so stehen zu bleiben: Die Seite erscheint sofort und holt im Hintergrund den neuen Stand. */
export const zuAlt = (a: Alter, jetzt: number) => jetzt - a.stand > FRISCH_MS;

/** So viele Ziele aus dem Inhalt lädt eine Seite höchstens vor; jedes kostet den Server einen Seitenaufbau. */
export const HOECHSTENS_IM_INHALT = 6;

/** Ohne Bedienung so lange wird noch nachgeladen. Ein liegen gelassenes Handy soll den Server nicht beschäftigen. */
export const RUHE_NACH_MS = 60_000;

/** Bereiche mit eigener Hülle: Vorgeladen wird nur innerhalb, dort zählt dieselbe Anmeldung. */
const BEREICHE = ["/app", "/team"];
/** Enden wie Seiten, liefern aber Dateien */
const DATEI = /\/(?:pdf|xml|export|manifest\.webmanifest)$/;

const bereichVon = (pfad: string) => BEREICHE.find((b) => pfad === b || pfad.startsWith(`${b}/`));

/**
 * Adresse, unter der eine Seite vorgeladen wird, oder null: andere Website, anderer Bereich, Datei oder die Seite, auf
 * der man schon ist. `ziel` und `hier` sind vollständige Adressen.
 */
export function vorladeAdresse(ziel: string, hier: string): string | null {
  if (!URL.canParse(ziel) || !URL.canParse(hier)) return null;
  const z = new URL(ziel);
  const h = new URL(hier);
  const bereich = bereichVon(z.pathname);
  if (z.origin !== h.origin || !bereich || bereich !== bereichVon(h.pathname) || DATEI.test(z.pathname)) return null;
  const adresse = z.pathname + z.search;
  return adresse === h.pathname + h.search ? null : adresse;
}

/** Akten und Belege öffnet man aus einer Liste am ehesten, ein leeres Formular („neu“) am seltensten. */
const rang = (adresse: string) => (/\/neu(?:\?|$)/.test(adresse) ? 2 : /\/[0-9a-f]{8}-[0-9a-f-]{27}/.test(adresse) ? 0 : 1);

/**
 * Reihenfolge: erst Tabs und „zurück“ (die nimmt man am häufigsten), dann die sichtbaren Ziele im Inhalt, Datensätze
 * zuerst. Sonst gingen im Kalender alle Plätze an leere Felder („neuer Termin am …“).
 */
export function vorladeListe(fest: string[], inhalt: string[], hier: string, hoechstens = HOECHSTENS_IM_INHALT): string[] {
  const gueltig = (liste: string[]) => [...new Set(liste.map((x) => vorladeAdresse(x, hier)).filter((x) => x !== null))];
  const vorn = gueltig(fest);
  return [...vorn, ...gueltig(inhalt).filter((x) => !vorn.includes(x)).sort((a, b) => rang(a) - rang(b)).slice(0, hoechstens)];
}
