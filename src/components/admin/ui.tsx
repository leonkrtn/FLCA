import { AuswahlFeld } from "@/components/auswahl-feld";
import Link from "@/components/ort-link";
import { ReiterWahl } from "./reiter-wahl";

export { Kopf } from "./kopf";

/**
 * Kasten mit Überschrift. Die Kopfzeile ist immer gleich hoch, auch mit einem kleinen Knopf rechts.
 * Passt ein Hinweis rechts nicht mehr daneben (Handy), rutscht er in eine zweite Zeile statt über den Rand.
 */
export function Abschnitt({ titel, children, aktion, className = "", id }: { titel?: string; children: React.ReactNode; aktion?: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`mb-8 bg-weiss p-4 md:p-6 ${className}`}>
      {titel || aktion ? (
        <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {titel ? <h2 className="min-w-0 truncate text-lg font-semibold">{titel}</h2> : <span />}
          {aktion ? <div className="flex min-w-0 items-center gap-2">{aktion}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const TONE = {
  neutral: "bg-boden text-tinte",
  dunkel: "bg-tinte text-weiss",
  warnung: "bg-kreide text-tinte",
  ok: "bg-ok text-weiss",
  rot: "bg-rot text-weiss",
  hell: "border border-linie text-grau",
} as const;

export function Marke({ children, ton = "neutral" }: { children: React.ReactNode; ton?: keyof typeof TONE }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${TONE[ton]}`}>{children}</span>;
}

export function Leer({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-grau">{children}</p>;
}

/** So viele Reiter passen am Handy nebeneinander; mehr stehen dort als Auswahlfeld da, statt seitlich zu schieben. */
const REITER_AM_HANDY = 3;

/** Reiter als Links, Zustand steht in der URL (Zurück-Taste und Deep-Links funktionieren). */
export function Reiter({ eintraege, aktiv }: { eintraege: { href: string; text: string; anzahl?: number }[]; aktiv: string }) {
  const viele = eintraege.length > REITER_AM_HANDY;
  return (
    <>
      {viele ? <ReiterWahl eintraege={eintraege} aktiv={aktiv} label="Ansicht" className="mb-6 hidden app:max-md:block" /> : null}
      <nav className={`-mx-4 mb-6 flex gap-1 quer-scrollen border-b border-linie px-4 md:mx-0 md:px-0 ${viele ? "app:max-md:hidden" : ""}`} aria-label="Ansicht">
        {eintraege.map((e) => {
          const ist = e.href === aktiv;
          return (
            <Link
              key={e.href}
              href={e.href}
              aria-current={ist ? "page" : undefined}
              className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold ${ist ? "border-tinte text-tinte" : "border-transparent text-grau hover:text-tinte"}`}
            >
              {e.text}
              {e.anzahl ? <span className="zahlen rounded-full bg-tinte px-1.5 text-xs text-weiss">{e.anzahl}</span> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/**
 * Bereiche einer Detailseite als Seitenleiste links (ab xl); schmaler als Reiter oben, die quer scrollen, am Handy in
 * der App als Auswahlfeld. Der Bereich steht in der URL wie bei <Reiter>. Klebt ohne feste Höhe (kein `h-dvh`, siehe
 * Fehlerbuch „dunkle linke Leiste“).
 */
export function Seitenleiste({ eintraege, aktiv, label }: { eintraege: { href: string; text: string; anzahl?: number; schluessel: string }[]; aktiv: string; label: string }) {
  return (
    <>
      <ReiterWahl eintraege={eintraege} aktiv={eintraege.find((e) => e.schluessel === aktiv)?.href ?? ""} label={label} className="mb-6 hidden app:max-md:block" />
      <nav
        aria-label={label}
        className="app:max-md:hidden -mx-4 mb-6 flex gap-1 quer-scrollen border-b border-linie px-4 md:mx-0 md:px-0 xl:sticky xl:top-[calc(var(--kopf)+1.5rem)] xl:mb-0 xl:flex-col xl:gap-0.5 xl:self-start xl:overflow-visible xl:border-b-0"
      >
        {eintraege.map((e) => {
          const ist = e.schluessel === aktiv;
          return (
            <Link
              key={e.schluessel}
              href={e.href}
              aria-current={ist ? "page" : undefined}
              className={`-mb-px flex items-center justify-between gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold xl:mb-0 xl:border-b-0 xl:border-l-2 xl:py-2 ${ist ? "border-tinte text-tinte xl:bg-weiss" : "border-transparent text-grau hover:text-tinte"}`}
            >
              {e.text}
              {e.anzahl ? <span className="zahlen rounded-full bg-rot px-1.5 text-xs text-weiss">{e.anzahl}</span> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/**
 * Bereiche in Gruppen (Einstellungen). Ab xl links neben dem Inhalt und klebend wie <Seitenleiste> (ohne feste Höhe,
 * siehe Fehlerbuch „dunkle linke Leiste“). Die Zeilen sind dort eng, damit auch viele Einträge auf einen
 * Laptop-Bildschirm passen; sonst kämen die unteren erst am Seitenende in Sicht.
 * Darunter wie die Einstellungen am iPhone: eine Liste mit großen Zeilen, aus der man in einen Bereich springt. Ob die
 * Liste oder der Inhalt zu sehen ist, entscheidet die Seite (`className`); markiert wird deshalb nur ab xl.
 */
export function GruppenLeiste({
  gruppen,
  aktiv,
  label,
  className = "",
}: {
  gruppen: { titel: string; eintraege: { href: string; text: string; anzahl?: number; schluessel: string; hinweis?: string }[] }[];
  aktiv: string;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`xl:sticky xl:top-[calc(var(--kopf)+1.5rem)] xl:self-start ${className}`}>
      {gruppen.map((g) => (
        <div key={g.titel} className="mb-6 xl:mb-3">
          <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.12em] text-grau xl:mb-1 xl:px-3">{g.titel}</p>
          <ul className="divide-y divide-linie rounded-lg bg-weiss xl:divide-y-0 xl:rounded-none xl:bg-transparent">
            {g.eintraege.map((e) => {
              const ist = e.schluessel === aktiv;
              return (
                <li key={e.schluessel}>
                  <Link
                    href={e.href}
                    aria-current={ist ? "page" : undefined}
                    className={`flex min-h-12 items-center justify-between gap-2 px-4 font-semibold xl:min-h-0 xl:border-l-2 xl:px-3 xl:py-1 xl:text-sm ${ist ? "xl:border-tinte xl:bg-weiss xl:text-tinte" : "xl:border-transparent xl:text-grau xl:hover:text-tinte"}`}
                  >
                    <span className="min-w-0 py-2 xl:py-0">
                      {e.text}
                      {/* Nur in der Liste am Handy: In der schmalen Seitenleiste daneben stünde es nur im Weg. */}
                      {e.hinweis ? <span className="block text-sm font-normal text-grau xl:hidden">{e.hinweis}</span> : null}
                    </span>
                    {e.anzahl ? <span className="zahlen rounded-full bg-rot px-1.5 text-xs text-weiss">{e.anzahl}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Formular hinter einem Knopf: Zuerst steht die Liste, das Formular klappt erst auf Wunsch auf. */
export function Aufklappen({ text, offen = false, children }: { text: string; offen?: boolean; children: React.ReactNode }) {
  return (
    <details className="mb-6" open={offen || undefined}>
      <summary className="knopf knopf-rahmen knopf-klein w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">{text}</summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

/** Feld mit Beschriftung. Das Eingabefeld steckt im <label>, so braucht es keine id, und mehrere
 *  gleichartige Zeilen auf einer Seite (Preisliste, Arbeitszeiten) kommen sich nicht in die Quere. */
export function Feld({
  label,
  name,
  wert,
  typ = "text",
  hilfe,
  className = "",
  ...rest
}: {
  label: string;
  name: string;
  wert?: string | number | null;
  typ?: string;
  hilfe?: string;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type" | "defaultValue">) {
  return (
    <div className={className}>
      <label className="block">
        <span className="label">{label}</span>
        <input name={name} type={typ} defaultValue={wert ?? ""} className="feld" {...rest} />
      </label>
      {hilfe ? <p className="mt-1 text-sm text-grau">{hilfe}</p> : null}
    </div>
  );
}

export function Textfeld({ label, name, wert, zeilen = 4, hilfe, className = "" }: { label: string; name: string; wert?: string | null; zeilen?: number; hilfe?: string; className?: string }) {
  return (
    <div className={className}>
      <label className="block">
        <span className="label">{label}</span>
        <textarea name={name} rows={zeilen} defaultValue={wert ?? ""} className="feld" />
      </label>
      {hilfe ? <p className="mt-1 text-sm text-grau">{hilfe}</p> : null}
    </div>
  );
}

export function Auswahl({ label, name, wert, optionen, className = "", leer }: { label: string; name: string; wert?: string | null; optionen: [string, string][]; className?: string; leer?: string }) {
  return (
    <div className={className}>
      <label className="block">
        <span className="label">{label}</span>
        <AuswahlFeld name={name} defaultValue={wert ?? ""} className="feld">
          {leer !== undefined ? <option value="">{leer}</option> : null}
          {optionen.map(([w, t]) => (
            <option key={w} value={w}>
              {t}
            </option>
          ))}
        </AuswahlFeld>
      </label>
    </div>
  );
}

/** Häkchen mit Beschriftung. `zeile`: steht in einer Reihe mit Feldern und ist dann genau so hoch wie ein Feld. */
export function Schalter({ label, name, an, hilfe, zeile = false }: { label: string; name: string; an: boolean; hilfe?: string; zeile?: boolean }) {
  return (
    <label className={`flex cursor-pointer gap-3 ${zeile ? "min-h-12 items-center" : "items-start"}`}>
      <input type="checkbox" name={name} defaultChecked={an} className={`size-5 shrink-0 accent-tinte ${zeile ? "" : "mt-0.5"}`} />
      <span>
        <span className="font-semibold">{label}</span>
        {hilfe ? <span className="block text-sm text-grau">{hilfe}</span> : null}
      </span>
    </label>
  );
}

/**
 * Tabelle: Zahlenspalten rechtsbündig mit gleich breiten Ziffern (Klasse „zahl“ an th und td). `liste`: In der
 * Werkstatt-App steht am Handy jede Zeile als Eintrag untereinander statt seitlich zu schieben (globals.css), der erste
 * Link öffnet die ganze Zeile. Dort fehlt der Tabellenkopf; was ohne ihn unklar wäre, bekommt mit `vor` ein Wort davor.
 */
export function Tabelle({ kopf, liste, children }: { kopf: (string | { text: string; zahl?: boolean; vor?: string })[]; liste?: boolean; children: React.ReactNode }) {
  const vor = Object.fromEntries(kopf.flatMap((k, i) => (typeof k === "object" && k.vor ? [[`--vor-${i + 1}`, `"${k.vor} "`]] : []))) as React.CSSProperties;
  return (
    <div className={`-mx-4 quer-scrollen md:mx-0 ${liste ? "zeilenliste" : ""}`} style={liste ? vor : undefined}>
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-tinte text-left">
            {kopf.map((k) => {
              const t = typeof k === "string" ? { text: k } : k;
              return (
                <th key={t.text} className={`px-3 py-2 font-semibold first:pl-4 last:pr-4 md:first:pl-0 md:last:pr-0 ${t.zahl ? "text-right" : ""}`}>
                  {t.text}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&_td.zahl]:tabular-nums [&_td.zahl]:text-right [&_td]:border-b [&_td]:border-linie [&_td]:px-3 [&_td]:py-2.5 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 md:[&_td:first-child]:pl-0 md:[&_td:last-child]:pr-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}
