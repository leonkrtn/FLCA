import "server-only";
import type { NavEintrag } from "@/components/admin/nav";
import type { Benutzer } from "./auth";
import { einstellungen } from "./einstellungen";
import { weich } from "./fehler";
import { offeneFehlerAnzahl } from "./fehlerprotokoll";
import { eingangUeberfaellig, geraeteZaehler } from "./geraete/daten";
import { ungelesen, zugang } from "./mail/postfach";
import { ohneMitarbeiterAnzahl } from "./mitarbeiter";
import { faelligeAnzahl } from "./notizen";
import { darf } from "./rollen";
import { db } from "./supabase/admin";

/**
 * Menü der Verwaltung mit Zählern, gefiltert nach Rechten und eingeschalteten Modulen. Daraus entstehen die
 * Seitenleiste am Rechner und „Mehr“ in der Werkstatt-App: Ein neuer Bereich steht damit an beiden Stellen.
 */
export async function menueLaden(b: Benutzer): Promise<NavEintrag[]> {
  const e = await einstellungen();
  // Ein kaputter Zähler darf nicht jede Seite der Verwaltung umwerfen: dann 0, aber im Fehlerprotokoll.
  const zaehlen = (tabelle: string, spalte: string, wert: string) =>
    weich(db().from(tabelle).select("id", { count: "exact", head: true }).eq(spalte, wert).then((r) => r.count ?? 0), 0, `Menü-Zähler ${tabelle}`);
  const [anfragen, abwesenheiten, bewerbungen, erinnerungen, ohnePerson, fehler, meldungen, kundenEingaben, post, geraete, eingang] = await Promise.all([
    zaehlen("termine", "status", "angefragt"),
    darf(b.rolle, "team") ? zaehlen("abwesenheiten", "status", "beantragt") : 0,
    darf(b.rolle, "karriere") ? zaehlen("bewerbungen", "status", "neu") : 0,
    darf(b.rolle, "notizen") ? weich(faelligeAnzahl(b), 0, "Menü-Zähler Erinnerungen") : 0,
    ohneMitarbeiterAnzahl(),
    darf(b.rolle, "einstellungen") ? offeneFehlerAnzahl() : 0,
    // Befunde und angeforderte Teile aus der Team-App
    darf(b.rolle, "termine") ? zaehlen("auftrag_meldungen", "status", "offen") : 0,
    // Was Kunden am Kundenbildschirm eingetragen haben und noch niemand angesehen hat
    darf(b.rolle, "kunden")
      ? weich(
          db().from("kundenbildschirm_eingaben").select("id", { count: "exact", head: true }).is("gesehen_am", null).then((r) => r.count ?? 0),
          0,
          "Menü-Zähler kundenbildschirm_eingaben",
        )
      : 0,
    // Ungelesen im eigenen und (mit Recht) im Firmenpostfach
    weich(zugang(b).then(ungelesen), { eigene: 0, firma: 0, zugewiesen: 0, gesamt: 0 }, "Menü-Zähler Mail"),
    // Geräte: Überfälliges (Prüfung, Frist) und Defekte
    darf(b.rolle, "geraete") && e.module.geraete ? weich(geraeteZaehler(), 0, "Menü-Zähler Geräte") : 0,
    // Eingangsrechnungen, deren Zahlungsziel überschritten ist
    darf(b.rolle, "rechnungen") ? weich(eingangUeberfaellig(), 0, "Menü-Zähler Eingangsrechnungen") : 0,
  ]);

  type Recht = Parameters<typeof darf>[1];
  type Modul = keyof typeof e.module;
  // Ohne Recht sieht jeder in der Verwaltung den Punkt (Mail: jeder hat sein eigenes Postfach)
  // `lang`: Name, wenn der Punkt ohne seinen Bereich steht (Mehr in der Werkstatt-App): „Eingang“ allein sagt dort nichts
  type Punkt = { href: string; text: string; lang?: string; anzahl?: number; recht?: Recht; modul?: Modul };
  type Roh = Partial<Punkt> & { text: string; gruppe?: string; nurMobil?: boolean; kinder?: Punkt[] };
  // Vier Gruppen, alle immer offen. Was zusammengehört (Kalender und Terminliste, Ausgangs- und
  // Eingangsrechnungen …), steht als Unterpunkte unter einem Eintrag, der sich per Klick aufklappt.
  // Die Posteingänge (Mail, Notizen, Kundenbildschirm) stehen als eigene Gruppe oben, ohne Symbole.
  const roh: Roh[] = [
    { href: "/admin", text: "Übersicht", recht: "termine" },
    { href: "/admin/mail", text: "Mail", anzahl: post.gesamt, gruppe: "Kommunikation" },
    { href: "/admin/notizen", text: "Notizen", recht: "notizen", anzahl: erinnerungen, gruppe: "Kommunikation" },
    { href: "/admin/kundenbildschirm", text: "Kundenbildschirm", recht: "kunden", anzahl: kundenEingaben, gruppe: "Kommunikation" },
    {
      text: "Kalender",
      gruppe: "Werkstatt",
      kinder: [
        { href: "/admin/kalender", text: "Kalender", recht: "termine", anzahl: ohnePerson },
        { href: "/admin/termine", text: "Terminliste", recht: "termine", anzahl: anfragen },
      ],
    },
    {
      text: "Aufträge",
      gruppe: "Werkstatt",
      kinder: [
        { href: "/admin/auftraege", text: "Werkstattaufträge", recht: "termine", anzahl: meldungen },
        { href: "/admin/ablaufplaene", text: "Ablaufpläne", recht: "termine" },
      ],
    },
    {
      text: "Kunden",
      gruppe: "Werkstatt",
      kinder: [
        { href: "/admin/kunden", text: "Kartei", lang: "Kunden", recht: "kunden" },
        { href: "/admin/fahrzeugdaten", text: "Fahrzeugdaten fehlen", recht: "kunden" },
        { href: "/admin/praemien", text: "Prämien", recht: "kunden" },
      ],
    },
    { href: "/admin/einlagerung", text: "Einlagerung", recht: "einlagerung", modul: "einlagerung", gruppe: "Werkstatt" },
    {
      text: "Rechnungen",
      gruppe: "Geld",
      kinder: [
        { href: "/admin/rechnungen", text: "Ausgang", lang: "Rechnungen", recht: "rechnungen" },
        { href: "/admin/eingangsrechnungen", text: "Eingang", lang: "Eingangsrechnungen", recht: "rechnungen", anzahl: eingang },
        { href: "/admin/kennzahlen", text: "Kennzahlen", recht: "rechnungen" },
      ],
    },
    {
      text: "Angebote",
      gruppe: "Geld",
      kinder: [
        { href: "/admin/kostenvoranschlaege", text: "Kostenvoranschläge", recht: "rechnungen" },
        { href: "/admin/angebote", text: "Aktionen", lang: "Angebote auf der Website", recht: "angebote" },
      ],
    },
    { href: "/admin/preisliste", text: "Preisliste", recht: "rechnungen", gruppe: "Geld" },
    {
      text: "Team",
      gruppe: "Betrieb",
      kinder: [
        { href: "/admin/mitarbeiter", text: "Mitarbeiter", recht: "team", anzahl: abwesenheiten },
        { href: "/admin/schulung", text: "Schulungen", recht: "schulung" },
      ],
    },
    { href: "/admin/geraete", text: "Geräte", recht: "geraete", anzahl: geraete, modul: "geraete", gruppe: "Betrieb" },
    { href: "/admin/partner", text: "Partner", recht: "geraete", gruppe: "Betrieb" },
    {
      text: "Website",
      gruppe: "Betrieb",
      kinder: [
        { href: "/admin/website", text: "Website", recht: "website" },
        { href: "/admin/karriere", text: "Karriere", recht: "karriere", anzahl: bewerbungen, modul: "karriere" },
      ],
    },
    // Das Büro sieht dort nur den Reiter „Gemerkte Preise“ (Recht „rechnungen“). Am großen Bildschirm steht
    // Einstellungen als Zahnrad im Benutzerblock unten (einziges Symbol der Leiste, Wunsch des Betreibers), in der
    // waagerechten Leiste am Handy als Text.
    { href: "/admin/einstellungen", text: "Einstellungen", recht: darf(b.rolle, "einstellungen") ? "einstellungen" : "rechnungen", anzahl: fehler, nurMobil: true },
  ];
  const sichtbar = (x: { recht?: Recht; modul?: Modul }) => (!x.recht || darf(b.rolle, x.recht)) && (!x.modul || e.module[x.modul]);
  // Ein Eintrag mit Unterpunkten führt zum ersten, den die Person sehen darf; bleibt keiner, fällt er weg.
  return roh.flatMap((x): NavEintrag[] => {
    if (!x.kinder) return sichtbar(x) ? [{ href: x.href!, text: x.text, anzahl: x.anzahl, gruppe: x.gruppe, nurMobil: x.nurMobil }] : [];
    const kinder = x.kinder.filter(sichtbar).map(({ href, text, lang, anzahl }) => ({ href, text, lang, anzahl }));
    return kinder.length ? [{ href: kinder[0].href, text: x.text, gruppe: x.gruppe, kinder }] : [];
  });
}
