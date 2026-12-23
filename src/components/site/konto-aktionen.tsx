"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Absenden } from "@/components/admin/formular";
import { AuswahlFeld } from "@/components/auswahl-feld";
import { Unten } from "@/components/icons";
import { useAntwortInsBild } from "@/components/site/ins-bild";
import { ScheinUpload } from "@/components/site/schein-upload";
import {
  abmelden,
  kontoDatenSpeichern,
  kontoFahrzeugAnlegen,
  kontoFahrzeugSpeichern,
  kontoPraemieEinloesen,
  kontoScheinHochladen,
  kontoTerminAbsagen,
  kontoTerminVerschieben,
} from "@/lib/aktionen/konto";
import { KRAFTSTOFFE } from "@/lib/fahrzeug-daten";
import { type Ergebnis, LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

/** Knöpfe und Formulare des Kundenkontos (Website-Stil, ohne die Formularhelfer der Verwaltung). */

function Meldung({ e, id }: { e: Ergebnis; id?: string }) {
  if (!e.meldung) return null;
  return (
    <p
      id={id}
      role={e.status === "fehler" ? "alert" : "status"}
      className={`w-full ${e.status === "fehler" ? "text-fehler" : "font-semibold"}`}
    >
      {e.meldung}
    </p>
  );
}

/**
 * Knöpfe an einem kommenden Termin: Verschieben und Absagen (sonst Ansehen) in einer Reihe. Verschieben und Absagen klappen
 * darunter auf, die anderen Knöpfe treten dann zurück. Früher standen drei einzelne Teile nebeneinander, „Absagen“
 * rutschte am Telefon allein in die nächste Zeile, und das offene Verschieben stand neben dem Absagen-Knopf.
 */
export function TerminKnoepfe({
  terminId,
  href,
  aenderbar,
}: {
  terminId: string;
  href: string;
  aenderbar: boolean;
}) {
  const [modus, setModus] = useState<"" | "verschieben" | "absagen">("");
  const [absage, absagen, sagtAb] = useActionState(abgesichert(kontoTerminAbsagen.bind(null, terminId)), LEER);
  if (absage.status === "ok") return <Meldung e={absage} />;
  if (modus === "verschieben")
    return <Verschieben terminId={terminId} schliessen={() => setModus("")} />;
  if (modus === "absagen") {
    return (
      <form action={absagen} className="grid gap-3">
        <p className="font-semibold">Termin wirklich absagen?</p>
        <div className="knopfreihe">
          <button type="submit" disabled={sagtAb} className="knopf knopf-rot">
            {sagtAb ? "Wird abgesagt …" : "Ja, absagen"}
          </button>
          <button
            type="button"
            onClick={() => setModus("")}
            className="knopf knopf-rahmen"
          >
            Nein, behalten
          </button>
        </div>
        {absage.status === "fehler" ? <Meldung e={absage} /> : null}
      </form>
    );
  }
  // Drei Knöpfe passen am Telefon nicht in eine Zeile; der Termin selbst ist deshalb der Link zum Ansehen,
  // „Ansehen“ als Knopf steht nur, wenn sonst nichts zu tun ist.
  if (!aenderbar) {
    return (
      <div className="knopfreihe">
        <Link href={href} className="knopf knopf-rahmen">
          Ansehen
        </Link>
      </div>
    );
  }
  return (
    <div className="knopfreihe">
      <button
        type="button"
        onClick={() => setModus("verschieben")}
        className="knopf knopf-rahmen"
      >
        Verschieben
      </button>
      <button
        type="button"
        onClick={() => setModus("absagen")}
        className="knopf knopf-rahmen"
      >
        Absagen
      </button>
    </div>
  );
}

type Tag = { datum: string; slots: string[] };
const heute = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );
const wt = new Intl.DateTimeFormat("de-DE", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});
const alsDatum = (d: string) => new Date(`${d}T12:00:00Z`);

/** Neue Zeit wählen: nur freie Zeiten (keine Anfrage auf belegte), die nächsten drei Wochen. */
function Verschieben({
  terminId,
  schliessen,
}: {
  terminId: string;
  schliessen: () => void;
}) {
  const [tage, setTage] = useState<Tag[] | null>(null);
  const [ladeFehler, setLadeFehler] = useState("");
  const [datum, setDatum] = useState("");
  const [uhrzeit, setUhrzeit] = useState("");
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoTerminVerschieben.bind(null, terminId)), LEER);
  useAntwortInsBild(zustand.status === "ok", laeuft, `verschoben-${terminId}`);
  const geladen = useRef(false);

  useEffect(() => {
    if (geladen.current) return;
    geladen.current = true;
    fetch(`/api/termine/frei?termin=${terminId}&von=${heute()}&tage=21`, {
      cache: "no-store",
    })
      .then((r) =>
        r.ok ? (r.json() as Promise<{ tage: Tag[] }>) : Promise.reject(),
      )
      .then((j) => {
        const mitZeit = j.tage.filter((t) => t.slots.length);
        setTage(mitZeit);
        setDatum(mitZeit[0]?.datum ?? "");
      })
      .catch(() =>
        setLadeFehler(
          "Die freien Zeiten konnten nicht geladen werden. Bitte später noch einmal oder rufen Sie an.",
        ),
      );
  }, [terminId]);

  if (zustand.status === "ok") return <Meldung id={`verschoben-${terminId}`} e={zustand} />;
  const tag = tage?.find((t) => t.datum === datum);
  return (
    <form action={aktion} className="grid w-full gap-4">
      <p className="font-semibold">Neue Zeit wählen</p>
      <input type="hidden" name="datum" value={datum} />
      <input type="hidden" name="uhrzeit" value={uhrzeit} />
      {ladeFehler ? <p className="text-fehler">{ladeFehler}</p> : null}
      {tage === null && !ladeFehler ? (
        <div className="skelett h-12 rounded-md" aria-hidden />
      ) : null}
      {tage && !tage.length ? (
        <p>
          In den nächsten Wochen ist online nichts frei. Bitte rufen Sie uns an.
        </p>
      ) : null}
      {tage?.length ? (
        <>
          <div>
            <label htmlFor={`tag-${terminId}`} className="label">
              Tag
            </label>
            <select
              id={`tag-${terminId}`}
              value={datum}
              onChange={(e) => {
                setDatum(e.target.value);
                setUhrzeit("");
              }}
              className="feld"
            >
              {tage.map((t) => (
                <option key={t.datum} value={t.datum}>
                  {wt.format(alsDatum(t.datum))} ({t.slots.length} frei)
                </option>
              ))}
            </select>
          </div>
          <div
            className="grid grid-cols-4 gap-2 sm:grid-cols-6"
            role="listbox"
            aria-label="Uhrzeit wählen"
          >
            {tag?.slots.map((z) => (
              <button
                key={z}
                type="button"
                role="option"
                aria-selected={z === uhrzeit}
                onClick={() => setUhrzeit(z)}
                className={`zahlen min-h-12 rounded font-semibold transition-colors ${z === uhrzeit ? "bg-tinte text-boden" : "bg-boden hover:bg-papier"}`}
              >
                {z}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <div className="knopfreihe">
        <button
          type="submit"
          disabled={!uhrzeit || laeuft}
          className={`knopf knopf-rot ${!uhrzeit ? "opacity-60" : ""}`}
        >
          {laeuft
            ? "Wird verschoben …"
            : uhrzeit
              ? `Auf ${uhrzeit} Uhr verschieben`
              : "Zeit wählen"}
        </button>
        <button
          type="button"
          onClick={schliessen}
          className="knopf knopf-rahmen"
        >
          Abbrechen
        </button>
      </div>
      {zustand.status === "fehler" ? <Meldung e={zustand} /> : null}
    </form>
  );
}

/** Feld eines Fahrzeugformulars mit Fehlermeldung darunter, für „Auto hinzufügen“ und „Bearbeiten“. */
function AngabenFeld({
  id,
  label,
  fehler,
  className = "",
  ...rest
}: {
  id: string;
  label: string;
  fehler?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={fehler ? true : undefined}
        aria-describedby={fehler ? `${id}-fehler` : undefined}
        className={`feld ${className}`}
        {...rest}
      />
      {fehler ? (
        <p id={`${id}-fehler`} className="mt-1 text-sm text-fehler">
          {fehler}
        </p>
      ) : null}
    </div>
  );
}

const SCHEIN_FELDER = [
  "hsn",
  "tsn",
  "fin",
  "erstzulassung",
  "hu_faellig",
  "leistung_kw",
  "hubraum_ccm",
  "kraftstoff",
  "motorcode",
  "reifengroesse",
  "km_stand",
  "schein",
];

/**
 * Neues Auto: Zu sehen sind nur Kennzeichen, Marke und Modell. Alles vom Fahrzeugschein ist freiwillig und zugeklappt,
 * damit das lange Formular niemanden überfordert (Wunsch des Betreibers); beschriftet mit den Feldnummern, die auf dem
 * Schein stehen. Wer nicht tippen will, schickt dort ein Foto und das Büro trägt es ein.
 */
export function FahrzeugAnlegen() {
  const [offen, setOffen] = useState(false);
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoFahrzeugAnlegen), LEER);
  const formular = useRef<HTMLFormElement>(null);
  useAntwortInsBild(zustand.status === "ok", laeuft, "fahrzeug-da");
  // Das Formular ist lang: Ohne Sprung stünde der Knopf im Bild und das falsche Feld weit darüber
  useEffect(() => {
    if (zustand.status === "fehler")
      formular.current
        ?.querySelector<HTMLElement>("[aria-invalid=true]")
        ?.focus();
  }, [zustand]);
  if (!offen) {
    return (
      <div className="knopfreihe knopfreihe-frei">
        {zustand.status === "ok" ? <Meldung e={zustand} /> : null}
        <button
          type="button"
          onClick={() => setOffen(true)}
          className="knopf knopf-rahmen"
        >
          Auto hinzufügen
        </button>
      </div>
    );
  }
  if (zustand.status === "ok") {
    return (
      <div id="fahrzeug-da" className="grid gap-3">
        <Meldung e={zustand} />
      </div>
    );
  }
  const feld = (
    k: string,
    label: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <AngabenFeld
      id={`neu-${k}`}
      name={k}
      label={label}
      fehler={zustand.fehler?.[k]}
      defaultValue={zustand.werte?.[k]}
      {...extra}
    />
  );
  // Nach einem Eingabefehler baut sich das Formular neu auf: Was unter der Klappe schon eingetragen ist oder nicht
  // stimmt, muss dann zu sehen sein
  const scheinOffen = SCHEIN_FELDER.some(
    (k) => zustand.fehler?.[k] || zustand.werte?.[k],
  );
  // Schlüsselnummern sind keine Wörter: Autokorrektur würde sie verändern
  const nummer = {
    autoCapitalize: "characters",
    autoCorrect: "off",
    spellCheck: false,
    autoComplete: "off",
    className: "uppercase placeholder:normal-case",
  };
  return (
    <form
      ref={formular}
      action={aktion}
      className="karte grid gap-6 bg-weiss p-4"
      key={zustand.versuch}
    >
      <div className="grid gap-4">
        {feld("kennzeichen", "Kennzeichen", { ...nummer, required: true })}
        <div className="grid grid-cols-2 gap-3">
          {feld("marke", "Marke", { placeholder: "z. B. VW" })}
          {feld("modell", "Modell", { placeholder: "z. B. Golf 7" })}
        </div>
      </div>
      <details
        open={scheinOffen}
        className="group rounded-lg bg-boden"
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block font-semibold">
              Angaben vom Fahrzeugschein
            </span>
            <span className="block text-sm text-grau">
              Optional: selbst eintragen oder Foto
            </span>
          </span>
          <Unten className="size-5 shrink-0 text-grau transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 px-4 pb-4 pt-1">
          <p className="text-sm text-grau">
            In Klammern steht das Feld auf dem Schein (Teil I). Was Sie nicht
            finden, lassen Sie einfach frei.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {feld("hsn", "HSN (2.1)", {
              ...nummer,
              inputMode: "numeric",
              placeholder: "z. B. 0603",
            })}
            {feld("tsn", "TSN (2.2)", { ...nummer, placeholder: "z. B. BGU" })}
          </div>
          {feld("fin", "FIN (E)", { ...nummer, placeholder: "17 Zeichen" })}
          <div className="grid grid-cols-2 gap-3">
            {feld("erstzulassung", "Erstzulassung (B)", {
              placeholder: "TT.MM.JJJJ",
            })}
            {feld("hu_faellig", "Nächste HU", { placeholder: "MM/JJJJ" })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {feld("leistung_kw", "Leistung in kW (P.2)", {
              inputMode: "numeric",
              placeholder: "z. B. 110",
            })}
            {feld("hubraum_ccm", "Hubraum in cm³ (P.1)", {
              inputMode: "numeric",
              placeholder: "z. B. 1968",
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="neu-kraftstoff" className="label">
                Kraftstoff (P.3)
              </label>
              <AuswahlFeld
                id="neu-kraftstoff"
                name="kraftstoff"
                defaultValue={zustand.werte?.kraftstoff ?? ""}
                className="feld"
              >
                {KRAFTSTOFFE.map(([w, t]) => (
                  <option key={w} value={w}>
                    {t}
                  </option>
                ))}
              </AuswahlFeld>
            </div>
            {feld("motorcode", "Motorkennung", {
              ...nummer,
              maxLength: 12,
              placeholder: "z. B. CAYC",
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {feld("reifengroesse", "Reifen (15.1)", {
              placeholder: "205/55 R16 91V",
            })}
            {feld("km_stand", "Kilometerstand", {
              inputMode: "numeric",
              placeholder: "z. B. 85000",
            })}
          </div>
          <div className="pt-2">
            <ScheinUpload
              pflicht={false}
              fehler={zustand.fehler?.schein}
              vorher={zustand.werte?.schein}
              id="schein-neu"
            />
          </div>
        </div>
      </details>
      <div className="knopfreihe">
        <button type="submit" disabled={laeuft} className="knopf knopf-rot">
          {laeuft ? "Wird gespeichert …" : "Auto speichern"}
        </button>
        <button
          type="button"
          onClick={() => setOffen(false)}
          className="knopf knopf-rahmen"
        >
          Abbrechen
        </button>
      </div>
      {zustand.status === "fehler" ? <Meldung e={zustand} /> : null}
    </form>
  );
}

export type FahrzeugWerte = {
  kennzeichen: string;
  marke: string;
  modell: string;
  erstzulassung: string;
  hu_faellig: string;
  reifengroesse: string;
  km_stand: string;
};

/**
 * Angaben am Fahrzeug: zeigt die Liste (vom Server gezeichnet, `children`) mit „Bearbeiten“ darunter und klappt
 * an derselben Stelle das Formular auf. FIN, Schlüsselnummern und Motor stehen nicht darin: Die trägt der Kunde nur beim
 * Anlegen ein, danach ändert sie das Büro.
 */
export function FahrzeugAngaben({
  fahrzeugId,
  werte,
  children,
}: {
  fahrzeugId: string;
  werte: FahrzeugWerte;
  children: React.ReactNode;
}) {
  const [offen, setOffen] = useState(false);
  const [zustand, aktion, laeuft] = useActionState(abgesichert(async (v: Ergebnis, fd: FormData) => {
      const e = await kontoFahrzeugSpeichern(fahrzeugId, v, fd);
      if (e.status === "ok") setOffen(false);
      return e;
    }), LEER);
  if (!offen) {
    return (
      <>
        {children}
        {zustand.status === "ok" ? <Meldung e={zustand} /> : null}
        <div className="knopfreihe mt-4">
          <Link href="/termin" className="knopf knopf-rot">
            Termin anfragen
          </Link>
          <button
            type="button"
            onClick={() => setOffen(true)}
            className="knopf knopf-rahmen"
          >
            Bearbeiten
          </button>
        </div>
      </>
    );
  }
  const w = (k: keyof FahrzeugWerte) =>
    zustand.status === "fehler" && zustand.werte
      ? ((zustand.werte[k] as string | undefined) ?? "")
      : werte[k];
  const feld = (
    k: keyof FahrzeugWerte,
    label: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <AngabenFeld
      id={`${k}-${fahrzeugId}`}
      name={k}
      label={label}
      fehler={zustand.fehler?.[k]}
      defaultValue={w(k)}
      {...extra}
    />
  );
  return (
    <form action={aktion} className="grid gap-4" key={zustand.versuch}>
      {feld("kennzeichen", "Kennzeichen", {
        required: true,
        autoCapitalize: "characters",
        className: "uppercase",
      })}
      <div className="grid grid-cols-2 gap-3">
        {feld("marke", "Marke", { placeholder: "z. B. VW" })}
        {feld("modell", "Modell", { placeholder: "z. B. Golf 7" })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {feld("erstzulassung", "Erstzulassung", { placeholder: "TT.MM.JJJJ" })}
        {feld("hu_faellig", "Nächste HU", { placeholder: "MM/JJJJ" })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {feld("reifengroesse", "Reifengröße", {
          placeholder: "205/55 R16 91V",
        })}
        {feld("km_stand", "Kilometerstand", { inputMode: "numeric" })}
      </div>
      <p className="text-sm text-grau">
        FIN, Schlüsselnummern und Motorkennung ändern nur wir, weil wir danach
        Teile bestellen. Stimmt dort etwas nicht, rufen Sie uns kurz an.
      </p>
      <div className="knopfreihe">
        <button type="submit" disabled={laeuft} className="knopf knopf-rot">
          {laeuft ? "Wird gespeichert …" : "Speichern"}
        </button>
        <button
          type="button"
          onClick={() => setOffen(false)}
          className="knopf knopf-rahmen"
        >
          Abbrechen
        </button>
      </div>
      {zustand.status === "fehler" ? <Meldung e={zustand} /> : null}
    </form>
  );
}

export function ScheinNachreichen({ fahrzeugId }: { fahrzeugId: string }) {
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoScheinHochladen.bind(null, fahrzeugId)), LEER);
  if (zustand.status === "ok") return <Meldung e={zustand} />;
  return (
    <form action={aktion} className="grid gap-3">
      <ScheinUpload id={`schein-${fahrzeugId}`} />
      <button
        type="submit"
        disabled={laeuft}
        className="knopf knopf-rahmen"
      >
        {laeuft ? "Wird gesendet …" : "Fahrzeugschein senden"}
      </button>
      {zustand.status === "fehler" ? <Meldung e={zustand} /> : null}
    </form>
  );
}

export function PraemieEinloesen({
  praemieId,
  name,
  punkte,
  stand,
}: {
  praemieId: string;
  name: string;
  punkte: number;
  stand: number;
}) {
  const [frage, setFrage] = useState(false);
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoPraemieEinloesen.bind(null, praemieId)), LEER);
  if (zustand.status === "ok") return <Meldung e={zustand} />;
  if (stand < punkte)
    return (
      <p className="flex min-h-(--knopf-h) items-center text-sm text-grau">
        Noch {(punkte - stand).toLocaleString("de-DE")} Punkte
      </p>
    );
  return (
    <div className="grid gap-2">
      {frage ? (
        <form action={aktion} className="grid gap-3">
          <span className="text-sm">
            {punkte.toLocaleString("de-DE")} Punkte für „{name}“ einlösen?
          </span>
          <div className="knopfreihe">
            <button type="submit" disabled={laeuft} className="knopf knopf-rot">
              {laeuft ? "Wird eingelöst …" : "Einlösen"}
            </button>
            <button
              type="button"
              onClick={() => setFrage(false)}
              className="knopf knopf-rahmen"
            >
              Nein
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setFrage(true)}
          className="knopf knopf-rahmen w-full"
          data-nutzung="Prämie einlösen"
        >
          Einlösen
        </button>
      )}
      {zustand.status === "fehler" ? <Meldung e={zustand} /> : null}
    </div>
  );
}

type Daten = {
  name: string;
  telefon: string;
  strasse: string;
  plz: string;
  ort: string;
};

export function DatenFormular({
  daten,
  email,
}: {
  daten: Daten;
  email: string;
}) {
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoDatenSpeichern), LEER);
  const w = (k: keyof Daten) =>
    (zustand.werte?.[k] as string | undefined) ?? daten[k];
  const feld = (
    k: keyof Daten,
    label: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div>
      <label htmlFor={k} className="label">
        {label}
      </label>
      <input
        id={k}
        name={k}
        defaultValue={w(k)}
        aria-invalid={zustand.fehler?.[k] ? true : undefined}
        className="feld"
        {...extra}
      />
      {zustand.fehler?.[k] ? (
        <p className="mt-1 text-sm text-fehler">{zustand.fehler[k]}</p>
      ) : null}
    </div>
  );
  return (
    <form action={aktion} className="grid gap-4" key={zustand.versuch}>
      {feld("name", "Name", { required: true, autoComplete: "name" })}
      <div>
        <p className="label">E-Mail</p>
        <p className="py-2">{email}</p>
        <p className="text-sm text-grau">
          Mit dieser Adresse melden Sie sich an. Ändern können wir sie für Sie,
          rufen Sie uns kurz an.
        </p>
      </div>
      {feld("telefon", "Telefon", { type: "tel", autoComplete: "tel" })}
      {feld("strasse", "Straße und Hausnummer", {
        autoComplete: "street-address",
      })}
      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
        {feld("plz", "PLZ", {
          inputMode: "numeric",
          autoComplete: "postal-code",
        })}
        {feld("ort", "Ort", { autoComplete: "address-level2" })}
      </div>
      <button
        type="submit"
        disabled={laeuft}
        className="knopf knopf-rot"
      >
        {laeuft ? "Wird gespeichert …" : "Speichern"}
      </button>
      <Meldung e={zustand} />
    </form>
  );
}

export function AbmeldenKnopf() {
  return (
    <form action={abmelden} className="grid">
      <Absenden className="knopf knopf-rahmen">Abmelden</Absenden>
    </form>
  );
}
