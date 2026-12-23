import { Gleiter, WeicherWechsel } from "@/components/bewegung";
import { AuswahlFeld } from "@/components/auswahl-feld";
import { Rechts } from "@/components/icons";
import Link from "@/components/ort-link";
import { ReiterWahl } from "./reiter-wahl";

export { Kopf } from "./kopf";

/**
 * Kasten mit Überschrift: Die Überschrift steht auf dem Grund, der Inhalt darunter in einer weißen Karte. Die Kopfzeile
 * ist immer gleich hoch, auch mit einem kleinen Knopf rechts, damit Kästen nebeneinander auf einer Linie beginnen.
 * `flach`: Der Inhalt ist selbst schon eine Karte oder Liste (`.liste`) und bekommt keine zweite darum.
 */
export function Abschnitt({ titel, anzahl, children, aktion, className = "", id, flach = false }: { titel?: string; anzahl?: number; children: React.ReactNode; aktion?: React.ReactNode; className?: string; id?: string; flach?: boolean }) {
  return (
    <section id={id} className={`mb-6 min-w-0 scroll-mt-24 ${className}`}>
      {titel || aktion ? (
        <div className="mb-2 flex h-9 items-center justify-between gap-4 px-1">
          {titel ? (
            <h2 className="max-w-[75%] shrink-0 truncate text-[1.0625rem] font-semibold">
              {titel}
              {anzahl ? <span className="zahlen ml-1.5 font-normal text-grau">{anzahl}</span> : null}
            </h2>
          ) : (
            <span className="flex-1" />
          )}
          {aktion ? <div className="flex min-w-0 items-center gap-2 text-sm text-grau [&>*]:truncate">{aktion}</div> : null}
        </div>
      ) : null}
      {flach ? children : <div className="kasten karte bg-weiss p-4 md:p-5">{children}</div>}
    </section>
  );
}

/** Weiße Karte ohne Überschrift, etwa um die Tabelle einer Listenseite; dieselbe wie in <Abschnitt>. */
export function Kasten({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`kasten karte bg-weiss p-4 md:p-5 ${className}`}>{children}</div>;
}

const TONE = {
  neutral: "bg-boden text-tinte",
  dunkel: "bg-tinte text-boden",
  warnung: "bg-kreide text-kreide-schrift",
  ok: "bg-ok-hell text-ok-schrift",
  rot: "bg-rot-hell text-rot-schrift",
  hell: "bg-boden text-grau",
} as const;

/** Stand eines Eintrags, überall dieselbe Form: runde Fläche, immer gleich hoch. */
export function Marke({ children, ton = "neutral" }: { children: React.ReactNode; ton?: keyof typeof TONE }) {
  return <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ${TONE[ton]}`}>{children}</span>;
}

/** Zähler im Menü, an Reitern und Bereichen */
export function Zaehler({ anzahl, rot = false }: { anzahl?: number; rot?: boolean }) {
  return anzahl ? <span className={`zahlen inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold ${rot ? "bg-rot text-hell" : "bg-boden text-tinte"}`}>{anzahl > 99 ? "99+" : anzahl}</span> : null;
}

/** Person in einer Liste: Anfangsbuchstabe im Kreis, jede Person immer in derselben Farbe (aus dem Namen). */
const PERSON_FARBEN = ["bg-[#dbe5f0] text-[#1d3a57]", "bg-[#dfeadb] text-[#27482a]", "bg-[#f3e3d3] text-[#643a13]", "bg-[#e6e0ee] text-[#3f2d5c]"];
export function Kuerzel({ name }: { name: string }) {
  const n = [...name].reduce((s, z) => s + z.charCodeAt(0), 0);
  return (
    <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full font-semibold ${PERSON_FARBEN[n % PERSON_FARBEN.length]}`}>
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

/** Zahl vorn in einer Zeile („3 Terminanfragen“): rund, rot wenn es drängt. Feste Breite, damit die Texte daneben bei „1“ und „62“ an derselben Kante beginnen. */
export function Menge({ anzahl, rot = false }: { anzahl: number; rot?: boolean }) {
  return <span className={`zahlen inline-grid h-7 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${rot ? "bg-rot text-hell" : "bg-boden text-tinte"}`}>{anzahl > 99 ? "99+" : anzahl}</span>;
}

export type Kachel = { titel: string; wert: React.ReactNode; unter?: React.ReactNode; href?: string; rot?: boolean };

/** Die wichtigsten Zahlen einer Seite, alle Kacheln gleich breit und gleich hoch. */
export function Kacheln({ eintraege, className = "" }: { eintraege: Kachel[]; className?: string }) {
  if (!eintraege.length) return null;
  return (
    <dl className={`kacheln ${className}`}>
      {eintraege.map((k) => (
        <div key={k.titel} className="karte relative min-w-0 bg-weiss px-4 py-3">
          <dt className="truncate text-sm text-grau">{k.href ? <Link href={k.href} className="after:absolute after:inset-0">{k.titel}</Link> : k.titel}</dt>
          <dd className={`zahlen truncate text-lg font-semibold leading-8 xl:text-xl xl:leading-9 ${k.rot ? "text-rot" : ""}`}>{k.wert}</dd>
          {k.unter ? <dd className="zahlen truncate text-sm text-grau">{k.unter}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

const HINWEIS_TON = { warnung: "", rot: "hinweis-rot", ok: "hinweis-ok", neutral: "hinweis-ruhig" } as const;

/** Hinweis über dem Inhalt (Erinnerung fällig, Migration fehlt), überall gleich. Mit `href` führt die ganze Fläche dorthin. */
export function Hinweis({ children, ton = "warnung", href, className = "" }: { children: React.ReactNode; ton?: keyof typeof HINWEIS_TON; href?: string; className?: string }) {
  const k = `hinweis flex min-h-12 items-center justify-between gap-3 ${HINWEIS_TON[ton]} ${className}`;
  return href ? (
    <Link href={href} className={`${k} font-semibold`}>
      <span className="min-w-0">{children}</span>
      <Rechts className="size-5 shrink-0" />
    </Link>
  ) : (
    <div className={k} role="status">
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Leer({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-grau">{children}</p>;
}

/** So viele Reiter passen am Handy nebeneinander; mehr stehen dort als Auswahlfeld da, statt seitlich zu schieben. */
const REITER_AM_HANDY = 3;

/**
 * Reiter als Links, Zustand steht in der URL (Zurück-Taste und Deep-Links funktionieren). Alle in einer weißen Leiste,
 * der aktive schwarz. `rechts`: Suche oder Filter in derselben Zeile, am Handy darunter.
 */
export function Reiter({ eintraege, aktiv, rechts }: { eintraege: { href: string; text: string; anzahl?: number }[]; aktiv: string; rechts?: React.ReactNode }) {
  const viele = eintraege.length > REITER_AM_HANDY;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 md:gap-4 lg:min-h-(--knopf-h)">
      <ReiterWahl eintraege={eintraege} aktiv={aktiv} label="Ansicht" className={viele ? "md:hidden" : "hidden"} />
      <Gleiter className={`gap-1 rounded bg-weiss p-1 max-lg:w-full max-lg:[&>a]:flex-1 ${viele ? "hidden md:flex" : "grid auto-cols-fr grid-flow-col md:flex"}`} aria-label="Ansicht">
        {eintraege.map((e) => {
          const ist = e.href === aktiv;
          return (
            <Link
              key={e.href}
              href={e.href}
              aria-current={ist ? "page" : undefined}
              className="gleit-teil flex h-9 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-sm px-3 text-sm font-semibold md:px-4"
            >
              <span className="truncate">{e.text}</span>
              {e.anzahl ? <span className="zahlen font-normal opacity-70">{e.anzahl}</span> : null}
            </Link>
          );
        })}
      </Gleiter>
      <WeicherWechsel wert={aktiv} />
      {rechts ? <div className="min-w-0 max-lg:w-full max-md:[&_.knopf]:w-full lg:ml-auto">{rechts}</div> : null}
    </div>
  );
}

const SEITENLEISTE_ZEILE = "flex h-10 items-center justify-between gap-2 whitespace-nowrap rounded-sm px-3 text-[0.9375rem] font-semibold";

/**
 * Bereiche einer Detailseite als Seitenleiste links (ab xl); schmaler ein Auswahlfeld. Der Bereich steht in der URL wie
 * bei <Reiter>. Klebt ohne feste Höhe (kein `h-dvh`, siehe Fehlerbuch „dunkle linke Leiste“).
 */
export function Seitenleiste({ eintraege, aktiv, label }: { eintraege: { href: string; text: string; anzahl?: number; schluessel: string }[]; aktiv: string; label: string }) {
  return (
    <>
      <ReiterWahl eintraege={eintraege} aktiv={eintraege.find((e) => e.schluessel === aktiv)?.href ?? ""} label={label} className="mb-6 xl:hidden" />
      <Gleiter aria-label={label} className="gleiter-hell hidden xl:sticky xl:top-[calc(var(--kopf)+1.5rem)] xl:grid xl:gap-0.5 xl:self-start">
        {eintraege.map((e) => {
          const ist = e.schluessel === aktiv;
          return (
            <Link key={e.schluessel} href={e.href} aria-current={ist ? "page" : undefined} className={`gleit-teil ${SEITENLEISTE_ZEILE}`}>
              {e.text}
              <Zaehler anzahl={e.anzahl} rot />
            </Link>
          );
        })}
        <WeicherWechsel wert={aktiv} />
      </Gleiter>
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
    <Gleiter aria-label={label} className={`gleiter-hell gleiter-xl xl:sticky xl:top-[calc(var(--kopf)+1.5rem)] xl:self-start ${className}`}>
      {gruppen.map((g) => (
        <div key={g.titel} className="mb-6 xl:mb-4">
          <p className="mb-2 flex h-6 items-center px-1 font-semibold xl:mb-1 xl:px-3 xl:text-sm xl:font-normal xl:text-grau">{g.titel}</p>
          <ul className="liste xl:block xl:rounded-none xl:bg-transparent xl:[&>li]:before:hidden">
            {g.eintraege.map((e) => {
              const ist = e.schluessel === aktiv;
              return (
                <li key={e.schluessel}>
                  <Link
                    href={e.href}
                    aria-current={ist ? "page" : undefined}
                    className="gleit-teil flex min-h-14 items-center justify-between gap-2 px-4 py-2 font-semibold xl:h-8 xl:min-h-0 xl:rounded-sm xl:px-3 xl:py-0 xl:text-[0.9375rem]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{e.text}</span>
                      {/* Nur in der Liste am Handy: In der schmalen Seitenleiste daneben stünde es nur im Weg. */}
                      {e.hinweis ? <span className="block truncate text-sm font-normal text-grau xl:hidden">{e.hinweis}</span> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Zaehler anzahl={e.anzahl} rot />
                      <span className="xl:hidden">
                        <Rechts className="size-5 text-grau-hell" />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <WeicherWechsel wert={aktiv} />
    </Gleiter>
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

/**
 * Schalter an/aus, überall derselbe: Beschriftung links, Schalter rechts, untereinander alle auf einer Linie.
 * `zeile`: steht in einer Reihe mit Feldern, dann genau so hoch wie ein Feld und der Schalter vorn.
 */
export function Schalter({ label, name, an, hilfe, zeile = false }: { label: string; name: string; an: boolean; hilfe?: string; zeile?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 ${zeile ? "min-h-(--knopf-h)" : "min-h-10 flex-row-reverse justify-between"}`}>
      <input type="checkbox" name={name} defaultChecked={an} className="schalter shrink-0" />
      <span className="min-w-0">
        <span className="font-semibold">{label}</span>
        {hilfe ? <span className="block text-sm text-grau">{hilfe}</span> : null}
      </span>
    </label>
  );
}

/** Angaben „Name: Wert“ einer Akte: links grau, rechts der Wert, alle Zeilen gleich hoch. Leere Werte fallen weg. */
export function Angaben({ zeilen }: { zeilen: ([string, React.ReactNode] | null)[] }) {
  return (
    <dl className="liste">
      {zeilen
        .filter((z): z is [string, React.ReactNode] => Boolean(z) && z![1] !== null && z![1] !== undefined && z![1] !== "" && z![1] !== false)
        .map(([name, wert]) => (
          <div key={name} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2">
            <dt className="shrink-0 text-grau">{name}</dt>
            <dd className="zahlen min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{wert}</dd>
          </div>
        ))}
    </dl>
  );
}

/**
 * Tabelle: Zahlenspalten rechtsbündig mit gleich breiten Ziffern (Klasse „zahl“ an th und td), alle Zeilen gleich hoch.
 * `liste`: In der Werkstatt-App steht am Handy jede Zeile als Eintrag untereinander statt seitlich zu schieben
 * (globals.css), der erste Link öffnet die ganze Zeile. Dort fehlt der Tabellenkopf; was ohne ihn unklar wäre, bekommt
 * mit `vor` ein Wort davor.
 */
export function Tabelle({ kopf, liste, breiten, children }: { kopf: (string | { text: string; zahl?: boolean; vor?: string; klasse?: string })[]; liste?: boolean; /** Anteil je Spalte: Die Spalten stehen fest, statt je Reiter und Inhalt zu wandern; Zuviel wird gekürzt */ breiten?: number[]; children: React.ReactNode }) {
  const vor = Object.fromEntries(kopf.flatMap((k, i) => (typeof k === "object" && k.vor ? [[`--vor-${i + 1}`, `"${k.vor} "`]] : []))) as React.CSSProperties;
  return (
    <div className={`tabelle -mx-4 quer-scrollen md:-mx-5 ${liste ? "zeilenliste" : ""}`} style={liste ? vor : undefined}>
      <table className={`w-full min-w-[640px] border-collapse text-[0.9375rem] ${breiten ? "tabelle-fest" : ""}`}>
        <thead>
          <tr className="h-12 whitespace-nowrap border-b border-linie text-left text-sm text-grau">
            {kopf.map((k, i) => {
              const t = typeof k === "string" ? { text: k } : k;
              return (
                <th key={t.text} style={breiten ? { width: `${breiten[i]}%` } : undefined} className={`px-3 font-medium first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5 ${t.zahl ? "text-right" : ""} ${t.klasse ?? ""}`}>
                  {t.text}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&_td.zahl]:text-right [&_td.zahl]:tabular-nums [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_td]:h-14 [&_td]:border-b [&_td]:border-linie [&_td]:px-3 [&_td]:py-1 [&_tr:last-child_td]:border-b-0 md:[&_td:first-child]:pl-5 md:[&_td:last-child]:pr-5">
          {children}
        </tbody>
      </table>
    </div>
  );
}
