"use client";

import { usePathname } from "next/navigation";
import { KopfGrund } from "@/components/admin/kopf-grund";
import { Links } from "@/components/icons";
import { Aktionen } from "@/components/mobil/aktionen";
import { MobilKopf } from "@/components/mobil/teile";
import Link, { useOrt } from "@/components/ort-link";

type Angaben = {
  titel: string;
  /** Stand des Datensatzes (offen, bezahlt, angefragt) als <Marke>, neben dem Titel */
  marke?: React.ReactNode;
  /** Knöpfe, höchstens zwei, der wichtigste zuletzt und rot */
  children?: React.ReactNode;
  /** Weitere Aktionen: überall hinter „•••“ (`Aktionen`) */
  mehr?: React.ReactNode;
  /** Feste Leiste rechts im Kopf bzw. Band in der App (Ansicht wählen, blättern) */
  band?: React.ReactNode;
  zurueck?: { href: string; text: string };
};

/**
 * Seitenkopf der Verwaltung: Titel links, Aktionen rechts, auf jeder Seite gleich hoch (zu lange Titel werden
 * gekürzt, erklärt wird im Kopf nichts), damit der Inhalt darunter immer an derselben Stelle beginnt.
 * In der Werkstatt-App zeigt dieselbe Seite stattdessen den Kopf der App (`KopfInDerApp`).
 */
export function Kopf(p: Angaben) {
  const { app } = useOrt();
  return app ? <KopfInDerApp {...p} /> : <KopfVerwaltung {...p} />;
}

/**
 * Schwarze Fläche, die an Menü und Suchleiste anschließt; darunter beginnt der helle Bogen. Die Fläche reicht über die
 * ganze Breite (`KopfGrund`), auch wenn der Inhalt auf großen Bildschirmen mittig steht.
 */
function KopfVerwaltung({ titel, marke, children, mehr, band, zurueck }: Angaben) {
  return (
    <>
      {/* Eigene Ebene über dem Inhalt (unter der Suche), sonst malt sich die Seite über das offene „•••“-Menü */}
      <div className="kopf-dunkel kopf-seite relative isolate z-15">
        <KopfGrund />
        <div className="flex h-16 items-start gap-4">
          {zurueck ? (
            <Link href={zurueck.href} aria-label={`zurück zu ${zurueck.text}`} title={zurueck.text} className="knopf knopf-rahmen knopf-zeichen">
              <Links />
            </Link>
          ) : null}
          <div className="flex h-(--knopf-h) min-w-0 flex-1 items-center gap-3">
            <h1 className="schmal truncate text-[2.25rem] leading-11" title={titel}>
              {titel}
            </h1>
            {marke ? <span className="flex shrink-0 gap-2">{marke}</span> : null}
          </div>
          {band ? <div className="flex shrink-0 gap-2 max-xl:hidden">{band}</div> : null}
          {children || mehr ? <Aktionen mehr={mehr}>{children}</Aktionen> : null}
        </div>
        {band ? <div className="flex h-16 items-start gap-2 xl:hidden">{band}</div> : null}
      </div>
      <div aria-hidden className="bogen hidden lg:block" />
      <div className="h-6" />
    </>
  );
}

/** Ohne eigenes „zurück“ (Seiten aus dem Menü): die ganze Liste zur kurzen, der Kalender zu „Heute“, sonst zu „Mehr“. */
const standardZurueck = (pfad: string) => (pfad.endsWith("/alle") ? pfad.slice(0, -"/alle".length) : pfad === "/app/kalender" ? "/app" : "/app/mehr");

/**
 * Derselbe Kopf in der App: der Kopf aller App-Seiten, die Knöpfe darunter im Inhalt in einer Zeile (`Aktionen`).
 * „zurück“ führt zur Seite, von der man kam; direkt geöffnet zu „Mehr“, bei Detailseiten zu ihrer Liste.
 */
function KopfInDerApp({ titel, marke, children, mehr, band, zurueck }: Angaben) {
  const { ziel } = useOrt();
  const pfad = usePathname();
  const nach = zurueck ? ziel(zurueck.href) : standardZurueck(pfad);
  return (
    <>
      {/* Steht nur „•••“ da, gehört es in den Kopf statt allein in eine eigene Zeile */}
      <MobilKopf
        titel={titel}
        zurueck={nach}
        band={band}
        aktion={
          marke || (mehr && !children) ? (
            <>
              {/* Nur die letzte (wichtigste) Marke, sonst bleibt am Handy vom Titel nichts übrig */}
              {marke ? <span className="flex items-center [&_*:not(:last-child)]:hidden">{marke}</span> : null}
              {mehr && !children ? <Aktionen mehr={mehr} /> : null}
            </>
          ) : undefined
        }
      />
      <div className="h-4" />
      {children ? (
        <div className="pb-4">
          <Aktionen mehr={mehr}>{children}</Aktionen>
        </div>
      ) : null}
    </>
  );
}
