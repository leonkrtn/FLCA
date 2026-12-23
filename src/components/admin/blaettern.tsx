import { Gleiter, WeicherWechsel } from "@/components/bewegung";
import { Links, Rechts } from "@/components/icons";
import Link from "@/components/ort-link";

type Ziel = { href: string; text: string };

/** Umschalter zwischen zwei, drei Ansichten derselben Seite (Tag, Woche, Monat) für das Band im schwarzen Kopf. */
export function AnsichtWahl({ ansichten }: { ansichten: (Ziel & { aktiv: boolean })[] }) {
  return (
    <Gleiter aria-label="Ansicht" className="grid h-(--knopf-h) auto-cols-fr grid-flow-col gap-1 rounded bg-(--still) p-1 max-md:flex-1 max-[22.4rem]:gap-0">
      {ansichten.map((a) => (
        <Link
          key={a.text}
          href={a.href}
          aria-current={a.aktiv ? "page" : undefined}
          className="gleit-teil flex min-w-0 items-center justify-center rounded-sm px-2 text-sm font-semibold max-[22.4rem]:px-0 max-[22.4rem]:text-xs md:px-4"
        >
          {a.text}
        </Link>
      ))}
    </Gleiter>
  );
}

/**
 * Ansicht umschalten und blättern (Kalender, Wochenplan) im Band des schwarzen Kopfs, am Rechner und am Handy in einer
 * Zeile: Ansicht, dann zurück, heute, vor.
 */
export function Blaettern({ ansichten = [], zurueck, heute, weiter }: { ansichten?: (Ziel & { aktiv: boolean })[]; zurueck: Ziel; heute?: Ziel; weiter: Ziel }) {
  return (
    <>
      {ansichten.length > 1 ? <AnsichtWahl ansichten={ansichten} /> : null}
      <Link href={zurueck.href} aria-label={zurueck.text} title={zurueck.text} className="knopf knopf-rahmen knopf-zeichen">
        <Links />
      </Link>
      {heute ? <Link href={heute.href} className="knopf knopf-rahmen px-3 max-md:text-sm max-[22.4rem]:px-2 max-[22.4rem]:text-xs md:px-4">{heute.text}</Link> : null}
      <Link href={weiter.href} aria-label={weiter.text} title={weiter.text} className="knopf knopf-rahmen knopf-zeichen">
        <Rechts />
      </Link>
      <WeicherWechsel wert={`${ansichten.find((a) => a.aktiv)?.text} ${zurueck.href}`} />
    </>
  );
}
