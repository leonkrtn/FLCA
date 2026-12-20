"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Punkt = { href: string; text: string; titel: string };

const PUNKTE: Punkt[] = [
  { href: "/konto", text: "Übersicht", titel: "" },
  { href: "/konto/termine", text: "Termine", titel: "Termine" },
  { href: "/konto/fahrzeuge", text: "Fahrzeuge", titel: "Fahrzeuge" },
  { href: "/konto/rechnungen", text: "Rechnungen", titel: "Rechnungen" },
  { href: "/konto/einlagerung", text: "Einlagerung", titel: "Einlagerung" },
  { href: "/konto/praemien", text: "Prämien", titel: "Prämien" },
  { href: "/konto/daten", text: "Meine Daten", titel: "Meine Daten" },
];

const istAktiv = (pfad: string, href: string) => (href === "/konto" ? pfad === "/konto" : pfad === href || pfad.startsWith(`${href}/`));

/** Reiter am Rechner und Tablet. Am Telefon übernimmt die Leiste unten (`KontoLeiste`). */
export function KontoNav({ treue }: { treue: boolean }) {
  const pfad = usePathname();
  return (
    <nav aria-label="Kundenkonto" className="mb-8 hidden flex-wrap gap-2 md:flex">
      {PUNKTE.filter((p) => treue || p.href !== "/konto/praemien").map((p) => {
        const aktiv = istAktiv(pfad, p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={aktiv ? "page" : undefined}
            className={`rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${aktiv ? "bg-tinte text-boden" : "bg-flaeche text-tinte/80 hover:text-tinte"}`}
          >
            {p.text}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Überschrift der Kontoseite: auf der Übersicht die Begrüßung, sonst der Name des Bereichs. Früher stand auf jeder
 * Seite „Hallo …“, am Telefon (ohne sichtbare Reiter) wusste man dann nicht, wo man ist.
 */
export function KontoTitel({ vorname }: { vorname: string }) {
  const pfad = usePathname();
  const punkt = PUNKTE.find((p) => p.href !== "/konto" && istAktiv(pfad, p.href));
  const titel = pfad === "/konto/mehr" ? "Mehr" : punkt ? punkt.titel : vorname ? `Hallo ${vorname}` : "Ihr Konto";
  return <h1 className="schmal mb-6 text-4xl md:mb-8 md:text-6xl">{titel}</h1>;
}

/**
 * Leiste unten am Telefon, wie in einer App: vier Bereiche und „Mehr“. Ersetzt dort die Leiste der Website
 * (Termin, Anrufen, WhatsApp), die stehen unter „Mehr“ und auf der Übersicht.
 */
export function KontoLeiste({ treue }: { treue: boolean }) {
  const pfad = usePathname();
  const vierter = treue ? { href: "/konto/praemien", text: "Prämien" } : { href: "/konto/rechnungen", text: "Rechnungen" };
  const tabs = [{ href: "/konto", text: "Übersicht" }, { href: "/konto/termine", text: "Termine" }, { href: "/konto/fahrzeuge", text: "Autos" }, vierter];
  const inLeiste = tabs.some((t) => istAktiv(pfad, t.href));
  return (
    <nav aria-label="Kundenkonto" className="fixed inset-x-0 bottom-0 z-40 bg-flaeche/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <div className="grid grid-cols-5 gap-1 px-2 py-2">
        {[...tabs, { href: "/konto/mehr", text: "Mehr" }].map((t) => {
          const aktiv = t.href === "/konto/mehr" ? !inLeiste : istAktiv(pfad, t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={aktiv ? "page" : undefined}
              className={`schmal flex min-h-12 items-center justify-center rounded-md px-1 text-[15px] tracking-wide transition-colors ${aktiv ? "bg-tinte text-boden" : "text-tinte/70"}`}
            >
              {t.text}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
