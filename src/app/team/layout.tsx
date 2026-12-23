import { NachTastatur } from "@/components/nach-tastatur";
import { after } from "next/server";
import { Auffrischen } from "@/components/auffrischen";
import { NutzungErfassen } from "@/components/nutzung-erfassen";
import type { Metadata, Viewport } from "next";
import { Brief, Kalender, Liste, Mehr, Uhr, Person } from "@/components/icons";
import { TabLeiste } from "@/components/mobil/leiste";
import { PushAbgleich } from "@/components/mobil/push-abgleich";
import { Vorladen } from "@/components/mobil/vorladen";
import { VerlaufMerken } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { erinnerungenNachholen } from "@/lib/automatik";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { ungelesen, zugang } from "@/lib/mail/postfach";

export const metadata: Metadata = {
  title: { default: "Team", template: "%s · FLC Team" },
  manifest: "/team/manifest.webmanifest",
  appleWebApp: { capable: true, title: "FLC Team", statusBarStyle: "default" },
  icons: { apple: "/icons/team-apple.png" },
  robots: { index: false },
};

// Schwarz wie der Kopf, damit die Statusleiste nahtlos anschließt
export const viewport: Viewport = { themeColor: "#191817", viewportFit: "cover" };

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const b = await benutzerMitRecht("werkstatt");
  // Fällige Erinnerungen nachholen, falls die Zeitsteuerung nicht anruft (nach der Antwort, bremst nichts)
  after(() => weich(erinnerungenNachholen(), undefined, "Erinnerungen nachholen"));
  const [{ module, nutzung }, post] = await Promise.all([
    einstellungen(),
    // Eigenes Postfach, mir Zugewiesenes und (wenn in den Einstellungen freigegeben) das Firmenpostfach
    weich(zugang(b).then(ungelesen), { eigene: 0, firma: 0, zugewiesen: 0, gesamt: 0 }, "Zähler Mail (Team)"),
  ]);
  const zeiten = module.zeiterfassung && b.zeiterfassung;
  return (
    <div className="handy-app min-h-dvh bg-grund pb-[calc(var(--leiste-h)+env(safe-area-inset-bottom))]" data-app="team">
      <div className="mx-auto max-w-240">{children}</div>
      <Auffrischen />
      {nutzung.aktiv ? <NutzungErfassen /> : null}
      <NachTastatur />
      <VerlaufMerken />
      <Vorladen />
      <PushAbgleich />
      <TabLeiste
        tabs={[
          { href: "/team", text: "Heute", icon: <Liste /> },
          { href: "/team/woche", text: "Woche", icon: <Kalender /> },
          { href: "/team/abwesenheit", text: "Urlaub", icon: <Person /> },
          ...(zeiten ? [{ href: "/team/zeiten", text: "Zeiten", icon: <Uhr /> }] : []),
          { href: "/team/mail", text: "Mail", icon: <Brief />, anzahl: post.gesamt },
          // Schulung und Erinnerungen öffnet man aus „Mehr“, dort bleibt der Tab markiert
          { href: "/team/mehr", text: "Mehr", icon: <Mehr />, auch: ["/team/schulung", "/team/notizen", "/team/geraete"] },
        ]}
      />
    </div>
  );
}
