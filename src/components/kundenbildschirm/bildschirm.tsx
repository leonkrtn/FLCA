"use client";

import { Gleiter } from "@/components/bewegung";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { UnterschriftFeld } from "@/components/admin/unterschrift";
import { Logo } from "@/components/logo";
import { bildschirmGeschicktVerwerfen, bildschirmSpeichern, bildschirmStand, bildschirmSuchen, bildschirmUnterschreiben } from "@/lib/aktionen/kundenbildschirm";
import { euro } from "@/lib/format";
import { type Ergebnis, LEER } from "@/lib/forms";
import type { BildschirmAuftrag, BildschirmKunde } from "@/lib/kundenbildschirm/daten";
import { type Sprache, SPRACHEN, type TextSchluessel, tx } from "@/lib/kundenbildschirm/texte";

type Schritt = "start" | "suche" | "auswahl" | "daten" | "auftrag" | "fertig";

type Props = { schluessel: string; firma: string; datenschutz: string; agb: string };

/** Wie oft der Bildschirm nachfragt, ob das Büro einen Auftrag geschickt hat. */
const ABFRAGE_MS = 4000;

/**
 * Der Kundenbildschirm: ein Rechner im Büro, zum Kunden gedreht, mit Tastatur und Maus. Bewusst ein einziger
 * Ablauf ohne Navigation: Start → neu oder suchen → Daten → (Auftrag unterschreiben) → Danke. Zurück an den
 * Anfang geht es nur über „Neu beginnen“, damit ein Kunde, der kurz wegschaut, nichts verliert.
 * „Neu beginnen“ baut alles neu auf (key), so bleibt von einem Kunden nichts für den nächsten stehen.
 */
export function Kundenbildschirm(props: Props) {
  const [durchlauf, setDurchlauf] = useState(0);
  const [sprache, setSprache] = useState<Sprache>("de");
  return <Ablauf key={durchlauf} {...props} sprache={sprache} setSprache={setSprache} neu={() => setDurchlauf((n) => n + 1)} />;
}

function Ablauf({ schluessel, firma, datenschutz, agb, sprache, setSprache, neu }: Props & { sprache: Sprache; setSprache: (s: Sprache) => void; neu: () => void }) {
  const t = (s: TextSchluessel) => tx(sprache, s);
  const [schritt, setSchritt] = useState<Schritt>("start");
  const [treffer, setTreffer] = useState<BildschirmKunde[]>([]);
  const [kunde, setKunde] = useState<BildschirmKunde | null>(null);
  const [kundeId, setKundeId] = useState<string | null>(null);
  const [auftraege, setAuftraege] = useState<BildschirmAuftrag[]>([]);
  const [vomBuero, setVomBuero] = useState<BildschirmAuftrag | null>(null);
  const [gueltig, setGueltig] = useState(true);
  const [text, setText] = useState<"datenschutz" | "agb" | null>(null);
  const [meldung, setMeldung] = useState("");
  // Ohne Unterschrift beendete Aufträge vom Büro: nicht wieder öffnen, auch wenn eine laufende Abfrage sie noch liefert
  const verworfen = useRef(new Set<string>());

  // Läuft der Kunde gerade nicht durch ein Formular, öffnet ein geschickter Auftrag sich von selbst; sonst Hinweis.
  const ruhig = schritt === "start" || schritt === "fertig";
  const geschicktOffen = auftraege[0]?.terminId === vomBuero?.terminId;
  // Die Abfrage läuft im Takt und braucht den aktuellen Stand, ohne bei jedem Schritt neu zu starten
  const ruhigRef = useRef(ruhig);
  useEffect(() => {
    ruhigRef.current = ruhig;
  });

  function geschicktOeffnen(a: BildschirmAuftrag) {
    setAuftraege([a]);
    setMeldung("");
    setSchritt("auftrag");
  }

  useEffect(() => {
    let aus = false;
    const fragen = async () => {
      const stand = await bildschirmStand(schluessel).catch(() => null);
      if (aus || !stand) return;
      setGueltig(stand.gueltig);
      const a = stand.auftrag && !verworfen.current.has(stand.auftrag.terminId) ? stand.auftrag : null;
      setVomBuero(a);
      if (a && ruhigRef.current) {
        ruhigRef.current = false;
        setAuftraege([a]);
        setMeldung("");
        setSchritt("auftrag");
      }
    };
    fragen();
    const takt = window.setInterval(fragen, ABFRAGE_MS);
    return () => {
      aus = true;
      window.clearInterval(takt);
    };
  }, [schluessel]);

  function auftragFertig(unterschrieben: boolean) {
    const aktuell = auftraege[0];
    if (!unterschrieben && aktuell && aktuell.terminId === vomBuero?.terminId) {
      verworfen.current.add(aktuell.terminId);
      setVomBuero(null);
      void bildschirmGeschicktVerwerfen(schluessel);
    }
    if (unterschrieben && aktuell?.terminId === vomBuero?.terminId) setVomBuero(null);
    const rest = auftraege.slice(1);
    setAuftraege(rest);
    if (!rest.length) setSchritt("fertig");
  }

  if (!gueltig) {
    return (
      <Rahmen firma={firma} sprache={sprache} setSprache={setSprache} titel={firma}>
        <p role="alert" className="hinweis hinweis-rot text-lg font-semibold">{t("fehlerGeraet")}</p>
      </Rahmen>
    );
  }

  const ansage: [React.ReactNode, string?] =
    schritt === "suche"
      ? [t("bekannt"), t("bekanntUnter")]
      : schritt === "auswahl"
        ? [t("bekannt"), t("mehrereGefunden")]
        : schritt === "daten"
          ? kunde
            ? [`${t("willkommen")}, ${kunde.maske?.name ?? kunde.name}`, kunde.maske ? t("verdecktHinweis") : undefined]
            : [t("neuUnter"), t("einleitung")]
          : schritt === "auftrag" && auftraege[0]
            ? [<>{t("auftragTitel")} <span className="whitespace-nowrap">{auftraege[0].nummer}</span></>, t("auftragEinleitung")]
            : schritt === "fertig"
              ? [t("fertigTitel"), t("fertigText")]
              : [t("willkommen"), t("einleitung")];

  return (
    <Rahmen firma={firma} sprache={sprache} setSprache={setSprache} neu={schritt === "start" || schritt === "fertig" ? undefined : neu} titel={ansage[0]} text={ansage[1]}>
      {vomBuero && !ruhig && !geschicktOffen ? (
        <div className="hinweis mb-6 flex flex-wrap items-center justify-between gap-3 text-lg">
          <p className="font-semibold">{t("vomBuero")}</p>
          <button type="button" onClick={() => geschicktOeffnen(vomBuero)} className="knopf knopf-dunkel">
            {t("oeffnen")}
          </button>
        </div>
      ) : null}

      {schritt === "start" ? (
        <Start t={t} weiter={(s) => setSchritt(s)} />
      ) : schritt === "suche" || schritt === "auswahl" ? (
        <Suche
          schluessel={schluessel}
          sprache={sprache}
          t={t}
          treffer={schritt === "auswahl" ? treffer : []}
          gefunden={(liste) => {
            if (liste.length === 1) {
              setKunde(liste[0]);
              setSchritt("daten");
            } else {
              setTreffer(liste);
              setSchritt("auswahl");
            }
          }}
          gewaehlt={(k) => {
            setKunde(k);
            setSchritt("daten");
          }}
        />
      ) : schritt === "daten" ? (
        <Daten
          schluessel={schluessel}
          sprache={sprache}
          t={t}
          kunde={kunde}
          zeigeText={setText}
          gespeichert={(id, liste) => {
            setKundeId(id);
            setMeldung(t("gespeichert"));
            setAuftraege(liste);
            setSchritt(liste.length ? "auftrag" : "fertig");
          }}
        />
      ) : schritt === "auftrag" && auftraege[0] ? (
        <>
          {meldung ? <p role="status" className="hinweis hinweis-ok mb-6 text-lg font-semibold">{meldung}</p> : null}
          <AuftragUnterschreiben
            key={auftraege[0].terminId}
            schluessel={schluessel}
            sprache={sprache}
            t={t}
            auftrag={auftraege[0]}
            kundeId={kundeId}
            weitere={auftraege.length > 1}
            zeigeText={setText}
            fertig={auftragFertig}
          />
        </>
      ) : (
        <Fertig t={t} neu={neu} />
      )}

      {text ? <Rechtstext titel={text === "agb" ? t("agbTitel") : t("datenschutzTitel")} html={text === "agb" ? agb : datenschutz} schliessen={() => setText(null)} t={t} /> : null}
    </Rahmen>
  );
}

/**
 * Links die schwarze Tafel mit Logo, Sprache und der Ansage, worum es gerade geht, rechts die helle Fläche, auf der man
 * tippt. Die Tafel bleibt beim Scrollen stehen, so weiß der Kunde auch am Ende eines langen Formulars, wo er ist. Auf
 * schmalen Bildschirmen (Tablet hochkant) liegt sie oben.
 */
function Rahmen({
  firma,
  sprache,
  setSprache,
  neu,
  titel,
  text,
  children,
}: {
  firma: string;
  sprache: Sprache;
  setSprache: (s: Sprache) => void;
  neu?: () => void;
  titel: React.ReactNode;
  text?: string;
  children: React.ReactNode;
}) {
  const t = (s: TextSchluessel) => tx(sprache, s);
  return (
    <div className="grid min-h-dvh grid-rows-[auto_minmax(0,1fr)] bg-graphit text-lg text-tinte [--knopf-h:3.5rem] lg:grid-cols-[minmax(20rem,38%)_minmax(0,1fr)] lg:grid-rows-1">
      <header className="kopf-dunkel flex flex-col gap-8 px-8 py-8 lg:sticky lg:top-0 lg:h-dvh lg:px-12 lg:py-12">
        <div className="flex items-center justify-between gap-6 lg:flex-col lg:items-start">
          <Logo className="h-16 w-auto lg:h-20" titel={firma} />
          <Gleiter als="div" role="group" aria-label="Sprache / Language" className="grid grid-cols-2 gap-1 rounded bg-boden p-1">
            {SPRACHEN.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSprache(s)}
                aria-pressed={sprache === s}
                className="gleit-teil h-11 w-24 rounded-sm text-base font-semibold"
              >
                {SPRACH_NAMEN[s]}
              </button>
            ))}
          </Gleiter>
        </div>
        <div className="lg:mt-auto">
          <h1 className="schmal text-balance break-words text-4xl xl:text-5xl">{titel}</h1>
          {text ? <p className="mt-3 max-w-md text-grau">{text}</p> : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Immer da, auch wenn es nichts neu zu beginnen gibt: sonst springt die Ansage darüber nach unten */}
          <button type="button" onClick={neu} disabled={!neu} className={`knopf knopf-rahmen ${neu ? "" : "max-lg:hidden lg:invisible"}`}>
            {t("neuBeginnen")}
          </button>
          <div className="ml-auto flex gap-4 text-sm text-grau-hell">
            <button
              type="button"
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
              className="py-2 hover:text-tinte"
            >
              {t("vollbild")}
            </button>
            <Link href="/admin/kundenbildschirm" className="py-2 hover:text-tinte">
              {t("beenden")}
            </Link>
          </div>
        </div>
      </header>
      <main className="grid min-w-0 items-center rounded-t-[2rem] bg-boden px-6 py-10 md:px-10 lg:rounded-l-[2rem] lg:rounded-tr-none">
        <div className="mx-auto w-full max-w-2xl">{children}</div>
      </main>
    </div>
  );
}

const SPRACH_NAMEN: Record<Sprache, string> = { de: "Deutsch", en: "English" };

function Start({ t, weiter }: { t: (s: TextSchluessel) => string; weiter: (s: Schritt) => void }) {
  return (
    <div className="grid auto-rows-fr gap-4">
      <Wahl titel={t("neu")} unter={t("neuUnter")} onClick={() => weiter("daten")} autoFocus haupt />
      <Wahl titel={t("bekannt")} unter={t("bekanntUnter")} onClick={() => weiter("suche")} />
    </div>
  );
}

function Wahl({ titel, unter, onClick, autoFocus, haupt = false }: { titel: string; unter: string; onClick: () => void; autoFocus?: boolean; haupt?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      autoFocus={autoFocus}
      className={`grid min-h-56 content-end gap-1 rounded-xl p-8 text-left transition-colors ${haupt ? "bg-rot text-hell hover:bg-rot-dunkel" : "bg-flaeche hover:bg-papier"}`}
    >
      <span className="schmal text-3xl">{titel}</span>
      <span className={haupt ? "" : "text-grau"}>{unter}</span>
    </button>
  );
}

function Suche({
  schluessel,
  sprache,
  t,
  treffer,
  gefunden,
  gewaehlt,
}: {
  schluessel: string;
  sprache: Sprache;
  t: (s: TextSchluessel) => string;
  treffer: BildschirmKunde[];
  gefunden: (k: BildschirmKunde[]) => void;
  gewaehlt: (k: BildschirmKunde) => void;
}) {
  const [zustand, aktion] = useActionState(async (v: Ergebnis, fd: FormData) => {
    const e = await bildschirmSuchen(schluessel, v, fd);
    if (e.status === "ok") gefunden((e.daten?.kunden as BildschirmKunde[]) ?? []);
    return e;
  }, LEER);

  if (treffer.length) {
    return (
      <div className="grid auto-rows-fr gap-2">
        {treffer.map((k, i) => (
          <button key={k.id} type="button" autoFocus={i === 0} onClick={() => gewaehlt(k)} className="rounded-lg bg-flaeche px-6 py-4 text-left hover:bg-papier">
            <span className="block font-semibold">{k.maske?.name ?? k.name}</span>
            <span className="block text-base text-grau">{[k.maske?.firma ?? k.firma, k.ort, k.fahrzeuge.map((f) => f.kennzeichen).join(", ")].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <form action={aktion} className="grid gap-4">
      <input type="hidden" name="sprache" value={sprache} />
      <label className="block">
        <span className="label">{t("suchFeld")}</span>
        <input name="q" required autoFocus autoComplete="off" spellCheck={false} placeholder={t("suchBeispiel")} className="feld h-16 text-xl" defaultValue={zustand.werte?.q} />
      </label>
      <Knopf text={t("suchen")} laeuft={t("suchen")} />
      {zustand.status === "fehler" ? <p role="alert" className="hinweis hinweis-rot text-lg font-semibold">{zustand.meldung}</p> : null}
    </form>
  );
}

/** Absendeknopf groß; wird beim Absenden gesperrt, damit ein Doppelklick nichts doppelt anlegt. */
function Knopf({ text, laeuft }: { text: string; laeuft: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`knopf knopf-rot ${pending ? "cursor-progress" : ""}`}>
      {pending ? laeuft : text}
    </button>
  );
}

function Daten({
  schluessel,
  sprache,
  t,
  kunde,
  zeigeText,
  gespeichert,
}: {
  schluessel: string;
  sprache: Sprache;
  t: (s: TextSchluessel) => string;
  kunde: BildschirmKunde | null;
  zeigeText: (art: "datenschutz" | "agb") => void;
  gespeichert: (kundeId: string, auftraege: BildschirmAuftrag[]) => void;
}) {
  // Neue Kunden haben gleich einen Fahrzeugblock; bekannte können eins dazunehmen.
  const [neueFahrzeuge, setNeueFahrzeuge] = useState(kunde?.fahrzeuge.length ? 0 : 1);
  const [zustand, aktion] = useActionState(async (v: Ergebnis, fd: FormData) => {
    const e = await bildschirmSpeichern(schluessel, kunde?.id ?? null, v, fd);
    if (e.status === "ok") gespeichert(e.daten?.kundeId as string, (e.daten?.auftraege as BildschirmAuftrag[]) ?? []);
    return e;
  }, LEER);
  const fehlerRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (zustand.status === "fehler") fehlerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [zustand]);
  // Nach einem Fehler gilt, was zuletzt eingetippt war; sonst die Kartei
  const w = (name: string, vorgabe?: string | number | null) => zustand.werte?.[name] ?? (vorgabe == null ? "" : String(vorgabe));
  const haken = (name: string, vorgabe: boolean) => (zustand.werte ? zustand.werte[name] === "on" : vorgabe);

  return (
    <form action={aktion} className="grid gap-8" key={zustand.versuch}>
      <input type="hidden" name="sprache" value={sprache} />
      <Gruppe titel={t("abschnittKontakt")}>
        <Eingabe label={t("name")} name="name" wert={w("name", kunde?.name)} maske={kunde?.maske?.name} pflicht={kunde ? undefined : t("pflicht")} autoFocus autoComplete="name" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Eingabe label={t("telefon")} name="telefon" typ="tel" wert={w("telefon", kunde?.telefon)} maske={kunde?.maske?.telefon} autoComplete="tel" />
          <Eingabe label={t("email")} name="email" typ="email" wert={w("email", kunde?.email)} maske={kunde?.maske?.email} autoComplete="email" />
        </div>
      </Gruppe>

      <Gruppe titel={t("abschnittAnschrift")}>
        <Eingabe label={t("strasse")} name="strasse" wert={w("strasse", kunde?.strasse)} maske={kunde?.maske?.strasse} autoComplete="street-address" />
        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <Eingabe label={t("plz")} name="plz" wert={w("plz", kunde?.plz)} maske={kunde?.maske?.plz} inputMode="numeric" autoComplete="postal-code" />
          <Eingabe label={t("ort")} name="ort" wert={w("ort", kunde?.ort)} maske={kunde?.maske?.ort} autoComplete="address-level2" />
        </div>
      </Gruppe>

      <Gruppe titel={kunde?.fahrzeuge.length ? t("abschnittFahrzeuge") : t("abschnittFahrzeug")}>
        {kunde?.fahrzeuge.map((f) => (
          <div key={f.id} className="grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="fz_ids" value={f.id} />
            <p className="zahlen text-xl font-semibold sm:col-span-3">{f.kennzeichen}</p>
            <Eingabe label={t("marke")} name={`fz_${f.id}_marke`} wert={w(`fz_${f.id}_marke`, f.marke)} />
            <Eingabe label={t("modell")} name={`fz_${f.id}_modell`} wert={w(`fz_${f.id}_modell`, f.modell)} />
            <Eingabe label={t("km")} name={`fz_${f.id}_km`} wert={w(`fz_${f.id}_km`, f.km_stand)} inputMode="numeric" />
          </div>
        ))}
        {Array.from({ length: neueFahrzeuge }, (_, i) => (
          <div key={i} className="grid gap-4 sm:grid-cols-2">
            <Eingabe label={t("kennzeichen")} name={`neu_${i}_kennzeichen`} wert={w(`neu_${i}_kennzeichen`)} grossbuchstaben />
            <Eingabe label={t("km")} name={`neu_${i}_km`} wert={w(`neu_${i}_km`)} inputMode="numeric" />
            <Eingabe label={t("marke")} name={`neu_${i}_marke`} wert={w(`neu_${i}_marke`)} />
            <Eingabe label={t("modell")} name={`neu_${i}_modell`} wert={w(`neu_${i}_modell`)} />
          </div>
        ))}
        <div className="flex flex-wrap gap-4 text-base">
          {neueFahrzeuge < 3 ? (
            <button type="button" onClick={() => setNeueFahrzeuge((n) => n + 1)} className="py-2 font-semibold underline">
              {t("weiteresFahrzeug")}
            </button>
          ) : null}
          {neueFahrzeuge > (kunde?.fahrzeuge.length ? 0 : 1) ? (
            <button type="button" onClick={() => setNeueFahrzeuge((n) => n - 1)} className="py-2 text-grau underline">
              {t("fahrzeugEntfernen")}
            </button>
          ) : null}
        </div>
      </Gruppe>

      <Gruppe titel={t("abschnittFirma")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Eingabe label={t("firma")} name="firma" wert={w("firma", kunde?.firma)} maske={kunde?.maske?.firma} autoComplete="organization" />
          <Eingabe label={t("ustId")} name="ust_id" wert={w("ust_id", kunde?.ust_id)} maske={kunde?.maske?.ust_id} grossbuchstaben />
        </div>
      </Gruppe>

      <Gruppe titel={t("abschnittEinwilligung")}>
        <Haken name="datenschutz" an={haken("datenschutz", Boolean(kunde?.datenschutz))} pflicht>
          {t("datenschutz")}{" "}
          <button type="button" onClick={() => zeigeText("datenschutz")} className="underline">
            {t("datenschutzLesen")}
          </button>
        </Haken>
        <Haken name="whatsapp" an={haken("whatsapp", Boolean(kunde?.whatsapp))}>{t("whatsapp")}</Haken>
        <Haken name="erinnerung" an={haken("erinnerung", Boolean(kunde?.erinnerung))}>{t("erinnerung")}</Haken>
        {/* Art. 7 Abs. 3 DSGVO: vor der Einwilligung auf das Widerrufsrecht hinweisen */}
        <p className="text-base text-grau">{t("einwilligungHinweis")}</p>
      </Gruppe>

      {zustand.status === "fehler" ? (
        <p ref={fehlerRef} role="alert" className="hinweis hinweis-rot text-lg font-semibold">
          {zustand.meldung}
        </p>
      ) : null}
      <Knopf text={t("speichern")} laeuft={t("speichert")} />
    </form>
  );
}

/** Abschnitt mit Überschrift. Bewusst kein fieldset mit legend (Trennstrich lief sonst durch die Schrift, siehe Fehlerbuch). */
function Gruppe({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="px-1 text-xl font-semibold">{titel}</h2>
      <div className="karte grid gap-4 bg-flaeche p-6">{children}</div>
    </section>
  );
}

function Eingabe({
  label,
  name,
  wert,
  typ = "text",
  pflicht,
  autoFocus,
  autoComplete = "off",
  inputMode,
  grossbuchstaben,
  maske,
}: {
  label: string;
  name: string;
  wert: string;
  /** Verdeckter gespeicherter Wert eines Bestandskunden: steht grau im leeren Feld */
  maske?: string;
  typ?: "text" | "tel" | "email";
  pflicht?: string;
  autoFocus?: boolean;
  autoComplete?: string;
  inputMode?: "numeric";
  grossbuchstaben?: boolean;
}) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {pflicht ? <span className="text-grau"> ({pflicht})</span> : null}
      </span>
      <input
        name={name}
        type={typ}
        defaultValue={wert}
        placeholder={maske || undefined}
        required={Boolean(pflicht)}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        inputMode={inputMode}
        spellCheck={false}
        className={`feld text-lg ${grossbuchstaben ? "uppercase" : ""}`}
      />
    </label>
  );
}

function Haken({ name, an, pflicht, children }: { name: string; an: boolean; pflicht?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={an} required={pflicht} className="mt-0.5 size-6 shrink-0" />
      <span>{children}</span>
    </label>
  );
}

function AuftragUnterschreiben({
  schluessel,
  sprache,
  t,
  auftrag: a,
  kundeId,
  weitere,
  zeigeText,
  fertig,
}: {
  schluessel: string;
  sprache: Sprache;
  t: (s: TextSchluessel) => string;
  auftrag: BildschirmAuftrag;
  kundeId: string | null;
  weitere: boolean;
  zeigeText: (art: "datenschutz" | "agb") => void;
  fertig: (unterschrieben: boolean) => void;
}) {
  const [bild, setBild] = useState("");
  const [zustand, aktion] = useActionState(bildschirmUnterschreiben.bind(null, schluessel, a.terminId, kundeId), LEER);

  if (zustand.status === "ok") {
    return (
      <div className="grid gap-6">
        <p role="status" className="hinweis hinweis-ok text-lg font-semibold">{zustand.meldung}</p>
        {weitere ? <p>{t("naechsterAuftrag")}</p> : null}
        <button type="button" autoFocus onClick={() => fertig(true)} className="knopf knopf-rot">
          {t("speichern")}
        </button>
      </div>
    );
  }

  return (
    <form action={aktion} className="grid gap-6">
      <input type="hidden" name="sprache" value={sprache} />
      <input type="hidden" name="bild" value={bild} />
      <input type="hidden" name="fassung" value={a.fassung} />
      <dl className="liste">
        <Angabe name={t("termin")} wert={a.termin[sprache]} />
        {a.fahrzeug ? <Angabe name={t("fahrzeug")} wert={a.fahrzeug} /> : null}
        {a.beschreibung ? <Angabe name={t("beschreibung")} wert={a.beschreibung} /> : null}
      </dl>

      <Gruppe titel={t("positionen")}>
        <ul className="divide-y divide-linie">
          {a.zeilen.map((z, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-3 first:pt-0">
              <span className="min-w-0 break-words">
                {z.text}
                {z.detail ? <span className="block text-base text-grau">{z.detail}</span> : null}
              </span>
              <span className="zahlen text-right">{euro(z.betrag)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 border-t border-linie pt-4">
          <dt className="text-grau">{t("netto")}</dt>
          <dd className="zahlen text-right">{euro(a.netto)}</dd>
          <dt className="text-grau">{t("mwst")}</dt>
          <dd className="zahlen text-right">{euro(a.steuer)}</dd>
          <dt className="font-semibold">{t("gesamt")}</dt>
          <dd className="zahlen text-right text-xl font-semibold">{euro(a.brutto)}</dd>
          {a.kostengrenze != null ? (
            <>
              <dt className="text-grau">{t("kostengrenze")}</dt>
              <dd className="zahlen text-right">{euro(a.kostengrenze)}</dd>
            </>
          ) : null}
        </dl>
      </Gruppe>

      <div className="karte grid gap-4 bg-flaeche p-6">
        <label className="block">
        <span className="label">{t("unterzeichner")}</span>
        <input name="name" defaultValue={zustand.werte?.name ?? a.kundeName} required autoComplete="off" spellCheck={false} className="feld text-lg" />
      </label>
      <UnterschriftFeld onBild={setBild} label={t("unterschrift")} hilfe={t("unterschriftHilfe")} neuText={t("unterschriftNeu")} hoch />
      <Haken name="agb" an={zustand.werte?.agb === "on"} pflicht>
        {t("agb")}{" "}
        <button type="button" onClick={() => zeigeText("agb")} className="underline">
          {t("agbLesen")}
        </button>
      </Haken>
      </div>

      {zustand.status === "fehler" ? <p role="alert" className="hinweis hinweis-rot text-lg font-semibold">{zustand.meldung}</p> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <Knopf text={t("erteilen")} laeuft={t("speichert")} />
        <button type="button" onClick={() => fertig(false)} className="knopf knopf-rahmen">
          {t("spaeter")}
        </button>
      </div>
    </form>
  );
}

/** Zeile einer Liste: links die Bezeichnung, rechts der Wert (wie <Angaben> in der Verwaltung). */
function Angabe({ name, wert }: { name: string; wert: string }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-6 px-6 py-3">
      <dt className="shrink-0 text-grau">{name}</dt>
      <dd className="zahlen min-w-0 whitespace-pre-line text-right font-semibold [overflow-wrap:anywhere]">{wert}</dd>
    </div>
  );
}

/** Die Ansage steht schon links; hier bleibt nur der Weg zum nächsten Kunden. */
function Fertig({ t, neu }: { t: (s: TextSchluessel) => string; neu: () => void }) {
  return (
    <button type="button" onClick={neu} className="knopf knopf-rahmen w-full">
      {t("neuBeginnen")}
    </button>
  );
}

/** Datenschutzhinweis oder AGB über dem Formular, damit der Kunde nicht von der Seite weg muss. */
function Rechtstext({ titel, html, schliessen, t }: { titel: string; html: string; schliessen: () => void; t: (s: TextSchluessel) => string }) {
  const knopf = useRef<HTMLButtonElement>(null);
  // Der Bildschirm zeichnet alle paar Sekunden neu (Abfrage beim Büro); der Fokus soll nur beim Öffnen springen.
  const zu = useRef(schliessen);
  useEffect(() => {
    zu.current = schliessen;
  });
  useEffect(() => {
    knopf.current?.focus();
    const taste = (e: KeyboardEvent) => e.key === "Escape" && zu.current();
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={titel} className="abdunkeln fixed inset-0 z-50 grid place-items-center bg-black/45 p-6">
      <div className="hochfahren flex max-h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-flaeche">
        <div className="flex items-center justify-between gap-4 border-b border-linie px-6 py-4">
          <h2 className="text-xl font-semibold">{titel}</h2>
          <button ref={knopf} type="button" onClick={schliessen} className="knopf knopf-dunkel">
            {t("schliessen")}
          </button>
        </div>
        {html ? (
          // Bereinigtes HTML aus rechtstexte.ts (wie auf /datenschutz und /agb)
          <div className="rechtstext overflow-y-auto px-6 py-4 text-base" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <p className="px-6 py-4 text-base text-grau">–</p>
        )}
      </div>
    </div>
  );
}
