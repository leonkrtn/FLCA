import { after } from "next/server";
import { Auffrischen } from "@/components/auffrischen";
import { NutzungErfassen } from "@/components/nutzung-erfassen";
import type { Metadata } from "next";
import Link from "@/components/ort-link";
import { redirect } from "next/navigation";
import { abmelden } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import { KopfSuche } from "@/components/admin/kopf-suche";
import { AdminNav, EinstellungenSymbol, KontoMenue } from "@/components/admin/nav";
import { benutzerMitRecht } from "@/lib/auth";
import { erinnerungenNachholen } from "@/lib/automatik";
import { einstellungen } from "@/lib/einstellungen";
import { menueLaden } from "@/lib/menue";
import { rollenName } from "@/lib/rollen";
import { weich } from "@/lib/fehler";

export const metadata: Metadata = { title: { default: "Verwaltung", template: "%s | Verwaltung FLC" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const b = await benutzerMitRecht();
  if (b.rolle === "mitarbeiter") redirect("/team");
  // Fällige Erinnerungen nachholen, falls die Zeitsteuerung nicht anruft (nach der Antwort, bremst nichts)
  after(() => weich(erinnerungenNachholen(), undefined, "Erinnerungen nachholen"));
  const [e, eintraege] = await Promise.all([einstellungen(), menueLaden(b)]);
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
            Werkstatt-App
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
