/**
 * Auswertung der App-Nutzung für die Datei aus Einstellungen → App-Nutzung. Ohne Datenbank (getestet): Sie bekommt
 * die Zeilen eines Zeitraums und fasst sie so zusammen, dass man daraus ablesen kann, wo die App bremst, wo
 * Leute suchen, abbrechen oder ins Leere tippen.
 */
import { LADEN_HOECHSTENS_MS, NUTZUNG_BEREICHE, type NutzungBereich, type NutzungZeile } from "./regeln";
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

/** Parameter, die zeigen, dass gesucht wurde: Sie bleiben im Seitennamen, auch mit verdecktem Wert. */
const SUCHE = new Set(["q", "suche", "such"]);

/**
 * Seitenname im Bericht: Parameter, die nur einen Wert tragen (`woche=…`, `datum=…`, `kal=…`, `seite=[n]`), fallen weg,
 * damit `/admin/kalender` und `/admin/kalender?woche=…` eine Seite sind und das vorbefüllte Formular
 * (`/admin/termine/neu?datum=…&uhrzeit=…`) dasselbe wie das leere. Steuerwerte (`ansicht=urlaub`) und Suchen bleiben.
 * Die Rohdaten behalten die volle Adresse.
 */
export function seitenName(pfad: string): string {
  const [vorne, suche] = pfad.split("?");
  if (!suche) return pfad;
  const bleibt = suche.split("&").filter((teil) => {
    const [k, v = ""] = teil.split("=");
    return SUCHE.has(k.toLowerCase()) || !(v === "…" || /^\[(id|n|datum|schluessel)\]$/.test(v));
  });
  return bleibt.length ? `${vorne}?${bleibt.join("&")}` : vorne;
}

/** Klickziel mit Seitennamen statt voller Adresse („link (menü): Kalender → /admin/kalender“). */
function zielName(ziel: string | null): string | null {
  if (!ziel) return ziel;
  const i = ziel.lastIndexOf(" → /");
  return i < 0 ? ziel : `${ziel.slice(0, i)} → ${seitenName(ziel.slice(i + 3))}`;
}

export type SeitenZeile = {
  pfad: string;
  bereich: NutzungBereich;
  aufrufe: number;
  personen: number;
  verweil_median_s: number | null;
  /** Ladezeit nach Link, Knopf oder Zurück bis die Seite bedienbar war (ohne App-Start und ohne Formulare) */
  laden_median_ms: number | null;
  laden_p90_ms: number | null;
  langsam_ueber_2s: number;
  /** Weitergetippt oder App verlassen, bevor die Seite fertig geladen war */
  vor_fertig_verlassen: number;
  /** Ladezeit, wenn die App mit dieser Seite startet (Adresse aufgerufen, Web-App geöffnet) */
  start_median_ms: number | null;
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
  /** Vom Absenden bis die nächste Seite bedienbar war (bei Weiterleitung), also die Wartezeit für den Benutzer */
  bis_seite_median_ms: number | null;
  bis_seite_p90_ms: number | null;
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
    app_start: { anzahl: number; median_ms: number | null; p90_ms: number | null };
  };
  seiten: SeitenZeile[];
  langsame_seiten: SeitenZeile[];
  wege: { von: string; nach: string; anzahl: number }[];
  einstiege: { wert: string; anzahl: number }[];
  klicks: { pfad: string; ziel: string; anzahl: number; personen: number }[];
  tote_klicks: { pfad: string; ziel: string; anzahl: number }[];
  aktionen: AktionsZeile[];
  begonnen_nicht_abgeschickt: { pfad: string; begonnen: number; ohne_absenden: number; anteil: number; erste_felder: { wert: string; anzahl: number }[] }[];
  formularseiten: { pfad: string; aufrufe: number; abgeschickt: number; begonnen_nicht_abgeschickt: number; nur_angesehen: number }[];
  fehler_im_browser: { pfad: string; meldung: string; anzahl: number }[];
  zeiten: { je_stunde: number[]; je_wochentag: Record<string, number> };
  personen: { person: string; rolle: string | null; sitzungen: number; aufrufe: number; aktive_tage: number; aktionen: number; bereiche: string[] }[];
};

const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Fasst die Zeilen zusammen. Reihenfolge der Eingabe ist egal, sortiert wird hier nach Zeit. */
export function nutzungsBericht(eingabe: NutzungZeile[]): NutzungsBericht {
  const zeilen = eingabe
    .map((z) => ({
      ...z,
      pfad: seitenName(z.pfad),
      ziel: z.art === "klick" ? zielName(z.ziel) : z.ziel,
      daten: typeof z.daten.von === "string" ? { ...z.daten, von: seitenName(z.daten.von) } : z.daten,
    }))
    .sort((a, b) => a.am.localeCompare(b.am));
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

  type Seite = {
    bereich: NutzungBereich;
    aufrufe: number;
    personen: Set<string>;
    verweil: number[];
    laden: number[];
    start: number[];
    nichtFertig: number;
    klicks: number;
    tot: number;
  };
  const seiten = new Map<string, Seite>();
  const seite = (pfad: string, bereich: NutzungBereich) => {
    let s = seiten.get(pfad);
    if (!s) seiten.set(pfad, (s = { bereich, aufrufe: 0, personen: new Set(), verweil: [], laden: [], start: [], nichtFertig: 0, klicks: 0, tot: 0 }));
    return s;
  };
  const appStart: number[] = [];
  const wege: Zaehler = new Map();
  const einstiege: Zaehler = new Map();
  const klicks = new Map<string, { pfad: string; ziel: string; anzahl: number; personen: Set<string> }>();
  const tote: Zaehler = new Map();
  type Aktion = { pfad: string; formular: string; anzahl: number; ok: number; fehler: number; weiter: number; system: number; dauer: number[]; bisSeite: number[]; meldungen: Zaehler };
  const aktionen = new Map<string, Aktion>();
  const browserFehler: Zaehler = new Map();
  const jeStunde = Array.from({ length: 24 }, () => 0);
  const jeWochentag: Zaehler = new Map(WOCHENTAGE.map((w) => [w, 0]));
  type Person = { rolle: string | null; sitzungen: Set<string>; aufrufe: number; tage: Set<string>; aktionen: number; bereiche: Set<string> };
  const jePerson = new Map<string, Person>();

  // Je Seitenaufruf: Pfad, ob begonnen (Feld angetippt, Schalter im Formular), welches Feld zuerst, ob abgeschickt
  // und welche Aktion zuletzt lief. Angelegt beim ersten Ereignis, das ihn nennt: Die Uhren von Gerät und Server
  // gehen nicht genau gleich, eine Aktion kann vor ihrer Seite stehen.
  type Aufruf = { pfad: string; seite: boolean; begonnen: boolean; eingabe: string | null; abgeschickt: boolean; aktion: string | null };
  const aufrufe = new Map<string, Aufruf>();
  const aufruf = (z: NutzungZeile): Aufruf | undefined => {
    if (!z.aufruf) return undefined;
    let a = aufrufe.get(z.aufruf);
    if (!a) aufrufe.set(z.aufruf, (a = { pfad: z.pfad, seite: false, begonnen: false, eingabe: null, abgeschickt: false, aktion: null }));
    return a;
  };
  // Seiten nach dem Absenden eines Formulars: Ihre Ladezeit ist die Wartezeit der Aktion auf der Seite davor.
  const letzterAufruf = new Map<string, string>();
  const nachFormular: { vorher: string; ms: number }[] = [];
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
      // Länger als die Erfassung wartet, kann nur eine im Hintergrund angehaltene App sein (ältere Daten).
      const laden = typeof z.daten.laden_ms === "number" && z.daten.laden_ms <= LADEN_HOECHSTENS_MS ? z.daten.laden_ms : null;
      const vorher = letzterAufruf.get(z.sitzung);
      if (z.daten.nicht_fertig === true) s.nichtFertig++;
      if (laden !== null) {
        // Ältere Daten ohne `durch`: erste Seite ist der Start, alles andere ein Seitenwechsel
        if (z.daten.durch === "start" || z.daten.erste === true) {
          s.start.push(laden);
          appStart.push(laden);
        } else if (z.daten.durch === "formular" && vorher) nachFormular.push({ vorher, ms: laden });
        else s.laden.push(laden);
      }
      if (z.aufruf) letzterAufruf.set(z.sitzung, z.aufruf);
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
      const a = aufruf(z);
      if (a) {
        a.seite = true;
        a.pfad = z.pfad;
      }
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
      const a = z.daten.formular === true ? aufruf(z) : undefined;
      if (a) a.begonnen = true;
      const k = `${z.pfad}\u0000${z.ziel ?? ""}`;
      let x = klicks.get(k);
      if (!x) klicks.set(k, (x = { pfad: z.pfad, ziel: z.ziel ?? "", anzahl: 0, personen: new Set() }));
      x.anzahl++;
      if (z.person) x.personen.add(z.person);
    } else if (z.art === "tot") {
      // Ältere Daten: doppelt in ein Textfeld getippt (Wort markieren) galt als toter Klick.
      if (/^(input|textarea)\b/.test(z.ziel ?? "")) continue;
      seite(z.pfad, z.bereich).tot++;
      zaehle(tote, `${z.pfad}\u0000${z.ziel ?? ""}`);
    } else if (z.art === "eingabe") {
      // Nur Felder in einem Formular: Eine Suche (Kunde suchen) ist kein angefangenes Formular, das man abschickt.
      const a = z.daten.formular === true ? aufruf(z) : undefined;
      if (a) {
        a.begonnen = true;
        a.eingabe ??= z.ziel ?? "?";
      }
    } else if (z.art === "aktion") {
      if (p) p.aktionen++;
      const formular = z.ziel ?? "";
      const k = `${z.pfad}\u0000${formular}`;
      let x = aktionen.get(k);
      if (!x) aktionen.set(k, (x = { pfad: z.pfad, formular, anzahl: 0, ok: 0, fehler: 0, weiter: 0, system: 0, dauer: [], bisSeite: [], meldungen: new Map() }));
      x.anzahl++;
      const ergebnis = z.daten.ergebnis;
      if (ergebnis === "ok") x.ok++;
      else if (ergebnis === "fehler") x.fehler++;
      else x.weiter++;
      if (z.daten.system === true) x.system++;
      if (typeof z.daten.meldung === "string" && z.daten.meldung) zaehle(x.meldungen, z.daten.meldung);
      if (z.dauer_ms !== null) x.dauer.push(z.dauer_ms);
      const a = aufruf(z);
      if (a) {
        a.abgeschickt = true;
        a.aktion = k;
      }
    } else if (z.art === "fehler") {
      zaehle(browserFehler, `${z.pfad}\u0000${z.ziel ?? ""}`);
    }
  }

  for (const { vorher, ms } of nachFormular) {
    const k = aufrufe.get(vorher)?.aktion;
    const x = k ? aktionen.get(k) : undefined;
    if (x) x.bisSeite.push(ms);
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
      vor_fertig_verlassen: s.nichtFertig,
      start_median_ms: quantil(s.start, 0.5),
      klicks: s.klicks,
      tote_klicks: s.tot,
    }))
    .sort((a, b) => b.aufrufe - a.aufrufe || a.pfad.localeCompare(b.pfad));

  // Formulare: je Seite, wie oft begonnen (Feld angetippt, Schalter gesetzt) und dann nicht abgeschickt
  const formulare = new Map<string, { begonnen: number; ohne: number; felder: Zaehler }>();
  for (const a of aufrufe.values()) {
    if (!a.begonnen) continue;
    let f = formulare.get(a.pfad);
    if (!f) formulare.set(a.pfad, (f = { begonnen: 0, ohne: 0, felder: new Map() }));
    f.begonnen++;
    if (!a.abgeschickt) f.ohne++;
    if (a.eingabe) zaehle(f.felder, a.eingabe);
  }
  // Seiten, auf denen etwas abgeschickt wird: Wie oft geöffnet und ohne Absenden verlassen, auch ganz ohne Tippen
  // (geöffnet, angesehen, woanders hin: etwa weil kein passender Termin frei war).
  const formularPfade = new Set([...aufrufe.values()].filter((a) => a.abgeschickt).map((a) => a.pfad));
  const formularseiten = new Map<string, { aufrufe: number; abgeschickt: number; begonnen: number; angesehen: number }>();
  for (const a of aufrufe.values()) {
    if (!a.seite || !formularPfade.has(a.pfad)) continue;
    let f = formularseiten.get(a.pfad);
    if (!f) formularseiten.set(a.pfad, (f = { aufrufe: 0, abgeschickt: 0, begonnen: 0, angesehen: 0 }));
    f.aufrufe++;
    if (a.abgeschickt) f.abgeschickt++;
    else if (a.begonnen) f.begonnen++;
    else f.angesehen++;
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
      app_start: { anzahl: appStart.length, median_ms: quantil(appStart, 0.5), p90_ms: quantil(appStart, 0.9) },
    },
    seiten: seitenListe,
    langsame_seiten: seitenListe
      .filter((s) => (s.aufrufe >= 3 && (s.laden_p90_ms ?? 0) > 1000) || s.vor_fertig_verlassen > 0)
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
        bis_seite_median_ms: quantil(a.bisSeite, 0.5),
        bis_seite_p90_ms: quantil(a.bisSeite, 0.9),
        meldungen: oben(a.meldungen, 8),
      })),
    begonnen_nicht_abgeschickt: [...formulare.entries()]
      .filter(([, f]) => f.ohne > 0)
      .map(([pfad, f]) => ({ pfad, begonnen: f.begonnen, ohne_absenden: f.ohne, anteil: Math.round((f.ohne / f.begonnen) * 100) / 100, erste_felder: oben(f.felder, 5) }))
      .sort((a, b) => b.ohne_absenden - a.ohne_absenden || a.pfad.localeCompare(b.pfad))
      .slice(0, 50),
    formularseiten: [...formularseiten.entries()]
      .map(([pfad, f]) => ({ pfad, aufrufe: f.aufrufe, abgeschickt: f.abgeschickt, begonnen_nicht_abgeschickt: f.begonnen, nur_angesehen: f.angesehen }))
      .sort((a, b) => b.aufrufe - b.abgeschickt - (a.aufrufe - a.abgeschickt) || a.pfad.localeCompare(b.pfad))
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
