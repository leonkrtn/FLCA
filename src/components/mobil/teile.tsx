import { Rechts, Suchen } from "@/components/icons";
import Link from "@/components/ort-link";
import { euro } from "@/lib/format";
import { ZurueckLink } from "./zurueck";

/**
 * Kopf der Handy-Apps: schwarz, in genau einer Höhe, egal welche Seite. Eine zweite Höhe gibt es nur mit `band` (Tage,
 * Ansicht, Stempeluhr), auch das immer gleich hoch (Maße in globals.css unter „Raster“). Der Titel ist
 * deshalb einzeilig, was nicht passt, wird gekürzt; eine Unterzeile gibt es nicht (Wunsch des Betreibers), solche
 * Angaben stehen im Inhalt.
 *
 * Er besteht aus zwei Teilen. Die Leiste mit „zurück“, Titel und Knöpfen klebt; das Band scrollt darunter weg. So bleibt beim Lesen nur eine flache schwarze Leiste stehen, ganz ohne Skript.
 *
 * Voll deckend und mit dem Abstand für die Statusleiste in der Leiste selbst (nicht in der Hülle darum): So reicht sie
 * bis an den oberen Rand, iOS 26 erkennt sie als Leiste und führt ihre Farbe unter der Uhr weiter, statt Titel und
 * Knöpfe weichzuzeichnen.
 *
 * „zurück“ führt zur Seite, von der man kam (`VerlaufMerken`); `zurueck` gilt nur, wenn man direkt hier gelandet ist.
 */
export function MobilKopf({ titel, zurueck, aktion, band }: { titel: string; zurueck?: string; aktion?: React.ReactNode; band?: React.ReactNode }) {
  return (
    <>
      <header className="kopf-dunkel kopfleiste voll-breit sticky top-0 z-30">
        <div className="flex h-full items-center gap-3">
          {zurueck ? <ZurueckLink standard={zurueck} /> : null}
          <h1 className="schmal min-w-0 flex-1 truncate text-[1.75rem] leading-10">{titel}</h1>
          {aktion ? <div className="flex shrink-0 gap-2">{aktion}</div> : null}
        </div>
      </header>
      {/* -mt-px: Auf manchen Displays bliebe sonst zwischen beiden Teilen eine haarfeine helle Linie */}
      <div className="kopf-dunkel voll-breit relative -mt-px">
        {band ? <div className="kopfband flex items-start gap-2 empty:hidden">{band}</div> : null}
        {/* Runde Ecken nach unten als schmaler Streifen, damit der Kopf flach bleibt; 1 px überlappend, sonst dieselbe helle Linie */}
        <div aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-[calc(0.75rem+1px)] rounded-b-md bg-graphit" />
      </div>
      <div aria-hidden className="h-3" />
    </>
  );
}

/** Inhalt einer App-Seite unter dem Kopf: Rand und Abstände immer gleich. */
export function Inhalt({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`inhalt grid gap-6 px-4 pb-6 pt-4 md:px-8 ${className}`}>{children}</div>;
}

/** Abschnitt einer App-Seite: Überschrift auf dem Grund, darunter Karten oder eine Liste. */
export function Gruppe({ titel, anzahl, rechts, id, children, className = "" }: { titel?: string; anzahl?: number; rechts?: React.ReactNode; id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-24 ${className}`}>
      {titel ? (
        <div className="mb-2 flex h-6 items-center justify-between gap-3 px-1">
          <h2 className="min-w-0 truncate font-semibold">
            {titel}
            {anzahl ? <span className="zahlen ml-1.5 font-normal text-grau">{anzahl}</span> : null}
          </h2>
          {rechts ? <div className="shrink-0 text-sm text-grau">{rechts}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Pfeil am Ende einer Zeile, die auf eine andere Seite führt. */
export function ZeilenPfeil() {
  return <Rechts className="size-5 shrink-0 text-grau-hell" />;
}

/** Suche der Werkstatt-App, auf jeder Seite der unteren Leiste an derselben Stelle. */
export function SuchKnopf() {
  return (
    <Link href="/app/suche" aria-label="Suchen" className="knopf knopf-rahmen knopf-zeichen">
      <Suchen />
    </Link>
  );
}

/**
 * Karte für einen Vorgang, über den man entscheidet (Anfrage, freier Auftrag, Termin ohne Mitarbeiter): Zeit, Arbeit,
 * Kunde und Auto, darunter die Knöpfe. In einem Raster mit `gleich-hoch` sind alle Karten gleich hoch und die Knöpfe
 * stehen unten auf einer Linie.
 */
export function Vorgang({ href, oben, titel, unter, text, rechts, children }: { href?: string; oben?: React.ReactNode; titel: React.ReactNode; unter?: React.ReactNode; text?: React.ReactNode; rechts?: React.ReactNode; children?: React.ReactNode }) {
  const kopf = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          {oben ? <span className="zahlen block truncate text-sm text-grau">{oben}</span> : null}
          <span className="block truncate text-lg font-semibold">{titel}</span>
        </span>
        {rechts}
      </span>
      {unter ? <span className="zahlen block truncate text-[0.9375rem]">{unter}</span> : null}
      {text ? <span className="mt-0.5 line-clamp-2 text-[0.9375rem] text-grau">{text}</span> : null}
    </>
  );
  return (
    <div className="karte flex h-full flex-col bg-weiss p-4">
      {href ? <Link href={href} className="block">{kopf}</Link> : <div>{kopf}</div>}
      {children ? <div className="mt-auto pt-3">{children}</div> : null}
    </div>
  );
}

/** Betrag rechts in einer Zeile, darunter der Stand; so stehen Beträge untereinander auf einer Kante. */
export function Betrag({ betrag, children }: { betrag: number; children?: React.ReactNode }) {
  return (
    <span className="grid justify-items-end gap-0.5">
      <span className="zahlen font-semibold">{euro(betrag)}</span>
      {children}
    </span>
  );
}

/**
 * Zeile einer Liste (`<ul className="liste">`): links fest breit (Uhrzeit, Zahl), dann Titel und Unterzeile, rechts Stand
 * oder Betrag. Alle Listen der Apps und der Verwaltung stehen so auf denselben Spalten.
 */
export function Zeile({ href, links, titel, unter, rechts, pfeil = false, nutzung, className = "" }: { href?: string; links?: React.ReactNode; titel: React.ReactNode; unter?: React.ReactNode; rechts?: React.ReactNode; pfeil?: boolean; /** Name in der App-Nutzung, wenn der Titel ein Datensatz ist (data-nutzung) */ nutzung?: string; className?: string }) {
  const inhalt = (
    <>
      {links !== undefined ? <span className="zahlen w-12 shrink-0 font-semibold">{links}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{titel}</span>
        {unter ? <span className="zahlen block truncate text-sm text-grau">{unter}</span> : null}
      </span>
      {rechts ? <span className="flex shrink-0 items-center gap-2">{rechts}</span> : null}
      {pfeil ? <ZeilenPfeil /> : null}
    </>
  );
  const k = `flex min-h-14 items-center gap-3 px-4 py-2 ${className}`;
  return <li>{href ? <Link href={href} data-nutzung={nutzung} className={`${k} hover:bg-papier active:bg-papier`}>{inhalt}</Link> : <div className={k}>{inhalt}</div>}</li>;
}

export function Karte({ children, href, className = "" }: { children: React.ReactNode; href?: string; className?: string }) {
  const k = `karte block bg-weiss px-4 py-3 ${className}`;
  return href ? (
    <Link href={href} className={`${k} active:bg-papier`}>
      {children}
    </Link>
  ) : (
    <div className={k}>{children}</div>
  );
}

/** Umschalter zwischen verwandten Listen (Rechnungen und Kostenvoranschläge), steht im Band des Kopfs. */
export function MobilReiter({ eintraege, aktiv }: { eintraege: { href: string; text: string; anzahl?: number }[]; aktiv: string }) {
  return (
    <nav aria-label="Ansicht" className="grid w-full gap-1 rounded bg-(--still) p-1" style={{ gridTemplateColumns: `repeat(${eintraege.length}, minmax(0, 1fr))` }}>
      {eintraege.map((e) => (
        <Link
          key={e.href}
          href={e.href}
          aria-current={e.href === aktiv ? "page" : undefined}
          className={`flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-sm px-2 text-sm font-semibold max-[22.4rem]:px-0 max-[22.4rem]:text-xs ${e.href === aktiv ? "bg-tinte text-boden" : "text-grau"}`}
        >
          <span className="truncate">{e.text}</span>
          {e.anzahl ? <span className="zahlen font-normal opacity-70">{e.anzahl}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
