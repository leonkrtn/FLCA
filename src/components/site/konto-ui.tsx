import Link from "next/link";
import { datumTeile } from "@/lib/format";
import { berlinDatum } from "@/lib/zeit";

/**
 * Bausteine des Kundenkontos im Stil der Website: Flächen statt Rahmen, große Barlow-Zahlen, keine Symbole.
 * Ohne "use client", damit Seiten sie direkt nutzen können.
 */

export function Karte({ titel, mehr, className = "", children }: { titel?: string; mehr?: { href: string; text: string }; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-lg bg-flaeche p-5 md:p-6 ${className}`}>
      {titel ? (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="schmal text-2xl md:text-3xl">{titel}</h2>
          {mehr ? (
            <Link href={mehr.href} className="shrink-0 text-sm font-semibold text-grau hover:text-tinte">
              {mehr.text}
            </Link>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Kleiner Stand-Hinweis („Bestätigt“, „offen“). `hell` hebt ihn hervor (etwas wartet auf den Kunden). */
export function Marke({ children, hell = false }: { children: React.ReactNode; hell?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ${hell ? "bg-tinte text-boden" : "bg-boden text-tinte/80"}`}>{children}</span>;
}

/** Datum als Kachel: Wochentag, große Tageszahl, Monat (Jahr nur, wenn es nicht das laufende ist). */
export function DatumKachel({ wert, gross = false }: { wert: string | null; gross?: boolean }) {
  const breite = gross ? "w-20 py-3" : "w-16 py-2";
  if (!wert) {
    return (
      <div className={`grid shrink-0 place-items-center rounded-md bg-boden text-center text-xs font-semibold leading-tight text-grau ${breite} ${gross ? "h-[6.5rem]" : "h-[5.25rem]"}`}>
        Termin
        <br />
        folgt
      </div>
    );
  }
  const t = datumTeile(wert);
  const anderesJahr = t.jahr !== berlinDatum().slice(0, 4);
  return (
    <div className={`grid shrink-0 justify-items-center rounded-md bg-boden text-center leading-none ${breite}`}>
      <span className="text-xs font-semibold uppercase tracking-wider text-grau">{t.wochentag.replace(".", "")}</span>
      <span className={`zahlen schmal ${gross ? "my-1 text-5xl" : "my-0.5 text-4xl"}`}>{t.tag}</span>
      <span className="text-xs font-semibold uppercase tracking-wider text-grau">
        {t.monat.replace(".", "")}
        {anderesJahr ? ` ${t.jahr.slice(2)}` : ""}
      </span>
    </div>
  );
}

/** Zeile einer Liste, die als Ganzes antippbar ist; rechts ein kurzer Hinweis, was der Tipp tut. */
export function ListenLink({ href, titel, unter, rechts }: { href: string; titel: React.ReactNode; unter?: React.ReactNode; rechts?: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-4 rounded-md bg-boden px-4 py-3 transition-colors hover:bg-boden/60">
      <span className="min-w-0">
        <span className="block font-semibold">{titel}</span>
        {unter ? <span className="block text-sm text-grau">{unter}</span> : null}
      </span>
      {rechts ? <span className="shrink-0 text-sm font-semibold text-grau">{rechts}</span> : null}
    </Link>
  );
}

export function Leer({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-flaeche px-5 py-8 text-center text-grau">{children}</p>;
}
