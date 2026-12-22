import { after } from "next/server";
import { Auffrischen } from "@/components/auffrischen";
import { NutzungErfassen } from "@/components/nutzung-erfassen";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { abmelden } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import { KopfSuche } from "@/components/admin/kopf-suche";
import { AdminNav, EinstellungenSymbol, KontoMenue, type NavEintrag } from "@/components/admin/nav";
import { benutzerMitRecht } from "@/lib/auth";
import { erinnerungenNachholen } from "@/lib/automatik";
import { einstellungen } from "@/lib/einstellungen";
import { ohneMitarbeiterAnzahl } from "@/lib/mitarbeiter";
import { faelligeAnzahl } from "@/lib/notizen";
import { darf, rollenName } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";
import { weich } from "@/lib/fehler";
import { offeneFehlerAnzahl } from "@/lib/fehlerprotokoll";
import { ungelesen, zugang } from "@/lib/mail/postfach";
import { eingangUeberfaellig, geraeteZaehler } from "@/lib/geraete/daten";

export const metadata: Metadata = { title: { default: "Verwaltung", template: "%s | Verwaltung FLC" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const b = await benutzerMitRecht();
  if (b.rolle === "mitarbeiter") redirect("/team");
  // Fällige Erinnerungen nachholen, falls die Zeitsteuerung nicht anruft (nach der Antwort, bremst nichts)
  after(() => weich(erinnerungenNachholen(), undefined, "Erinnerungen nachholen"));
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
  type Punkt = { href: string; text: string; anzahl?: number; recht?: Recht; modul?: Modul };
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
        { href: "/admin/kunden", text: "Kartei", recht: "kunden" },
        { href: "/admin/fahrzeugdaten", text: "Fahrzeugdaten fehlen", recht: "kunden" },
        { href: "/admin/praemien", text: "Prämien", recht: "kunden" },
      ],
    },
    { href: "/admin/einlagerung", text: "Einlagerung", recht: "einlagerung", modul: "einlagerung", gruppe: "Werkstatt" },
    {
      text: "Rechnungen",
      gruppe: "Geld",
      kinder: [
        { href: "/admin/rechnungen", text: "Ausgang", recht: "rechnungen" },
        { href: "/admin/eingangsrechnungen", text: "Eingang", recht: "rechnungen", anzahl: eingang },
        { href: "/admin/kennzahlen", text: "Kennzahlen", recht: "rechnungen" },
      ],
    },
    {
      text: "Angebote",
      gruppe: "Geld",
      kinder: [
        { href: "/admin/kostenvoranschlaege", text: "Kostenvoranschläge", recht: "rechnungen" },
        { href: "/admin/angebote", text: "Aktionen", recht: "angebote" },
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
  const eintraege: NavEintrag[] = roh.flatMap((x): NavEintrag[] => {
    if (!x.kinder) return sichtbar(x) ? [{ href: x.href!, text: x.text, anzahl: x.anzahl, gruppe: x.gruppe, nurMobil: x.nurMobil }] : [];
    const kinder = x.kinder.filter(sichtbar).map(({ href, text, anzahl }) => ({ href, text, anzahl }));
    return kinder.length ? [{ href: kinder[0].href, text: x.text, gruppe: x.gruppe, kinder }] : [];
  });
  // Menüpunkte für die Suche im Kopf; ein Unterpunkt heißt dort mit seinem Bereich („Eingang · Rechnungen“)
  const seiten = eintraege.flatMap((x) => (x.kinder ? x.kinder.map((k) => ({ href: k.href, text: k.text, gruppe: x.text === k.text ? x.gruppe : x.text })) : [{ href: x.href, text: x.text, gruppe: x.gruppe }]));
  const einstellungenEintrag = eintraege.find((n) => n.href === "/admin/einstellungen");

  return (
    <div className="mit-kopf min-h-dvh bg-boden lg:pl-60">
      {/* Reicht die Seite einmal unter die Statusleiste (Web-App mit viewport-fit=cover), hält der Kopf so viel
          Abstand, wie die Statusleiste hoch ist; im Browser bleibt es beim normalen Abstand.
          Am großen Bildschirm ist die Leiste fest (fixed, oben bis unten) statt sticky mit h-dvh: Sticky federte beim
          Überscrollen mit und änderte mit der ein- und ausfahrenden Adressleiste (dvh) seine Höhe, dann stand der
          dunkle Balken versetzt. Passt das Menü nicht in die Höhe, scrollt es in sich. */}
      <aside className="sticky top-0 z-30 flex flex-col gap-3 bg-graphit pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-boden lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 lg:overflow-y-auto lg:overscroll-contain lg:pb-5 lg:pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3 px-6 lg:flex-col lg:items-start lg:px-5">
          <Link href="/admin" aria-label="Übersicht" className="lg:px-1">
            <Logo className="h-10 w-auto lg:h-14" />
          </Link>
          <Link href="/app" className="text-xs text-grau-hell underline lg:hidden">
            Handy-Ansicht
          </Link>
        </div>
        <AdminNav eintraege={eintraege} />
        <div className="mx-3 mt-auto hidden border-t border-white/10 px-3 pt-4 text-sm lg:block">
          <div className="flex items-start justify-between gap-2">
            <KontoMenue name={b.name || b.email} rolle={rollenName(b.rolle)} abmelden={abmelden} />
            {einstellungenEintrag ? <EinstellungenSymbol href={einstellungenEintrag.href} anzahl={einstellungenEintrag.anzahl} /> : null}
          </div>
        </div>
      </aside>
      {/* Flacher Kopf mit der Suche, nur am Rechner (Wunsch des Betreibers). Seine Höhe steht als --kopf in globals.css,
          damit Klebendes und bildschirmhohe Ansichten (Mail) darunter Platz lassen. */}
      <header className="sticky top-0 z-20 hidden h-(--kopf) items-center border-b border-linie bg-weiss px-10 lg:flex">
        <KopfSuche seiten={seiten} />
      </header>
      <main className="min-w-0 px-4 py-6 md:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-[1200px] has-[.vollbreite]:max-w-none">{children}</div>
        <Auffrischen />
        {e.nutzung.aktiv ? <NutzungErfassen /> : null}
      </main>
    </div>
  );
}
