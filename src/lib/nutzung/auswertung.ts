/**
 * Auswertung der App-Nutzung für die Datei aus Einstellungen → App-Nutzung. Ohne Datenbank (getestet): Sie bekommt
 * die Zeilen eines Zeitraums und fasst sie so zusammen, dass man daraus ablesen kann, wo die App bremst, wo
 * Leute suchen, abbrechen oder ins Leere tippen.
 */
import { NUTZUNG_BEREICHE, type NutzungBereich, type NutzungZeile } from "./regeln";
import { berlinDatum, berlinUhrzeit, wochentag } from "../zeit";

type Zaehler = Map<string, number>;

function zaehle(m: Zaehler, k: string, n = 1) {
  m.set(k, (m.get(k) ?? 0) + n);
}

function oben(m: Zaehler, n: number): { wert: string; anzahl: number }[] {
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([wert, anzahl]) => ({ wert, anzahl }));
}

/** Wert an der Stelle `anteil` (0,5 = Median) der sortierten Liste; null ohne Werte. */
export function quantil(werte: number[], anteil: number): number | null {
  if (!werte.length) return null;
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(anteil * s.length) - 1))];
}

const LANGSAM_MS = 2000;

export type SeitenZeile = {
  pfad: string;
  bereich: NutzungBereich;
  aufrufe: number;
  personen: number;
  verweil_median_s: number | null;
  laden_median_ms: number | null;
  laden_p90_ms: number | null;
  langsam_ueber_2s: number;
  klicks: number;
  tote_klicks: number;
};

export type AktionsZeile = {
  pfad: string;
  formular: string;
  anzahl: number;
  ok: number;
  fehler: number;
  weiter: number;
  systemfehler: number;
  dauer_median_ms: number | null;
  dauer_p90_ms: number | null;
  meldungen: { wert: string; anzahl: number }[];
};

export type NutzungsBericht = {
  ueberblick: {
    ereignisse: number;
    sitzungen: number;
    personen: number;
    seitenaufrufe: number;
    tage_mit_nutzung: number;
    je_bereich: Record<NutzungBereich, { aufrufe: number; sitzungen: number; personen: number }>;
    je_rolle: Record<string, number>;
    geraete: Record<string, number>;
    als_app_installiert_anteil: number | null;
  };
  seiten: SeitenZeile[];
  langsame_seiten: SeitenZeile[];
  wege: { von: string; nach: string; anzahl: number }[];
  einstiege: { wert: string; anzahl: number }[];
  klicks: { pfad: string; ziel: string; anzahl: number; personen: number }[];
  tote_klicks: { pfad: string; ziel: string; anzahl: number }[];
  aktionen: AktionsZeile[];
  begonnen_nicht_abgeschickt: { pfad: string; begonnen: number; ohne_absenden: number; anteil: number; erste_felder: { wert: string; anzahl: number }[] }[];
  fehler_im_browser: { pfad: string; meldung: string; anzahl: number }[];
  zeiten: { je_stunde: number[]; je_wochentag: Record<string, number> };
  personen: { person: string; rolle: string | null; sitzungen: number; aufrufe: number; aktive_tage: number; aktionen: number; bereiche: string[] }[];
};

const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Fasst die Zeilen zusammen. Reihenfolge der Eingabe ist egal, sortiert wird hier nach Zeit. */
export function nutzungsBericht(eingabe: NutzungZeile[]): NutzungsBericht {
  const zeilen = [...eingabe].sort((a, b) => a.am.localeCompare(b.am));
  const sitzungen = new Set<string>();
  const personen = new Set<string>();
  const tage = new Set<string>();
  const jeBereich = Object.fromEntries(NUTZUNG_BEREICHE.map((b) => [b, { aufrufe: 0, sitzungen: new Set<string>(), personen: new Set<string>() }])) as Record<
    NutzungBereich,
    { aufrufe: number; sitzungen: Set<string>; personen: Set<string> }
  >;
  const jeRolle: Zaehler = new Map();
  const geraete: Zaehler = new Map();
  let installiert = 0;
  let mitAppAngabe = 0;

  type Seite = { bereich: NutzungBereich; aufrufe: number; personen: Set<string>; verweil: number[]; laden: number[]; klicks: number; tot: number };
  const seiten = new Map<string, Seite>();
  const seite = (pfad: string, bereich: NutzungBereich) => {
    let s = seiten.get(pfad);
    if (!s) seiten.set(pfad, (s = { bereich, aufrufe: 0, personen: new Set(), verweil: [], laden: [], klicks: 0, tot: 0 }));
    return s;
  };
  const wege: Zaehler = new Map();
  const einstiege: Zaehler = new Map();
  const klicks = new Map<string, { pfad: string; ziel: string; anzahl: number; personen: Set<string> }>();
  const tote: Zaehler = new Map();
  type Aktion = { pfad: string; formular: string; anzahl: number; ok: number; fehler: number; weiter: number; system: number; dauer: number[]; meldungen: Zaehler };
  const aktionen = new Map<string, Aktion>();
  const browserFehler: Zaehler = new Map();
  const jeStunde = Array.from({ length: 24 }, () => 0);
  const jeWochentag: Zaehler = new Map(WOCHENTAGE.map((w) => [w, 0]));
  type Person = { rolle: string | null; sitzungen: Set<string>; aufrufe: number; tage: Set<string>; aktionen: number; bereiche: Set<string> };
  const jePerson = new Map<string, Person>();

  // Je Seitenaufruf: Pfad, ob ein Feld angetippt wurde und ob abgeschickt
  const aufrufe = new Map<string, { pfad: string; eingabe: string | null; abgeschickt: boolean }>();
  const ersteSeite = new Set<string>();
  const verweil: Zaehler = new Map();

  for (const z of zeilen) {
    const zeit = new Date(z.am);
    const tag = berlinDatum(zeit);
    sitzungen.add(z.sitzung);
    tage.add(tag);
    if (z.person) personen.add(z.person);
    const b = jeBereich[z.bereich];
    b.sitzungen.add(z.sitzung);
    if (z.person) b.personen.add(z.person);
    let p: Person | undefined;
    if (z.person) {
      p = jePerson.get(z.person);
      if (!p) jePerson.set(z.person, (p = { rolle: z.rolle, sitzungen: new Set(), aufrufe: 0, tage: new Set(), aktionen: 0, bereiche: new Set() }));
      p.sitzungen.add(z.sitzung);
      p.tage.add(tag);
      p.bereiche.add(z.bereich);
    }

    if (z.art === "seite") {
      b.aufrufe++;
      zaehle(jeRolle, z.rolle ?? "unbekannt");
      if (p) p.aufrufe++;
      const s = seite(z.pfad, z.bereich);
      s.aufrufe++;
      if (z.person) s.personen.add(z.person);
      if (typeof z.daten.laden_ms === "number") {
        s.laden.push(z.daten.laden_ms);
      }
      if (typeof z.daten.breite === "string") zaehle(geraete, z.daten.breite);
      if (typeof z.daten.installiert === "boolean") {
        mitAppAngabe++;
        if (z.daten.installiert) installiert++;
      }
      const von = typeof z.daten.von === "string" ? z.daten.von : null;
      if (von && von !== z.pfad) zaehle(wege, `${von}\u0000${z.pfad}`);
      if (!ersteSeite.has(z.sitzung)) {
        ersteSeite.add(z.sitzung);
        zaehle(einstiege, z.pfad);
      }
      if (z.aufruf) aufrufe.set(z.aufruf, { pfad: z.pfad, eingabe: null, abgeschickt: false });
      const uhr = berlinUhrzeit(zeit);
      jeStunde[Number(uhr.slice(0, 2))]++;
      zaehle(jeWochentag, WOCHENTAGE[wochentag(tag) - 1]);
    } else if (z.art === "verlassen") {
      // Wer zwischendurch die App wechselt, meldet je sichtbarem Stück; die Verweildauer ist die Summe je Aufruf.
      if (z.dauer_ms !== null) {
        const k = `${z.pfad}\u0000${z.aufruf ?? z.am}`;
        verweil.set(k, (verweil.get(k) ?? 0) + z.dauer_ms);
      }
    } else if (z.art === "klick") {
      seite(z.pfad, z.bereich).klicks++;
      const k = `${z.pfad}\u0000${z.ziel ?? ""}`;
      let x = klicks.get(k);
      if (!x) klicks.set(k, (x = { pfad: z.pfad, ziel: z.ziel ?? "", anzahl: 0, personen: new Set() }));
      x.anzahl++;
      if (z.person) x.personen.add(z.person);
    } else if (z.art === "tot") {
      seite(z.pfad, z.bereich).tot++;
      zaehle(tote, `${z.pfad}\u0000${z.ziel ?? ""}`);
    } else if (z.art === "eingabe") {
      const a = z.aufruf ? aufrufe.get(z.aufruf) : undefined;
      if (a && !a.eingabe) a.eingabe = z.ziel ?? "?";
    } else if (z.art === "aktion") {
      if (p) p.aktionen++;
      const formular = z.ziel ?? "";
      const k = `${z.pfad}\u0000${formular}`;
      let x = aktionen.get(k);
      if (!x) aktionen.set(k, (x = { pfad: z.pfad, formular, anzahl: 0, ok: 0, fehler: 0, weiter: 0, system: 0, dauer: [], meldungen: new Map() }));
      x.anzahl++;
      const ergebnis = z.daten.ergebnis;
      if (ergebnis === "ok") x.ok++;
      else if (ergebnis === "fehler") x.fehler++;
      else x.weiter++;
      if (z.daten.system === true) x.system++;
      if (typeof z.daten.meldung === "string" && z.daten.meldung) zaehle(x.meldungen, z.daten.meldung);
      if (z.dauer_ms !== null) x.dauer.push(z.dauer_ms);
      const a = z.aufruf ? aufrufe.get(z.aufruf) : undefined;
      if (a) a.abgeschickt = true;
    } else if (z.art === "fehler") {
      zaehle(browserFehler, `${z.pfad}\u0000${z.ziel ?? ""}`);
    }
  }

  for (const [k, ms] of verweil) {
    const s = seiten.get(k.split("\u0000")[0]);
    if (s) s.verweil.push(ms);
  }

  const seitenListe: SeitenZeile[] = [...seiten.entries()]
    .filter(([, s]) => s.aufrufe > 0)
    .map(([pfad, s]) => ({
      pfad,
      bereich: s.bereich,
      aufrufe: s.aufrufe,
      personen: s.personen.size,
      verweil_median_s: s.verweil.length ? Math.round((quantil(s.verweil, 0.5) ?? 0) / 100) / 10 : null,
      laden_median_ms: quantil(s.laden, 0.5),
      laden_p90_ms: quantil(s.laden, 0.9),
      langsam_ueber_2s: s.laden.filter((x) => x > LANGSAM_MS).length,
      klicks: s.klicks,
      tote_klicks: s.tot,
    }))
    .sort((a, b) => b.aufrufe - a.aufrufe || a.pfad.localeCompare(b.pfad));

  // Formulare: je Seite, wie oft ein Feld angetippt und dann nicht abgeschickt wurde
  const formulare = new Map<string, { begonnen: number; ohne: number; felder: Zaehler }>();
  for (const a of aufrufe.values()) {
    if (!a.eingabe) continue;
    let f = formulare.get(a.pfad);
    if (!f) formulare.set(a.pfad, (f = { begonnen: 0, ohne: 0, felder: new Map() }));
    f.begonnen++;
    if (!a.abgeschickt) f.ohne++;
    zaehle(f.felder, a.eingabe);
  }

  const trenne = (k: string) => k.split("\u0000") as [string, string];

  return {
    ueberblick: {
      ereignisse: zeilen.length,
      sitzungen: sitzungen.size,
      personen: personen.size,
      seitenaufrufe: seitenListe.reduce((s, x) => s + x.aufrufe, 0),
      tage_mit_nutzung: tage.size,
      je_bereich: Object.fromEntries(
        NUTZUNG_BEREICHE.map((k) => [k, { aufrufe: jeBereich[k].aufrufe, sitzungen: jeBereich[k].sitzungen.size, personen: jeBereich[k].personen.size }]),
      ) as NutzungsBericht["ueberblick"]["je_bereich"],
      je_rolle: Object.fromEntries(jeRolle),
      geraete: Object.fromEntries(geraete),
      als_app_installiert_anteil: mitAppAngabe ? Math.round((installiert / mitAppAngabe) * 100) / 100 : null,
    },
    seiten: seitenListe,
    langsame_seiten: seitenListe
      .filter((s) => s.aufrufe >= 3 && (s.laden_p90_ms ?? 0) > 1000)
      .sort((a, b) => (b.laden_p90_ms ?? 0) - (a.laden_p90_ms ?? 0))
      .slice(0, 25),
    wege: oben(wege, 80).map(({ wert, anzahl }) => {
      const [von, nach] = trenne(wert);
      return { von, nach, anzahl };
    }),
    einstiege: oben(einstiege, 20),
    klicks: [...klicks.values()]
      .sort((a, b) => b.anzahl - a.anzahl || a.pfad.localeCompare(b.pfad))
      .slice(0, 200)
      .map((k) => ({ pfad: k.pfad, ziel: k.ziel, anzahl: k.anzahl, personen: k.personen.size })),
    tote_klicks: oben(tote, 50).map(({ wert, anzahl }) => {
      const [pfad, ziel] = trenne(wert);
      return { pfad, ziel, anzahl };
    }),
    aktionen: [...aktionen.values()]
      .sort((a, b) => b.anzahl - a.anzahl || a.pfad.localeCompare(b.pfad))
      .map((a) => ({
        pfad: a.pfad,
        formular: a.formular,
        anzahl: a.anzahl,
        ok: a.ok,
        fehler: a.fehler,
        weiter: a.weiter,
        systemfehler: a.system,
        dauer_median_ms: quantil(a.dauer, 0.5),
        dauer_p90_ms: quantil(a.dauer, 0.9),
        meldungen: oben(a.meldungen, 8),
      })),
    begonnen_nicht_abgeschickt: [...formulare.entries()]
      .filter(([, f]) => f.ohne > 0)
      .map(([pfad, f]) => ({ pfad, begonnen: f.begonnen, ohne_absenden: f.ohne, anteil: Math.round((f.ohne / f.begonnen) * 100) / 100, erste_felder: oben(f.felder, 5) }))
      .sort((a, b) => b.ohne_absenden - a.ohne_absenden || a.pfad.localeCompare(b.pfad))
      .slice(0, 50),
    fehler_im_browser: oben(browserFehler, 50).map(({ wert, anzahl }) => {
      const [pfad, meldung] = trenne(wert);
      return { pfad, meldung, anzahl };
    }),
    zeiten: { je_stunde: jeStunde, je_wochentag: Object.fromEntries(jeWochentag) },
    personen: [...jePerson.entries()]
      .map(([person, p]) => ({
        person,
        rolle: p.rolle,
        sitzungen: p.sitzungen.size,
        aufrufe: p.aufrufe,
        aktive_tage: p.tage.size,
        aktionen: p.aktionen,
        bereiche: [...p.bereiche].sort(),
      }))
      .sort((a, b) => b.aufrufe - a.aufrufe || a.person.localeCompare(b.person)),
  };
}
