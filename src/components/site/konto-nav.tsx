"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PUNKTE = [
  { href: "/konto", text: "Übersicht" },
  { href: "/konto/termine", text: "Termine" },
  { href: "/konto/fahrzeuge", text: "Fahrzeuge" },
  { href: "/konto/rechnungen", text: "Rechnungen" },
  { href: "/konto/einlagerung", text: "Einlagerung" },
  { href: "/konto/praemien", text: "Prämien" },
  { href: "/konto/daten", text: "Meine Daten" },
];

/** Reiter des Kundenkontos; am Telefon quer scrollbar. */
export function KontoNav({ ohne = [] }: { ohne?: string[] }) {
  const pfad = usePathname();
  return (
    <nav aria-label="Kundenkonto" className="-mx-4 mb-8 flex gap-2 quer-scrollen px-4 pb-2 md:mx-0 md:px-0">
      {PUNKTE.filter((p) => !ohne.includes(p.href)).map((p) => {
        const aktiv = p.href === "/konto" ? pfad === "/konto" : pfad.startsWith(p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={aktiv ? "page" : undefined}
            className={`shrink-0 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${aktiv ? "bg-tinte text-boden" : "bg-flaeche text-tinte/80 hover:text-tinte"}`}
          >
            {p.text}
          </Link>
        );
      })}
    </nav>
  );
}
