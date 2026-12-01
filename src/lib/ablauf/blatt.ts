/**
 * Aufbau des ausgedruckten Ablaufplans, in Millimetern auf A4 (Ursprung oben links). Ohne Abhängigkeiten, weil
 * dieselben Maße an zwei Stellen gebraucht werden: beim Drucken (PDF auf dem Server) und beim Einlesen des
 * Scans (im Browser). Was hier steht, muss deshalb zu `pdf.tsx` und `erkennen.ts` passen.
 *
 * Damit ein Scan oder Handyfoto wieder lesbar ist, trägt jede Seite vier volle Quadrate in den Ecken (daraus
 * ergibt sich die Lage des Blatts im Bild, auch schräg fotografiert) und einen QR-Code mit dem Ausdruck und der
 * Seite. Was abgehakt ist, steht in den Kästen links; die Lage jedes Kastens wird beim Drucken gespeichert
 * (`druckLayout`), damit ein späterer Scan auch dann passt, wenn der Plan inzwischen geändert wurde.
 */

export type Punkt = { x: number; y: number };
export type Rechteck = { x: number; y: number; b: number; h: number };

export const SEITE = { breite: 210, hoehe: 297 } as const;

/** Kantenlänge der Ecken-Marken und ihre Mittelpunkte: oben links, oben rechts, unten rechts, unten links. */
export const MARKE = 8;
export const MARKEN: readonly Punkt[] = [
  { x: 14, y: 14 },
  { x: 196, y: 14 },
  { x: 196, y: 283 },
  { x: 14, y: 283 },
];

/** QR-Code oben rechts, ohne Ruhezone gedruckt (die weiße Fläche drumherum hält das Layout frei). */
export const QR: Rechteck = { x: 164, y: 24, b: 28, h: 28 };

/** Linker Rand des Inhalts und rechter Rand (innerhalb der Marken). */
export const LINKS = 22;
export const RECHTS = 192;

/** Kasten zum Abhaken, Textspalte daneben und das Feld für das Kürzel rechts. */
export const KASTEN = 6;
export const TEXT_X = 32;
export const KUERZEL_X = 172;
/** Zeilenhöhe des Textes (10 pt mit etwas Durchschuss) und Zeichen je Zeile (vorsichtig geschätzt für Barlow). */
export const ZEILE = 4.6;
export const ZEICHEN_JE_ZEILE = 66;
export const MAX_ZEILEN = 4;

/** Erste Zeile der Punkte und unterste Kante, bis zu der Punkte stehen dürfen. */
export const START_Y = 60;
export const ENDE_Y = 272;

/** Abschluss auf der letzten Seite: Überschrift, linierte Fläche für Bemerkungen, Kasten „alles erledigt“. */
export const NOTIZ_ZEILEN = 6;
export const NOTIZ_ABSTAND = 8;
export const ABSCHLUSS_HOEHE = 6 + NOTIZ_ZEILEN * NOTIZ_ABSTAND + 6 + 14;

/** Zeilenumbruch nach Wörtern; überlange Wörter werden hart geteilt. Mehr als `max` Zeilen enden mit „…“. */
export function umbrechen(text: string, breite = ZEICHEN_JE_ZEILE, max = MAX_ZEILEN): string[] {
  const zeilen: string[] = [];
  let aktuell = "";
  for (const roh of text.replace(/\s+/g, " ").trim().split(" ")) {
    let wort = roh;
    while (wort.length > breite) {
      if (aktuell) zeilen.push(aktuell);
      zeilen.push(wort.slice(0, breite));
      wort = wort.slice(breite);
      aktuell = "";
    }
    if (!aktuell) aktuell = wort;
    else if (aktuell.length + 1 + wort.length <= breite) aktuell += ` ${wort}`;
    else {
      zeilen.push(aktuell);
      aktuell = wort;
    }
  }
  if (aktuell) zeilen.push(aktuell);
  if (zeilen.length <= max) return zeilen.length ? zeilen : [""];
  const gekuerzt = zeilen.slice(0, max);
  gekuerzt[max - 1] = `${gekuerzt[max - 1].slice(0, breite - 1).trimEnd()}…`;
  return gekuerzt;
}

export type BlattPunkt = { id: string; text: string; erledigt: boolean; ergaenzt?: boolean };
export type BlattZeile = { id: string; zeilen: string[]; y: number; hoehe: number; kasten: Rechteck; erledigt: boolean; ergaenzt: boolean };
export type Abschluss = { y: number; notizen: Rechteck; fertig: Rechteck };
export type BlattSeite = { nummer: number; zeilen: BlattZeile[]; abschluss: Abschluss | null };

const zeilenHoehe = (n: number) => Math.max(9, n * ZEILE + 4.4);

/** Kasten einer Zeile: oben bündig mit der ersten Textzeile. */
const kastenAb = (y: number): Rechteck => ({ x: LINKS, y: y + 1.2, b: KASTEN, h: KASTEN });

function abschlussAb(y: number): Abschluss {
  const notizen = { x: LINKS, y: y + 6, b: RECHTS - LINKS, h: NOTIZ_ZEILEN * NOTIZ_ABSTAND };
  return { y, notizen, fertig: { x: LINKS, y: notizen.y + notizen.h + 6, b: KASTEN, h: KASTEN } };
}

/**
 * Verteilt die Punkte auf Seiten. Der Abschluss (Bemerkungen, „alles erledigt“) steht auf der letzten Seite
 * unter den Punkten; passt er dort nicht mehr hin, bekommt er eine eigene Seite.
 */
export function blattAufteilen(punkte: BlattPunkt[]): BlattSeite[] {
  const seiten: BlattSeite[] = [];
  let zeilen: BlattZeile[] = [];
  let y = START_Y;
  for (const p of punkte) {
    const text = umbrechen(p.text);
    const hoehe = zeilenHoehe(text.length);
    if (y + hoehe > ENDE_Y && zeilen.length) {
      seiten.push({ nummer: seiten.length + 1, zeilen, abschluss: null });
      zeilen = [];
      y = START_Y;
    }
    zeilen.push({ id: p.id, zeilen: text, y, hoehe, kasten: kastenAb(y), erledigt: p.erledigt, ergaenzt: Boolean(p.ergaenzt) });
    y += hoehe;
  }
  const abschlussY = y + 4;
  if (abschlussY + ABSCHLUSS_HOEHE <= ENDE_Y) {
    seiten.push({ nummer: seiten.length + 1, zeilen, abschluss: abschlussAb(abschlussY) });
  } else {
    seiten.push({ nummer: seiten.length + 1, zeilen, abschluss: null });
    seiten.push({ nummer: seiten.length + 1, zeilen: [], abschluss: abschlussAb(START_Y) });
  }
  return seiten;
}

/** Was beim Drucken gespeichert wird und beim Einlesen gebraucht wird. */
export type DruckSeite = { kaesten: { id: string; r: Rechteck }[]; fertig: Rechteck | null; notizen: Rechteck | null };
export type DruckLayout = { version: 1; seiten: DruckSeite[] };

export function druckLayout(seiten: BlattSeite[]): DruckLayout {
  return {
    version: 1,
    seiten: seiten.map((s) => ({
      kaesten: s.zeilen.map((z) => ({ id: z.id, r: z.kasten })),
      fertig: s.abschluss?.fertig ?? null,
      notizen: s.abschluss?.notizen ?? null,
    })),
  };
}

/** Prüft ein gespeichertes Layout (kommt aus jsonb), bevor ein Scan damit ausgewertet wird. */
export function istDruckLayout(x: unknown): x is DruckLayout {
  const r = (v: unknown) => Boolean(v) && typeof v === "object" && ["x", "y", "b", "h"].every((k) => typeof (v as Record<string, unknown>)[k] === "number");
  if (!x || typeof x !== "object" || (x as DruckLayout).version !== 1 || !Array.isArray((x as DruckLayout).seiten)) return false;
  return (x as DruckLayout).seiten.every(
    (s) => Array.isArray(s.kaesten) && s.kaesten.every((k) => typeof k.id === "string" && r(k.r)) && (s.fertig === null || r(s.fertig)) && (s.notizen === null || r(s.notizen)),
  );
}

/**
 * Inhalt des QR-Codes: eine Adresse, die auch mit der Handykamera direkt zum Plan führt (`/ap/<druck>/<seite>`).
 * Beim Einlesen zählt nur der Pfad, nicht die Domain (die Adresse der Seite kann sich ändern).
 */
export function qrInhalt(basis: string, druckId: string, seite: number): string {
  return `${basis.replace(/\/$/, "")}/ap/${druckId}/${seite}`;
}

export function qrLesen(text: string): { druckId: string; seite: number } | null {
  const m = /\/ap\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(\d{1,3})(?:[/?#]|$)/i.exec(text);
  return m ? { druckId: m[1].toLowerCase(), seite: Number(m[2]) } : null;
}
