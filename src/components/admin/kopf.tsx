"use client";

import { usePathname } from "next/navigation";
import { Aktionen } from "@/components/mobil/aktionen";
import { MobilKopf } from "@/components/mobil/teile";
import Link, { useOrt } from "@/components/ort-link";

type Angaben = {
  titel: string;
  unter?: React.ReactNode;
  /** Knöpfe, höchstens zwei: In der App stehen sie in einer Zeile */
  children?: React.ReactNode;
  /** Weitere Aktionen: am Rechner daneben, in der App hinter „•••“ (`Aktionen`) */
  mehr?: React.ReactNode;
  zurueck?: { href: string; text: string };
};

/**
 * Seitenkopf der Verwaltung: Titel links, Aktionen rechts. Der Titel steht immer in einer Zeile mit fester
 * Höhe (zu lange Titel werden gekürzt) und so hoch wie ein Knopf daneben, damit der Inhalt darunter auf jeder Seite an derselben Stelle beginnt.
 * In der Werkstatt-App zeigt dieselbe Seite stattdessen den Kopf der App (`KopfInDerApp`).
 */
export function Kopf(p: Angaben) {
  const { app } = useOrt();
  return app ? <KopfInDerApp {...p} /> : <KopfVerwaltung {...p} />;
}

function KopfVerwaltung({ titel, unter, children, mehr, zurueck }: Angaben) {
  return (
    <div className="mb-6 md:mb-8">
      {zurueck ? (
        <Link href={zurueck.href} className="mb-3 inline-block text-sm text-grau hover:text-tinte">
          ← {zurueck.text}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {/* Mindestbreite: Wird es eng (Handy), rücken die Knöpfe in die nächste Zeile, statt den Titel abzuschneiden. */}
        <h1 className="schmal flex h-12 min-w-[min(100%,16rem)] flex-1 items-center">
          <span className="truncate text-3xl leading-none md:text-4xl" title={titel}>
            {titel}
          </span>
        </h1>
        {children || mehr ? (
          <div className="flex flex-wrap gap-2">
            {children}
            {mehr}
          </div>
        ) : null}
      </div>
      {unter ? <div className="mt-1 text-grau">{unter}</div> : null}
    </div>
  );
}

/** Ohne eigenes „zurück“ (Seiten aus dem Menü): die ganze Liste zur kurzen, der Kalender zu „Heute“, sonst zu „Mehr“. */
const standardZurueck = (pfad: string) => (pfad.endsWith("/alle") ? pfad.slice(0, -"/alle".length) : pfad === "/app/kalender" ? "/app" : "/app/mehr");

/**
 * Derselbe Kopf in der App: oben der klebende Kopf aller App-Seiten, Unterzeile und Knöpfe darunter im Inhalt, die
 * Knöpfe in einer Zeile (`Aktionen`); im Kopf selbst wäre vom Titel nichts mehr übrig.
 * „zurück“ führt zur Seite, von der man kam; direkt geöffnet zu „Mehr“, bei Detailseiten zu ihrer Liste.
 */
function KopfInDerApp({ titel, unter, children, mehr, zurueck }: Angaben) {
  const { ziel } = useOrt();
  const pfad = usePathname();
  const nach = zurueck ? ziel(zurueck.href) : standardZurueck(pfad);
  return (
    <>
      {/* Der Seitenrand gehört der Hülle (px-4 in (verwaltung)/layout.tsx); der Kopf reicht bis an die Kante. */}
      <div className="contents [&>header]:-mx-4 md:[&>header]:-mx-8 md:[&>header]:px-8">
        <MobilKopf titel={titel} zurueck={nach} />
      </div>
      <div className={`grid gap-3 pt-4 ${unter || children || mehr ? "mb-4" : ""}`}>
        {unter ? <div className="text-sm text-grau">{unter}</div> : null}
        {children || mehr ? <Aktionen mehr={mehr}>{children}</Aktionen> : null}
      </div>
    </>
  );
}
