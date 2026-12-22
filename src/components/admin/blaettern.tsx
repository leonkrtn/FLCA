import Link from "@/components/ort-link";

type Ziel = { href: string; text: string };

/**
 * Ansicht umschalten und blättern (Kalender, Wochenplan). Am Rechner eine Reihe von Knöpfen; am Handy in der App zwei
 * feste Zeilen: oben die Ansicht, darunter ← Heute → und rechts die Aktion. Die Pfeile stehen dort ohne Wort, sonst
 * bräche die Zeile um.
 */
export function Blaettern({ ansichten, zurueck, heute, weiter, aktion }: { ansichten: (Ziel & { aktiv: boolean })[]; zurueck: Ziel; heute: Ziel; weiter: Ziel; aktion?: Ziel }) {
  const pfeil = (z: Ziel, richtung: "zurück" | "weiter") => (
    <Link href={z.href} aria-label={z.text} className="knopf knopf-rahmen knopf-klein app:max-md:px-0">
      {richtung === "zurück" ? "←" : null}
      <span className="app:max-md:hidden">{z.text}</span>
      {richtung === "weiter" ? "→" : null}
    </Link>
  );
  return (
    <div
      className={`flex flex-wrap gap-2 app:max-md:grid app:max-md:w-full app:max-md:[&_.knopf]:min-h-11 ${aktion ? "app:max-md:grid-cols-[2.75rem_auto_2.75rem_minmax(0,1fr)]" : "app:max-md:grid-cols-[2.75rem_minmax(0,1fr)_2.75rem]"}`}
    >
      <nav aria-label="Ansicht" className="flex overflow-hidden rounded-md border border-linie bg-weiss text-sm font-semibold app:max-md:col-span-full">
        {ansichten.map((a) => (
          <Link
            key={a.text}
            href={a.href}
            aria-current={a.aktiv ? "page" : undefined}
            className={`px-3 py-1.5 app:max-md:flex-1 app:max-md:py-2.5 app:max-md:text-center ${a.aktiv ? "bg-tinte text-weiss" : "hover:bg-boden"}`}
          >
            {a.text}
          </Link>
        ))}
      </nav>
      {pfeil(zurueck, "zurück")}
      <Link href={heute.href} className="knopf knopf-rahmen knopf-klein">{heute.text}</Link>
      {pfeil(weiter, "weiter")}
      {aktion ? <Link href={aktion.href} className="knopf knopf-dunkel knopf-klein">{aktion.text}</Link> : null}
    </div>
  );
}
