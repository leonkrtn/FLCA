"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { MobilKopf } from "@/components/mobil/teile";
import { HerkunftMerken } from "@/components/mobil/zurueck";
import Link, { useOrt } from "@/components/ort-link";
import { listeLesen } from "@/lib/herkunft";

type Angaben = { titel: string; unter?: React.ReactNode; children?: React.ReactNode; zurueck?: { href: string; text: string } };

/**
 * Seitenkopf der Verwaltung: Titel links, Aktionen rechts. Der Titel steht immer in einer Zeile mit fester
 * Höhe (zu lange Titel werden gekürzt) und so hoch wie ein Knopf daneben, damit der Inhalt darunter auf jeder Seite an derselben Stelle beginnt.
 * In der Werkstatt-App zeigt dieselbe Seite stattdessen den Kopf der App (`KopfInDerApp`).
 */
export function Kopf(p: Angaben) {
  const { app } = useOrt();
  return app ? <KopfInDerApp {...p} /> : <KopfVerwaltung {...p} />;
}

function KopfVerwaltung({ titel, unter, children, zurueck }: Angaben) {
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
        {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
      </div>
      {unter ? <div className="mt-1 text-grau">{unter}</div> : null}
    </div>
  );
}

/** Ohne eigenes „zurück“ (Seiten aus dem Menü): die ganze Liste zur kurzen, der Kalender zu „Heute“, sonst zu „Mehr“. */
const standardZurueck = (pfad: string) => (pfad.endsWith("/alle") ? pfad.slice(0, -"/alle".length) : pfad === "/app/kalender" ? "/app" : "/app/mehr");

/**
 * Derselbe Kopf in der App: oben der klebende Kopf aller App-Seiten, Unterzeile und Knöpfe darunter im Inhalt. Dort
 * dürfen sie umbrechen; im Kopf selbst wäre bei drei Knöpfen vom Titel nichts mehr übrig.
 * Seiten aus dem Menü führen mit „zurück“ zu „Mehr“, Detailseiten zur Liste, aus der man kam.
 */
function KopfInDerApp({ titel, unter, children, zurueck }: Angaben) {
  const { ziel } = useOrt();
  const pfad = usePathname();
  const suche = useSearchParams().toString();
  const hier = suche ? `${pfad}?${suche}` : pfad;
  const nach = zurueck ? ziel(zurueck.href) : standardZurueck(pfad);
  return (
    <>
      {/* Der Seitenrand gehört der Hülle (px-4 in (verwaltung)/layout.tsx); der Kopf reicht bis an die Kante. */}
      <div className="contents [&>header]:-mx-4 md:[&>header]:-mx-8 md:[&>header]:px-8">
        <MobilKopf titel={titel} zurueck={nach} herkunft={listeLesen(nach) ? true : undefined} />
      </div>
      {listeLesen(pfad) ? <HerkunftMerken href={hier} /> : null}
      <div className={`grid gap-3 pt-4 ${unter || children ? "mb-4" : ""}`}>
        {unter ? <div className="text-sm text-grau">{unter}</div> : null}
        {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
      </div>
    </>
  );
}
