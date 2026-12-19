import { type NextRequest, NextResponse } from "next/server";
import { benutzerMitRecht } from "@/lib/auth";
import { nutzungsBericht } from "@/lib/nutzung/auswertung";
import { nutzungLaden } from "@/lib/nutzung/daten";
import { AUFBEWAHRUNG_TAGE, EXPORT_TAGE, type NutzungZeile } from "@/lib/nutzung/regeln";
import { berlinDatum } from "@/lib/zeit";

export const maxDuration = 60;

const SPALTEN = ["am", "sitzung", "aufruf", "person", "rolle", "bereich", "art", "pfad", "ziel", "dauer_ms", "daten"] as const satisfies readonly (keyof NutzungZeile)[];

/**
 * Erklärt die Datei dem, der sie auswertet (gedacht für Claude beim Optimieren der App): was erfasst ist, wie die
 * Felder zu lesen sind und was bewusst fehlt.
 */
const HINWEIS = {
  zweck:
    "Nutzungsdaten der Verwaltung (/admin), der Werkstatt-App (/app) und der Team-App (/team) von FLC Automotive, um die App gezielt zu verbessern: Was wird oft gebraucht, wo dauert es, wo wird gesucht, abgebrochen oder ins Leere getippt.",
  datenschutz:
    "Keine Eingaben, keine Kundendaten: Kennungen in Pfaden sind Platzhalter ([id], [n], [datum], [schluessel]), Suchtexte erscheinen als „…“, Zahlen in Texten als „#“, Texte in Listen und Tabellen fehlen. Personen nur als Pseudonym (P-xxxxxx) mit Rolle.",
  arten: {
    seite:
      "Seite geöffnet. daten.von = vorige Seite; daten.durch = start|link|knopf|formular|zurueck (was den Wechsel ausgelöst hat, null = unbekannt); daten.laden_ms = bis die Seite bedienbar war, also das Ladegerüst (loading.tsx) dem Inhalt gewichen ist, gemessen ab Aufruf der Adresse (start), ab dem Klick, ab dem Absenden des Formulars oder ab der Antwort auf eine Rückfrage (Bedenkzeit zählt nicht); daten.geruest_ms = bis das Gerüst stand; daten.nicht_fertig = weitergetippt oder App verlassen, bevor die Seite fertig war (daten.gewartet_ms = so lange gewartet); daten.breite = handy|tablet|rechner, daten.installiert = als Web-App vom Home-Bildschirm. Ältere Zeilen (Format 1) haben kein durch und messen nur bis zum Gerüst.",
    verlassen:
      "Sichtbare Zeit auf einer Seite (dauer_ms), je sichtbarem Stück; daten.scroll = wie weit gescrollt (0–1). Nach 3 Minuten ohne Tippen, Tasten oder Scrollen zählt nur noch 1 Minute Lesezeit, der Rest steht in daten.leerlauf_ms (offen gelassener Tab).",
    klick:
      "Klick auf Knopf, Link, Reiter, Schalter, Auswahl; „aufklappen“ = Knopf, der etwas auf- oder zuklappt (Menügruppe, Suche). ziel = Art (Ort): Text → Zieladresse; daten.abschnitt = nächste Überschrift davor im selben Block; daten.formular = Klick in einem Formular (zählt als begonnen). „rückfrage: ja|abgebrochen“ = Antwort auf eine Bestätigungsfrage des Browsers.",
    tot: "Mindestens zweimal kurz hintereinander auf dieselbe Stelle getippt, die nicht reagiert (erwarteter Knopf; Textfelder ausgenommen). ziel = Element, Spalte, Abschnitt.",
    eingabe: "Erstes angetipptes Feld eines Formulars je Seitenaufruf (ziel = Feldname). Zusammen mit „aktion“ zeigt das begonnene, aber nicht abgeschickte Formulare.",
    aktion:
      "Server Action (Formular abgeschickt). am = Beginn auf dem Server, ziel = Feldnamen des Formulars, dauer_ms = Laufzeit auf dem Server, daten.ergebnis = ok|fehler|weiter (weiter = Weiterleitung), daten.meldung = Meldung an den Benutzer.",
    fehler: "Programmfehler im Browser (ziel = Meldung).",
  },
  verknuepfung:
    "sitzung = ein Tab bzw. ein Start der Web-App; aufruf = ein Seitenaufruf, verbindet seite, klick, eingabe, aktion und verlassen. Zeiten des Geräts sind auf Serverzeit abgeglichen.",
  bericht:
    "Seiten im Bericht ohne Parameter, die nur einen Wert tragen (woche, datum, kal, Seitenzahl): /admin/kalender?woche=… zählt als /admin/kalender, Steuerwerte (ansicht=urlaub) und Suchen (q=…) bleiben; die Rohdaten haben die volle Adresse. seiten.laden_* = Seitenwechsel, start_median_ms und ueberblick.app_start = App-Start, aktionen.bis_seite_* = Wartezeit vom Absenden bis die nächste Seite bedienbar war. formularseiten = Seiten mit abgeschickten Formularen: wie oft abgeschickt, begonnen und liegen gelassen oder nur angesehen.",
  code: "Erfassung: src/components/nutzung-erfassen.tsx, Regeln: src/lib/nutzung/regeln.ts, Bericht: src/lib/nutzung/auswertung.ts.",
};

/** GET /admin/einstellungen/nutzung?tage=7|30|90: Bericht und Rohdaten als JSON-Datei. */
export async function GET(request: NextRequest) {
  await benutzerMitRecht("einstellungen");
  const tage = Number(request.nextUrl.searchParams.get("tage") ?? 30);
  if (!(EXPORT_TAGE as readonly number[]).includes(tage)) return new NextResponse(`Zeitraum: ${EXPORT_TAGE.join(", ")} Tage`, { status: 400 });
  const zeilen = await nutzungLaden(tage);
  const heute = berlinDatum();
  const datei = {
    format: "flc-app-nutzung/2",
    erstellt_am: new Date().toISOString(),
    zeitraum: { tage, von: zeilen[0]?.am ?? null, bis: zeilen.at(-1)?.am ?? null, aufbewahrung_tage: AUFBEWAHRUNG_TAGE },
    hinweis: HINWEIS,
    bericht: nutzungsBericht(zeilen),
    // Rohdaten als Zeilen ohne wiederholte Feldnamen: ein Drittel der Größe
    rohdaten: { spalten: SPALTEN, zeilen: zeilen.map((z) => SPALTEN.map((s) => z[s])) },
  };
  return new NextResponse(JSON.stringify(datei), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="FLC-App-Nutzung-${heute}-${tage}-Tage.json"`,
      "cache-control": "no-store",
    },
  });
}
