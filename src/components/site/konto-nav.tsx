"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";

type Punkt = { href: string; text: string };

const PUNKTE: Punkt[] = [
  { href: "/konto", text: "Übersicht" },
  { href: "/konto/termine", text: "Termine" },
  { href: "/konto/fahrzeuge", text: "Autos" },
  { href: "/konto/rechnungen", text: "Rechnungen" },
  { href: "/konto/einlagerung", text: "Einlagerung" },
  { href: "/konto/praemien", text: "Prämien" },
  { href: "/konto/daten", text: "Meine Daten" },
];

const istAktiv = (pfad: string, href: string) => (href === "/konto" ? pfad === "/konto" : pfad === href || pfad.startsWith(`${href}/`));

/**
 * Kopf der Kontoseite. Am Telefon die flache Leiste der Apps mit dem Logo rechts (sie ersetzt den Kopf der Website,
 * siehe .konto-bereich in globals.css; das Logo führt dorthin zurück). Ab Tablet-Breite steht der Kopf der Website
 * darüber, hier dann Titel und Reiter. Auf der Übersicht die Begrüßung, sonst der Name des Bereichs: Mit „Hallo …“ auf
 * jeder Seite wusste man am Telefon nicht, wo man ist.
 */
export function KontoKopf({ vorname, treue }: { vorname: string; treue: boolean }) {
  const pfad = usePathname();
  const punkt = PUNKTE.find((p) => p.href !== "/konto" && istAktiv(pfad, p.href));
  const titel = pfad === "/konto/mehr" ? "Mehr" : punkt ? punkt.text : vorname ? `Hallo ${vorname}` : "Ihr Konto";
  return (
    <>
      <header className="kopf-dunkel kopfleiste sticky top-0 z-30 px-4 md:hidden">
        <div className="flex h-full items-center justify-between gap-3">
          <p className="schmal min-w-0 flex-1 truncate text-[1.75rem] leading-10">{titel}</p>
          <Link href="/" aria-label="FLC Automotive, zur Website" className="shrink-0 text-tinte">
            <Logo className="h-9 w-auto" />
          </Link>
        </div>
      </header>
      <div aria-hidden className="-mt-px h-3 rounded-b-md bg-graphit md:hidden" />
      <div className="px-4 md:px-0 md:pt-10">
        <h1 className="schmal text-5xl max-md:sr-only md:mb-6">{titel}</h1>
        <nav aria-label="Kundenkonto" className="mb-8 hidden auto-cols-fr grid-flow-col gap-1 rounded bg-weiss p-1 md:grid">
          {PUNKTE.filter((p) => treue || p.href !== "/konto/praemien").map((p) => {
            const aktiv = istAktiv(pfad, p.href);
            return (
              <Link
                key={p.href}
                href={p.href}
                aria-current={aktiv ? "page" : undefined}
                className={`flex h-10 min-w-0 items-center justify-center rounded-sm px-1 text-sm font-semibold ${aktiv ? "bg-tinte text-boden" : "text-grau hover:text-tinte"}`}
              >
                {p.text}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}

/**
 * Leiste unten am Telefon, wie in einer App: vier Bereiche und „Mehr“. Ersetzt dort die Leiste der Website
 * (Termin, Anrufen, WhatsApp), die stehen unter „Mehr“ und auf der Übersicht.
 */
export function KontoLeiste({ treue }: { treue: boolean }) {
  const pfad = usePathname();
  const vierter = treue ? { href: "/konto/praemien", text: "Prämien" } : { href: "/konto/rechnungen", text: "Rechnungen" };
  const tabs = [...PUNKTE.slice(0, 3), vierter];
  const inLeiste = tabs.some((t) => istAktiv(pfad, t.href));
  return (
    <nav
      aria-label="Kundenkonto"
      className="fixed inset-x-0 bottom-0 z-40 bg-leiste pb-[env(safe-area-inset-bottom)] after:absolute after:inset-x-0 after:top-full after:h-32 after:bg-inherit md:hidden"
    >
      <div className="grid h-(--leiste-h) grid-cols-5 items-center gap-1 px-2">
        {[...tabs, { href: "/konto/mehr", text: "Mehr" }].map((t) => {
          const aktiv = t.href === "/konto/mehr" ? !inLeiste : istAktiv(pfad, t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={aktiv ? "page" : undefined}
              className={`flex h-12 min-w-0 items-center justify-center rounded text-[13px] font-semibold ${aktiv ? "bg-tinte text-boden" : "text-grau"}`}
            >
              {t.text}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
