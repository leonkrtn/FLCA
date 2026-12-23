"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { anfrageSenden } from "@/app/(site)/termin/actions";
import { Haken } from "@/components/icons";
import { useAntwortInsBild } from "@/components/site/ins-bild";
import { ScheinUpload } from "@/components/site/schein-upload";
import { kontoFuerBuchung, type KontoFuerBuchung } from "@/lib/aktionen/konto";
import { FALLE, LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

type LeistungKurz = {
  id: string;
  slug: string;
  name: string;
  kurz: string;
  preis_cent: number | null;
  preis_ab: boolean;
  kategorie: string;
  /** Laufendes Angebot: preis_cent ist schon der Angebotspreis, listen_cent der durchgestrichene. */
  listen_cent: number | null;
  angebot: string | null;
};
/** slots: frei; anfragbar: belegt, aber anfragbar (Zusage oder Gegenvorschlag vom Betrieb) */
type Tag = { datum: string; slots: string[]; anfragbar?: string[] };

const KATEGORIEN: Record<string, string> = { reifen: "Reifen", service: "Service und Reparatur", schutz: "Rostschutz" };

const preisText = (cent: number | null, ab: boolean) =>
  cent === null ? "auf Anfrage" : `${ab ? "ab " : ""}${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(cent / 100)} €`;

/** Preis, bei einem Angebot mit dem alten Preis durchgestrichen davor. */
function Preis({ l }: { l: LeistungKurz }) {
  if (l.listen_cent === null || l.preis_cent === null || l.listen_cent === l.preis_cent) return <>{preisText(l.preis_cent, l.preis_ab)}</>;
  return (
    <>
      <span className="sr-only">statt </span>
      <s className="mr-1.5 font-normal opacity-60">{preisText(l.listen_cent, l.preis_ab)}</s>
      <span className="sr-only">jetzt </span>
      {preisText(l.preis_cent, l.preis_ab)}
    </>
  );
}

/** Summe der Preise. Fehlt bei einer Leistung der Preis oder ist er ein „ab“-Preis, ist die Summe ein Mindestpreis. */
const summenPreis = (l: LeistungKurz[]) => {
  const bekannt = l.filter((x) => x.preis_cent !== null);
  if (!bekannt.length) return "auf Anfrage";
  return preisText(
    bekannt.reduce((s, x) => s + (x.preis_cent ?? 0), 0),
    bekannt.length < l.length || l.some((x) => x.preis_ab),
  );
};

/** Wie MAX_LEISTUNGEN in src/lib/termine.ts (dort wird geprüft, hier nur die Auswahl begrenzt). */
const MAX_LEISTUNGEN = 8;

const heute = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const plusTage = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const wt = new Intl.DateTimeFormat("de-DE", { weekday: "short", timeZone: "UTC" });
const tm = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const lang = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const alsDatum = (d: string) => new Date(`${d}T12:00:00Z`);

function Schritt({ nummer, titel, aktiv, children, id }: { nummer: number; titel: string; aktiv: boolean; children: React.ReactNode; id: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-titel`} className={`scroll-mt-20 border-t-2 pt-5 transition-colors ${aktiv ? "border-grau-hell" : "border-linie"}`}>
      <h2 id={`${id}-titel`} className="mb-5 flex items-baseline gap-3">
        <span className="zahlen text-sm text-grau">0{nummer}</span>
        <span className={`schmal text-2xl ${aktiv ? "" : "text-grau"}`}>{titel}</span>
      </h2>
      {children}
    </section>
  );
}

export function Buchung({
  leistungen,
  vorauswahl,
  telefon,
  scheinPflicht,
  mehrkostenHinweis,
  kontoAktiv,
}: {
  leistungen: LeistungKurz[];
  vorauswahl: string | null;
  telefon: string;
  scheinPflicht: boolean;
  mehrkostenHinweis: string;
  kontoAktiv: boolean;
}) {
  // undefined = wird noch geladen, null = nicht angemeldet
  const [konto, setKonto] = useState<KontoFuerBuchung | undefined>(kontoAktiv ? undefined : null);
  const [fahrzeugId, setFahrzeugId] = useState("");
  const [ids, setIds] = useState<string[]>(vorauswahl ? [vorauswahl] : []);
  // Mit Vorauswahl (Link von der Startseite) ist die Liste zugeklappt, damit es am Telefon direkt mit dem Tag weitergeht.
  // Weitere Leistungen kommen über „ändern oder hinzufügen“ dazu.
  const [listeOffen, setListeOffen] = useState(!vorauswahl);
  const [tage, setTage] = useState<Tag[]>([]);
  const [laedt, setLaedt] = useState(false);
  const [ladeFehler, setLadeFehler] = useState("");
  const [datum, setDatum] = useState<string | null>(null);
  const [uhrzeit, setUhrzeit] = useState<string | null>(null);
  const [zustand, aktion, sendet] = useActionState(abgesichert(anfrageSenden), LEER);
  useAntwortInsBild(zustand.status === "ok", sendet, "anfrage-da");
  const start = useRef(0);
  // Jede Änderung der Auswahl lädt neu; ältere Antworten, die später ankommen, werden verworfen.
  const anfrage = useRef(0);
  const gewaehlt = leistungen.filter((l) => ids.includes(l.id));
  const namen = gewaehlt.map((l) => l.name).join(", ");

  useEffect(() => {
    start.current = Date.now();
    // Angemeldet im Kundenkonto: Angaben und Fahrzeuge vorausfüllen (die Seite selbst bleibt für alle gleich)
    if (kontoAktiv)
      kontoFuerBuchung()
        .then((k) => {
          setKonto(k);
          if (k?.fahrzeuge.length) setFahrzeugId(k.fahrzeuge[0].id);
        })
        .catch(() => setKonto(null));
  }, [kontoAktiv]);
  const kontoFahrzeug = konto?.fahrzeuge.find((f) => f.id === fahrzeugId) ?? null;
  // Bestandskunde = angemeldet mit einem Fahrzeug, dessen Daten wir schon haben
  const scheinNoetig = scheinPflicht && !kontoFahrzeug?.vollstaendig;
  const mitFestpreis = gewaehlt.some((l) => l.preis_cent !== null && !l.preis_ab);

  async function laden(auswahl: string[], von: string, anhaengen: boolean) {
    const nummer = ++anfrage.current;
    setLaedt(true);
    setLadeFehler("");
    try {
      const res = await fetch(`/api/termine/frei?leistung=${auswahl.join(",")}&von=${von}&tage=14`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as { tage: Tag[] };
      if (nummer !== anfrage.current) return;
      setTage((alt) => (anhaengen ? [...alt, ...json.tage] : json.tage));
      if (!anhaengen) {
        const erster = json.tage.find((t) => t.slots.length) ?? json.tage.find((t) => t.anfragbar?.length);
        setDatum(erster?.datum ?? null);
      }
    } catch {
      if (nummer === anfrage.current) setLadeFehler("Die freien Termine konnten nicht geladen werden. Bitte die Seite neu laden oder anrufen.");
    } finally {
      if (nummer === anfrage.current) setLaedt(false);
    }
  }

  /** Neue Auswahl: Die Dauer ändert sich, also gelten die bisherigen Zeiten nicht mehr. */
  function auswahlSetzen(neu: string[]) {
    setIds(neu);
    setTage([]);
    setDatum(null);
    setUhrzeit(null);
    if (neu.length) void laden(neu, heute(), false);
    else {
      anfrage.current++;
      setLaedt(false);
      setLadeFehler("");
    }
  }

  function umschalten(id: string) {
    auswahlSetzen(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  }

  function weiter() {
    setListeOffen(false);
    requestAnimationFrame(() => document.getElementById("schritt-termin")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  // Vorauswahl aus dem Link (/termin?leistung=radwechsel): Zeiten nach dem ersten Rendern laden.
  useEffect(() => {
    if (vorauswahl) void Promise.resolve().then(() => laden([vorauswahl], heute(), false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gruppen = useMemo(
    () =>
      Object.entries(KATEGORIEN)
        .map(([k, name]) => ({ name, eintraege: leistungen.filter((l) => l.kategorie === k) }))
        .filter((g) => g.eintraege.length),
    [leistungen],
  );
  const tag = tage.find((t) => t.datum === datum);
  // Freie und belegte Zeiten in einer Reihe; belegte sind gestrichelt und trotzdem wählbar
  const zeiten = tag ? [...tag.slots.map((z) => ({ z, frei: true })), ...(tag.anfragbar ?? []).map((z) => ({ z, frei: false }))].sort((a, b) => a.z.localeCompare(b.z)) : [];
  const gewaehltEng = Boolean(tag && uhrzeit && !tag.slots.includes(uhrzeit));

  if (zustand.status === "ok" && zustand.daten) {
    const d = zustand.daten as { token: string; leistung: string; wann: string; email: string; frei?: boolean };
    return (
      <div id="anfrage-da" className="max-w-xl" role="status">
        <div className="mb-6 flex size-14 items-center justify-center rounded-full bg-white/10 text-tinte ring-1 ring-linie">
          <Haken className="size-7" />
        </div>
        <h2 className="schmal mb-3 text-3xl">Anfrage ist da.</h2>
        <p className="mb-6 text-lg">
          {d.leistung} am {d.wann}.{" "}
          {d.frei === false
            ? "Zu dieser Zeit ist es bei uns eng. Wir melden uns per E-Mail mit einer Zusage oder einem anderen Vorschlag an "
            : "Wir halten den Termin für Sie frei und bestätigen ihn per E-Mail an "}
          <span className="font-semibold">{d.email}</span>.
        </p>
        <p className="mb-8 text-grau">Keine Mail bekommen? Schauen Sie im Spam-Ordner nach oder rufen Sie uns an: {telefon}.</p>
        <Link href={`/t/${d.token}`} className="knopf knopf-dunkel">
          Anfrage ansehen
        </Link>
      </div>
    );
  }

  const fehler = zustand.fehler ?? {};
  const wert = (n: string) => zustand.werte?.[n] ?? "";

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="space-y-12 lg:col-span-8">
        <Schritt nummer={1} titel="Leistungen" aktiv={!gewaehlt.length || listeOffen} id="schritt-leistung">
          {gewaehlt.length && !listeOffen ? (
            <div className="flex min-h-16 items-center justify-between gap-4 rounded-md bg-flaeche px-4 py-3 ring-1 ring-tinte/40">
              <span className="min-w-0">
                <span className="font-semibold">{namen}</span>
                <span className="zahlen block text-sm text-grau">{summenPreis(gewaehlt)}</span>
              </span>
              <button type="button" onClick={() => setListeOffen(true)} className="knopf knopf-rahmen knopf-klein shrink-0">
                {gewaehlt.length < MAX_LEISTUNGEN ? "ändern oder hinzufügen" : "ändern"}
              </button>
            </div>
          ) : (
          <>
          <p className="mb-5 text-grau">Mehreres auf einmal? Wählen Sie alles, was gemacht werden soll. Wir erledigen es in einem Termin nacheinander.</p>
          <div className="grid gap-8 md:grid-cols-2">
            {gruppen.map((g) => (
              <fieldset key={g.name}>
                <legend className="mb-2 text-sm font-semibold text-grau">{g.name}</legend>
                <div className="grid gap-2">
                  {g.eintraege.map((l) => {
                    const an = ids.includes(l.id);
                    const voll = !an && ids.length >= MAX_LEISTUNGEN;
                    return (
                      <label
                        key={l.id}
                        className={`flex min-h-16 items-center gap-3 rounded-md px-4 py-3 ring-1 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tinte ${
                          an ? "bg-white/[0.08] ring-grau" : voll ? "cursor-not-allowed bg-flaeche opacity-50 ring-linie" : "cursor-pointer bg-flaeche ring-linie hover:ring-grau-hell"
                        }`}
                      >
                        <input type="checkbox" name="leistung-wahl" value={l.id} checked={an} disabled={voll} onChange={() => umschalten(l.id)} className="sr-only" />
                        <span
                          aria-hidden
                          className={`flex size-5 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${an ? "border-tinte bg-tinte text-boden" : "border-grau"}`}
                        >
                          {an ? <Haken className="size-3.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold">{l.name}</span>
                          {l.angebot ? <span className="zahlen block text-sm font-semibold text-tinte">{l.angebot}</span> : null}
                        </span>
                        <span className={`zahlen shrink-0 text-right ${l.preis_cent === null ? `text-sm ${an ? "opacity-70" : "text-grau"}` : "font-semibold"}`}>
                          <Preis l={l} />
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
          {gewaehlt.length ? (
            <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md bg-flaeche px-4 py-3 ring-1 ring-grau md:bottom-4">
              <span className="min-w-0 text-sm">
                <span className="font-semibold">
                  {gewaehlt.length} {gewaehlt.length === 1 ? "Leistung" : "Leistungen"}
                </span>
                <span className="text-grau">
                  {" "}
                  · <span className="zahlen">{summenPreis(gewaehlt)}</span>
                </span>
              </span>
              <button type="button" onClick={weiter} className="knopf knopf-dunkel knopf-klein shrink-0">
                Weiter zu den Zeiten
              </button>
            </div>
          ) : null}
          </>
          )}
        </Schritt>

        {/* Die Uhrzeit ist die Abgabe des Autos. Eine Dauer steht bewusst nirgends: Wann es fertig ist, sagen wir. */}
        <Schritt nummer={2} titel="Abgabe: Tag und Uhrzeit" aktiv={gewaehlt.length > 0 && !uhrzeit} id="schritt-termin">
          {!gewaehlt.length ? (
            <p className="text-grau">Wählen Sie zuerst eine Leistung, dann zeigen wir die freien Zeiten.</p>
          ) : (
            <div aria-busy={laedt}>
              {ladeFehler ? <p className="mb-4 text-fehler">{ladeFehler}</p> : null}
              <div className="-mx-4 flex snap-x gap-2 quer-scrollen px-4 pb-3 [scrollbar-width:thin] md:mx-0 md:px-0" role="listbox" aria-label="Tag wählen">
                {tage.map((t) => {
                  const frei = t.slots.length;
                  const moeglich = frei + (t.anfragbar?.length ?? 0);
                  const gewaehlt = t.datum === datum;
                  return (
                    <button
                      key={t.datum}
                      type="button"
                      role="option"
                      aria-selected={gewaehlt}
                      disabled={!moeglich}
                      onClick={() => {
                        setDatum(t.datum);
                        setUhrzeit(null);
                      }}
                      className={`flex w-[4.5rem] shrink-0 snap-start flex-col items-center gap-0.5 rounded-md border py-2.5 transition-colors ${
                        gewaehlt ? "border-grau bg-white/[0.08]" : frei ? "border-linie bg-flaeche hover:border-tinte" : moeglich ? "border-dashed border-linie hover:border-tinte" : "border-transparent text-grau-hell"
                      }`}
                    >
                      <span className="text-xs uppercase">{wt.format(alsDatum(t.datum)).replace(".", "")}</span>
                      <span className="zahlen font-medium">{tm.format(alsDatum(t.datum))}</span>
                      <span className={`text-[11px] ${"text-grau"}`}>{frei ? `${frei} frei` : moeglich ? "auf Anfrage" : "zu"}</span>
                    </button>
                  );
                })}
                {/* Beim Laden stehen Platzhalter in Größe der Tageskacheln da, damit nichts springt. */}
                {laedt
                  ? Array.from({ length: tage.length ? 3 : 7 }, (_, i) => <div key={i} className="skelett h-[4.75rem] w-[4.5rem] shrink-0 rounded-md" aria-hidden />)
                  : null}
                {tage.length && !laedt ? (
                  <button
                    type="button"
                    onClick={() => ids.length && laden(ids, plusTage(tage.at(-1)!.datum, 1), true)}
                    disabled={laedt}
                    className="w-[4.5rem] shrink-0 rounded-md border border-dashed border-linie text-sm text-grau hover:border-tinte hover:text-tinte"
                  >
                    weitere Tage
                  </button>
                ) : null}
              </div>

              {tag ? (
                <div className="mt-6">
                  <p className="mb-3 font-semibold">{lang.format(alsDatum(tag.datum))}</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="listbox" aria-label="Uhrzeit wählen">
                    {zeiten.map(({ z: s, frei }) => (
                      <button
                        key={s}
                        type="button"
                        role="option"
                        aria-selected={s === uhrzeit}
                        aria-label={frei ? `${s} Uhr, frei` : `${s} Uhr, belegt, Anfrage möglich`}
                        onClick={() => {
                          setUhrzeit(s);
                          requestAnimationFrame(() => document.getElementById("schritt-daten")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                        }}
                        className={`zahlen min-h-12 rounded-md border transition-colors ${
                          s === uhrzeit ? "border-grau bg-white/[0.08]" : frei ? "border-linie bg-flaeche hover:border-tinte" : "border-dashed border-linie text-grau hover:border-tinte hover:text-tinte"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  {tag.anfragbar?.length ? (
                    <p className="mt-3 text-sm text-grau">
                      Gestrichelte Zeiten sind eigentlich schon belegt. Sie können sie trotzdem anfragen: Wir sagen zu oder schlagen Ihnen eine andere Zeit vor.
                    </p>
                  ) : null}
                </div>
              ) : laedt && !tage.length ? (
                <div className="mt-6" aria-hidden>
                  <div className="skelett mb-3 h-5 w-48" />
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {Array.from({ length: 8 }, (_, i) => (
                      <div key={i} className="skelett min-h-12 rounded-md" />
                    ))}
                  </div>
                </div>
              ) : !laedt && !tage.length && !ladeFehler ? (
                <p className="text-grau">
                  Gerade können wir keine freien Zeiten anzeigen. Rufen Sie uns an: {telefon}
                </p>
              ) : !laedt && tage.length && !tage.some((t) => t.slots.length || t.anfragbar?.length) ? (
                <p className="mt-4 text-grau">
                  In diesem Zeitraum ist nichts mehr frei.{" "}
                  {gewaehlt.length > 1 ? "Mehrere Leistungen brauchen zusammen länger, vielleicht passt es mit weniger auf einmal. " : ""}
                  Tippen Sie auf „weitere Tage“ oder rufen Sie an: {telefon}
                </p>
              ) : null}
              {fehler.zeit ? (
                <p className="mt-4 font-semibold text-fehler">
                  {fehler.zeit}{" "}
                  <button type="button" onClick={() => auswahlSetzen(ids)} className="underline">
                    Freie Zeiten neu laden
                  </button>
                </p>
              ) : null}
            </div>
          )}
        </Schritt>

        <Schritt nummer={3} titel="Ihre Angaben" aktiv={Boolean(uhrzeit)} id="schritt-daten">
          <form
            action={(formData) => {
              formData.set("t", String(Math.round((Date.now() - start.current) / 1000)));
              aktion(formData);
            }}
            key={`${zustand.versuch ?? 0}-${konto ? "konto" : "gast"}`}
            className="grid gap-5 sm:grid-cols-2"
            noValidate
          >
            {konto ? (
              <p className="text-sm text-grau sm:col-span-2">
                Angemeldet als <span className="font-semibold text-tinte">{konto.name || konto.email}</span>.{" "}
                <Link href="/konto" className="underline">
                  Zum Kundenkonto
                </Link>
              </p>
            ) : konto === null && kontoAktiv ? (
              <p className="text-sm text-grau sm:col-span-2">
                Schon Kunde bei uns?{" "}
                <Link href="/konto/anmelden?weiter=/termin" className="underline">
                  Im Kundenkonto anmelden
                </Link>
                : Ihre Angaben sind dann ausgefüllt, und für ein Fahrzeug, das wir kennen, brauchen wir keinen Fahrzeugschein.
              </p>
            ) : null}
            <input type="hidden" name="fahrzeug_id" value={kontoFahrzeug?.id ?? ""} />
            {kontoFahrzeug ? <input type="hidden" name="kennzeichen" value={kontoFahrzeug.kennzeichen} /> : null}
            {ids.map((id) => (
              <input key={id} type="hidden" name="leistung" value={id} />
            ))}
            <input type="hidden" name="datum" value={datum ?? ""} />
            <input type="hidden" name="uhrzeit" value={uhrzeit ?? ""} />
            <div className="absolute -left-[9999px]" aria-hidden>
              <label>
                Bitte leer lassen <input type="text" name={FALLE} tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            {(
              [
                ["name", "Name", "text", "name", ""],
                ["telefon", "Telefon", "tel", "tel", ""],
                ["email", "E-Mail", "email", "email", "Dorthin schicken wir die Bestätigung."],
                ["kennzeichen", "Kennzeichen", "text", "off", "z. B. OF-AB 123"],
              ] as const
            )
              .filter(([name]) => !(name === "kennzeichen" && kontoFahrzeug))
              .map(([name, label, typ, auto, hilfe]) => (
              <div key={name}>
                <label htmlFor={name} className="label">
                  {label}
                </label>
                <input
                  id={name}
                  name={name}
                  type={typ}
                  autoComplete={auto}
                  defaultValue={wert(name) || (name === "name" ? konto?.name : name === "telefon" ? konto?.telefon : name === "email" ? konto?.email : "") || ""}
                  required
                  aria-invalid={fehler[name] ? true : undefined}
                  aria-describedby={`${name}-hinweis`}
                  className={`feld ${name === "kennzeichen" ? "uppercase" : ""}`}
                  autoCapitalize={name === "kennzeichen" ? "characters" : undefined}
                  inputMode={typ === "tel" ? "tel" : typ === "email" ? "email" : undefined}
                />
                <p id={`${name}-hinweis`} className={`mt-1 text-sm ${fehler[name] ? "text-fehler" : "text-grau"}`}>
                  {fehler[name] ?? hilfe}
                </p>
              </div>
            ))}
            {konto?.fahrzeuge.length ? (
              <fieldset className="sm:col-span-2">
                <legend className="label">Ihr Fahrzeug</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[...konto.fahrzeuge, { id: "", kennzeichen: "", marke_modell: "", vollstaendig: false }].map((f) => (
                    <label
                      key={f.id || "neu"}
                      className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-md px-4 py-2 ring-1 ${fahrzeugId === f.id ? "bg-white/[0.08] ring-grau" : "bg-flaeche ring-linie hover:ring-grau-hell"}`}
                    >
                      <input type="radio" name="fahrzeug-wahl" checked={fahrzeugId === f.id} onChange={() => setFahrzeugId(f.id)} className="accent-tinte" />
                      <span className="min-w-0">
                        <span className="zahlen block font-semibold">{f.id ? f.kennzeichen : "Anderes Fahrzeug"}</span>
                        {f.marke_modell ? <span className="block text-sm text-grau">{f.marke_modell}</span> : null}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            {!kontoFahrzeug ? (
              <div className="sm:col-span-2">
                <label htmlFor="fahrzeug" className="label">
                  Fahrzeug <span className="font-normal text-grau">(optional)</span>
                </label>
                <input id="fahrzeug" name="fahrzeug" defaultValue={wert("fahrzeug")} placeholder="z. B. VW Golf 7, Diesel" className="feld" />
              </div>
            ) : null}
            {scheinNoetig ? (
              <div className="sm:col-span-2">
                <ScheinUpload fehler={fehler.schein} vorher={wert("schein")} />
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <label htmlFor="notiz" className="label">
                Was sollen wir wissen? <span className="font-normal text-grau">(optional)</span>
              </label>
              <textarea id="notiz" name="notiz" defaultValue={wert("notiz")} rows={3} className="feld" placeholder="z. B. Räder sind bei Ihnen eingelagert, Geräusch beim Bremsen …" />
            </div>
            {zustand.status === "fehler" && zustand.meldung && !fehler.zeit ? <p className="font-semibold text-fehler sm:col-span-2">{zustand.meldung}</p> : null}
            <div className="sm:col-span-2">
              <button type="submit" disabled={!uhrzeit || sendet} className="knopf knopf-rot w-full sm:w-auto sm:min-w-64">
                {sendet ? "Wird gesendet …" : uhrzeit ? "Termin anfragen" : "Bitte zuerst eine Uhrzeit wählen"}
              </button>
              {mitFestpreis && mehrkostenHinweis ? <p className="mt-3 max-w-xl text-sm">{mehrkostenHinweis}</p> : null}
              {gewaehltEng ? (
                <p className="mt-3 max-w-xl text-sm">Die gewählte Zeit ist eigentlich belegt. Wir melden uns mit einer Zusage oder einem anderen Vorschlag.</p>
              ) : null}
              {/* Reservierung statt Vertrag (AGB § 2): Erst der Werkstattauftrag verpflichtet, deshalb kein Widerrufsrecht hier. */}
              <p className="mt-3 max-w-xl text-sm text-grau">
                Die Anfrage ist eine unverbindliche Reservierung und kostet nichts. Den Auftrag erteilen Sie erst, wenn wir die Arbeiten mit Ihnen besprochen haben; dafür gelten unsere{" "}
                <Link href="/agb" className="underline">
                  AGB
                </Link>
                . Ihre Angaben speichern wir in unserer Kundenverwaltung und verwenden sie für Termin, Auftrag und Rechnung; Werbung bekommen Sie nur mit Ihrer Einwilligung. Mehr dazu in der{" "}
                <Link href="/datenschutz" className="underline">
                  Datenschutzerklärung
                </Link>
                .
              </p>
            </div>
          </form>
        </Schritt>
      </div>

      <aside className="hidden lg:col-span-4 lg:block">
        <div className="sticky top-24 rounded-lg bg-flaeche p-6 ring-1 ring-linie">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.12em] text-grau">Ihre Anfrage</p>
          <dl className="space-y-4">
            <div>
              <dt className="text-sm text-grau">{gewaehlt.length > 1 ? "Leistungen" : "Leistung"}</dt>
              {gewaehlt.length ? (
                <dd>
                  <ul className="space-y-1">
                    {gewaehlt.map((l) => (
                      <li key={l.id} className="flex justify-between gap-3">
                        <span className="font-semibold">{l.name}</span>
                        <span className={`zahlen shrink-0 ${l.preis_cent === null ? "text-sm text-grau" : ""}`}>
                          <Preis l={l} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </dd>
              ) : (
                <dd className="font-semibold">–</dd>
              )}
            </div>
            {gewaehlt.length > 1 ? (
              <div>
                <dt className="text-sm text-grau">Zusammen</dt>
                <dd className="zahlen">
                  {summenPreis(gewaehlt)}
                </dd>
              </div>
            ) : null}
            {mitFestpreis && mehrkostenHinweis ? (
              <div>
                <dt className="sr-only">Hinweis zum Preis</dt>
                <dd className="text-sm text-grau">{mehrkostenHinweis}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-sm text-grau">Abgabe</dt>
              <dd className="zahlen">{datum && uhrzeit ? `${tm.format(alsDatum(datum))} · ${uhrzeit} Uhr` : "–"}</dd>
            </div>
          </dl>
        </div>
      </aside>

      {/* Telefon: Zusammenfassung über der festen Leiste, sobald eine Zeit gewählt ist */}
      {gewaehlt.length && uhrzeit ? (
        <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex gap-2 border-t border-linie bg-flaeche px-4 py-2 text-sm md:hidden">
          <span className="min-w-0 truncate font-semibold">{namen}</span>
          <span className="zahlen shrink-0 text-grau">
            {tm.format(alsDatum(datum!))} · {uhrzeit}
          </span>
        </div>
      ) : null}
    </div>
  );
}
