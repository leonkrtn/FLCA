import { NachTastatur } from "@/components/nach-tastatur";
import { after } from "next/server";
import { Auffrischen } from "@/components/auffrischen";
import { NutzungErfassen } from "@/components/nutzung-erfassen";
import type { Metadata, Viewport } from "next";
import { Kalender, Leute, Liste, Mehr, Plus, Dokument } from "@/components/icons";
import { TabLeiste } from "@/components/mobil/leiste";
import { PushAbgleich } from "@/components/mobil/push-abgleich";
import { Vorladen } from "@/components/mobil/vorladen";
import { VerlaufMerken } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { erinnerungenNachholen } from "@/lib/automatik";
import { einstellungen } from "@/lib/einstellungen";
import { db } from "@/lib/supabase/admin";
import { weich } from "@/lib/fehler";
import { teamOffen } from "@/lib/mitarbeiter";
import { darf } from "@/lib/rollen";
import { ungelesen, zugang } from "@/lib/mail/postfach";

export const metadata: Metadata = {
  title: { default: "Werkstatt", template: "%s · Werkstatt" },
  manifest: "/app/manifest.webmanifest",
  // Statusleiste „default“ wie in der Team-App: Mit „black-translucent“ läuft die Seite unter die Uhr, iOS 26
  // legt dort eine Unschärfe über Titel und Knöpfe und meldet die Fensterhöhe um die Statusleiste zu klein,
  // sodass die Tab-Leiste unten abgeschnitten über einem hellen Streifen hing.
  appleWebApp: { capable: true, title: "Werkstatt", statusBarStyle: "default" },
  icons: { apple: "/icons/app-apple.png" },
  robots: { index: false },
};

// Schwarz wie der Kopf, damit die Statusleiste nahtlos anschließt
export const viewport: Viewport = { themeColor: "#191817", viewportFit: "cover" };

const AUS_MEHR = [
  "ablaufplaene", "angebote", "auftraege", "eingangsrechnungen", "einlagerung", "einstellungen", "fahrzeugdaten", "fahrzeuge", "geraete", "karriere", "kennzahlen",
  "kunden", "kundenbildschirm", "mail", "notizen", "partner", "praemien", "preisliste", "schulung", "website",
];

/**
 * Handy-App für Inhaber und Büro mit allem, was die Verwaltung kann, damit am Handy niemand dorthin wechseln muss. Unten
 * das Tägliche (heute, Anfragen, Team, Rechnungen, über das „+“ anlegen oder sprechen), alles andere unter „Mehr“ in
 * denselben Gruppen wie am Rechner. Lange Listen, Formulare und Einstellungen sind dieselben Seiten wie unter /admin
 * ((verwaltung), Adressen in src/lib/app-pfad.ts); was man unterwegs am häufigsten braucht, hat eigene Seiten.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const b = await benutzerMitRecht("termine");
  // Fällige Erinnerungen nachholen, falls die Zeitsteuerung nicht anruft (nach der Antwort, bremst nichts)
  after(() => weich(erinnerungenNachholen(), undefined, "Erinnerungen nachholen"));
  const [count, post, e, team] = await Promise.all([
    weich(db().from("termine").select("id", { count: "exact", head: true }).eq("status", "angefragt").then((r) => r.count), 0, "Zähler Anfragen (App)"),
    weich(zugang(b).then(ungelesen), { eigene: 0, firma: 0, zugewiesen: 0, gesamt: 0 }, "Zähler Mail (App)"),
    einstellungen(),
    darf(b.rolle, "team") ? teamOffen() : null,
  ]);
  return (
    <div className="handy-app min-h-dvh bg-grund pb-[calc(var(--leiste-h)+env(safe-area-inset-bottom))]" data-app="werkstatt">
      {/* Auf dem iPad haben alle Seiten dieselbe Breite, sonst springt der Titel beim Wechseln */}
      <div className="mx-auto max-w-240">{children}</div>
      <VerlaufMerken />
      <Vorladen />
      <PushAbgleich />
      <Auffrischen />
      {e.nutzung.aktiv ? <NutzungErfassen /> : null}
      <NachTastatur />
      <TabLeiste
        tabs={[
          // „Ohne Termin“, „Aus der Werkstatt“, Kalender und „Meine Arbeit“ öffnet man aus „Heute“, dort bleibt der Tab markiert
          { href: "/app", text: "Heute", icon: <Kalender />, auch: ["/app/ohne-termin", "/app/offen", "/app/kalender", "/app/termine", "/app/ich"] },
          { href: "/app/anfragen", text: "Anfragen", icon: <Liste />, anzahl: count ?? 0 },
          // Zähler: Anträge und Termine ohne Mitarbeiter, also was auf eine Entscheidung wartet
          ...(team ? [{ href: "/app/team", text: "Team", icon: <Leute />, auch: ["/app/mitarbeiter"], anzahl: team.antraege + team.ohneMitarbeiter }] : []),
          { href: "/app/rechnungen", text: "Rechnungen", icon: <Dokument />, auch: ["/app/kostenvoranschlaege"] },
          // Alle übrigen Bereiche öffnet man aus „Mehr“, dort bleibt der Tab markiert; der Zähler zeigt ungelesene Mails
          { href: "/app/mehr", text: "Mehr", icon: <Mehr />, auch: AUS_MEHR.map((x) => `/app/${x}`), anzahl: post.gesamt },
          // Ganz rechts, unter dem Daumen (Wunsch des Betreibers)
          {
            href: "/app/neu",
            text: "Neu",
            icon: <Plus className="size-6" />,
            menue: [
              { href: "/app/sprechen", text: "Sprechen" },
              { href: "/app/neu", text: "Termin" },
              { href: "/app/neu?auftrag=1", text: "Auftrag" },
              { href: "/app/kostenvoranschlaege/neu", text: "Kostenvoranschlag" },
              { href: "/app/rechnungen/neu", text: "Rechnung" },
              { href: "/app/kunden/neu", text: "Kunde" },
              { href: "/app/notizen/neu", text: "Notiz" },
            ],
          },
        ]}
      />
    </div>
  );
}
