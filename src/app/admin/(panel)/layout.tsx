import { after } from "next/server";
import { Auffrischen } from "@/components/auffrischen";
import { NutzungErfassen } from "@/components/nutzung-erfassen";
import type { Metadata } from "next";
import Link from "@/components/ort-link";
import { redirect } from "next/navigation";
import { abmelden } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import { KopfSuche } from "@/components/admin/kopf-suche";
import { AdminNav, EinstellungenSymbol, KontoMenue, MenueSchublade } from "@/components/admin/nav";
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

  const menue = (
    <>
      <Link href="/admin" aria-label="Übersicht" className="shrink-0 px-6 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Logo className="h-14 w-auto" />
      </Link>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        <AdminNav eintraege={eintraege} />
      </div>
      <div className="flex shrink-0 items-center gap-1 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <KontoMenue name={b.name || b.email} rolle={rollenName(b.rolle)} abmelden={abmelden} />
        {einstellungenEintrag ? <EinstellungenSymbol href={einstellungenEintrag.href} anzahl={einstellungenEintrag.anzahl} /> : null}
      </div>
    </>
  );

  return (
    <div className="mit-kopf min-h-dvh bg-boden lg:pl-(--menue-b)">
      {/* Am großen Bildschirm ist das Menü fest (fixed, oben bis unten) statt sticky mit h-dvh: Sticky federte beim
          Überscrollen mit und änderte mit der ein- und ausfahrenden Adressleiste (dvh) seine Höhe, dann stand der
          dunkle Balken versetzt. Passt es nicht in die Höhe, scrollt der mittlere Teil in sich, Logo und Konto bleiben. */}
      <aside className="kopf-dunkel fixed inset-y-0 left-0 z-30 hidden w-(--menue-b) flex-col lg:flex">{menue}</aside>
      {/* Kopfleiste mit der Suche: bleibt beim Scrollen stehen. Ihre Höhe steht als --kopf in globals.css, damit Klebendes
          und bildschirmhohe Ansichten (Mail) darunter Platz lassen. Der Abstand für die Statusleiste gilt, falls die
          Seite einmal darunter reicht (Web-App mit viewport-fit=cover). */}
      <header className="kopf-dunkel sticky top-0 z-20 px-(--suche-rand) pt-[env(safe-area-inset-top)]">
        {/* Dieselbe mittige Spalte wie der Inhalt, damit die Suche auch auf breiten Bildschirmen bündig über dem Titel steht */}
        <div className="mx-auto flex h-16 max-w-(--inhalt-b) items-center gap-3">
          <MenueSchublade>{menue}</MenueSchublade>
          <KopfSuche seiten={seiten} />
        </div>
        {/* Bogen unter der Leiste: zu sehen, sobald der Seitenkopf weggescrollt ist */}
        <div aria-hidden className="bogen top-full hidden lg:block" />
      </header>
      <main className="relative min-w-0 px-(--rand) pb-10">
        <div className="mx-auto max-w-(--inhalt-b)">{children}</div>
        <Auffrischen />
        {e.nutzung.aktiv ? <NutzungErfassen /> : null}
      </main>
    </div>
  );
}
