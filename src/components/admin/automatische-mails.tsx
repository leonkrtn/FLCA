import Link from "@/components/ort-link";
import { AutoFormular } from "@/components/admin/formular";
import { TaktStatus } from "@/components/admin/takt-status";
import { Abschnitt, Feld, Marke, Schalter, Textfeld } from "@/components/admin/ui";
import { mailTexteSpeichern } from "@/lib/aktionen/einstellungen";
import type { Einstellungen } from "@/lib/einstellungen";
import { MAIL_FELDER, MAIL_PLATZHALTER, MAIL_PLATZHALTER_JE, MAIL_STANDARD, MAIL_VORLAGEN, type MailAusloeser, type MailSchalter } from "@/lib/email/texte";
import { GRENZEN } from "@/lib/kundenmails/regeln";

type Vorlage = (typeof MAIL_VORLAGEN)[number];

/**
 * Einstellungen → Automatische Mails: was Kunden von selbst bekommen (an/aus, Zeitpunkt, Text), darunter die
 * Mails, die zum Ablauf gehören oder auf Knopfdruck rausgehen, nur mit Text. Ein Formular, `mailTexteSpeichern`
 * liest alles.
 */
export function AutomatischeMails({ e }: { e: Einstellungen }) {
  const a = e.automatik;
  const [eMin, eMax] = GRENZEN.erinnerungStunden;
  const [hMin, hMax] = GRENZEN.huTage;
  const [sMin, sMax] = GRENZEN.serviceMonate;
  // Je Schalter: Titel, wann, Zeitpunkt-Felder und was ihn sonst noch aufhält.
  const karten: { schalter: MailSchalter; titel: string; wann: string; an: boolean; felder?: React.ReactNode; spalten?: string; hinweis?: string | false }[] = [
    { schalter: "eingang", titel: "Anfrage erhalten", wann: "Gleich nach einer Online-Anfrage. Aus: Der Kunde hört erst mit der Bestätigung oder Absage von uns.", an: a.eingang.aktiv },
    {
      schalter: "erinnerung",
      titel: "Erinnerung vor dem Termin",
      wann: "An bestätigte Termine, mit Anfahrt und Absagelink",
      an: a.erinnerung.aktiv,
      felder: <Feld label="Stunden vorher" name="stundenVorher" wert={a.erinnerung.stundenVorher} inputMode="numeric" hilfe={`${eMin} bis ${eMax}`} />,
      spalten: "sm:grid-cols-[minmax(0,1fr)_10rem]",
    },
    {
      schalter: "bewertung",
      titel: "Bitte um eine Google-Bewertung",
      wann: "Nach „Erledigt“, einmal pro Kunde und Jahr",
      an: a.bewertung.aktiv,
      felder: <Feld label="Stunden danach" name="stundenNach" wert={a.bewertung.stundenNach} inputMode="numeric" hilfe="1 bis 72" />,
      spalten: "sm:grid-cols-[minmax(0,1fr)_10rem]",
      hinweis: !e.firma.googleBewertungLink && "Geht erst raus, wenn unter Firma der Link zu den Google-Bewertungen steht.",
    },
    {
      schalter: "saison",
      titel: "Radwechsel zur Saison",
      wann: "An Kunden mit eingelagerten Rädern der kommenden Saison, ab dem Tag drei Tage lang",
      an: a.saison.aktiv,
      felder: (
        <>
          <Feld label="Frühjahr (MM-TT)" name="fruehjahr" wert={a.saison.fruehjahr} />
          <Feld label="Herbst (MM-TT)" name="herbst" wert={a.saison.herbst} />
        </>
      ),
      spalten: "sm:grid-cols-[minmax(0,1fr)_8rem_8rem]",
      hinweis: !e.module.einlagerung && "Geht nur raus, wenn das Modul Rädereinlagerung an ist.",
    },
    {
      schalter: "hu",
      titel: "HU steht an",
      wann: "Vor dem Monat, in dem die Hauptuntersuchung fällig ist. Nur Fahrzeuge mit eingetragener HU (Kundenakte oder Kundenkonto) und ohne geplanten Termin.",
      an: a.hu.aktiv,
      felder: <Feld label="Tage vor dem HU-Monat" name="tageVorher" wert={a.hu.tageVorher} inputMode="numeric" hilfe={`${hMin} bis ${hMax}, 28 = vier Wochen`} />,
      spalten: "sm:grid-cols-[minmax(0,1fr)_12rem]",
    },
    {
      schalter: "inspektion",
      titel: "Service vielleicht fällig",
      wann: "Nach dem letzten erledigten Termin des Fahrzeugs, wenn beim Kunden nichts ansteht. Die Mail sagt nur, dass es sein kann (kein Wartungsplan bekannt).",
      an: a.inspektion.aktiv,
      felder: <Feld label="Monate danach" name="monateNach" wert={a.inspektion.monateNach} inputMode="numeric" hilfe={`${sMin} bis ${sMax}`} />,
      spalten: "sm:grid-cols-[minmax(0,1fr)_10rem]",
    },
  ];
  const liste = (wie: MailAusloeser[]) => MAIL_VORLAGEN.filter((v) => wie.includes(v.wie));

  return (
    <AutoFormular aktion={mailTexteSpeichern} className="grid max-w-3xl">
      <Abschnitt titel="Gehen von selbst an Kunden" aktion={<span className="text-sm text-grau">An oder aus, wann, welcher Text</span>}>
        <div className="mb-4 grid gap-2 text-sm text-grau">
          <p>Erinnerungen und die Bitte um eine Bewertung sind Werbung: Sie gehen nur an Kunden der Kartei, die in Erinnerungen eingewilligt haben (Kundenbildschirm oder Kundenakte), und haben immer einen Abmeldelink.</p>
          <TaktStatus />
        </div>
        <div className="grid">
          {karten.map((k) => (
            <div key={k.schalter} id={`automatik-${k.schalter}`} className="border-b border-linie py-4 last:border-b-0">
              <div className={`grid items-end gap-3 ${k.spalten ?? ""}`}>
                <Schalter label={k.titel} name={k.schalter} an={k.an} hilfe={k.wann} />
                {k.felder}
              </div>
              {k.hinweis ? <p className="mt-2 text-sm text-rot">{k.hinweis}</p> : null}
              <div className="mt-2 grid">
                {MAIL_VORLAGEN.filter((v) => v.schalter === k.schalter).map((v, i, alle) => (
                  <MailText key={v.schluessel} v={v} e={e} titel={alle.length > 1 ? `Text: ${v.titel}` : "Text"} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Abschnitt>

      <Abschnitt titel="Gehören zum Ablauf" aktion={<span className="text-sm text-grau">Gehen immer raus, nur der Text ist änderbar</span>}>
        <p className="mb-2 text-sm text-grau">Sobald im Büro etwas passiert, das der Kunde wissen muss (bestätigen, verschieben, absagen), oder wenn das Gesetz eine Bestätigung verlangt (Zahlung, Widerruf, online erteilter Auftrag).</p>
        <div className="grid">
          {liste(["ablauf", "pflicht"]).map((v) => (
            <MailText key={v.schluessel} v={v} e={e} marke={v.wie === "pflicht" ? "Pflicht" : undefined} />
          ))}
        </div>
      </Abschnitt>

      <Abschnitt titel="Auf Knopfdruck" aktion={<span className="text-sm text-grau">Nur, wenn jemand auf Senden klickt</span>}>
        <div className="grid">
          {liste(["knopf"]).map((v) => (
            <MailText key={v.schluessel} v={v} e={e} />
          ))}
        </div>
      </Abschnitt>

      <Abschnitt titel="An Büro, Bewerber und Steuerberater">
        <div className="grid">
          {liste(["intern"]).map((v) => (
            <MailText key={v.schluessel} v={v} e={e} marke={v.gruppe} />
          ))}
        </div>
      </Abschnitt>

      <Abschnitt titel="So werden die Texte gefüllt">
        <p className="mb-3 text-sm text-grau">
          Die Mails gehen als schlichte Textmail raus, wie von Hand geschrieben. Termin, Betrag, Nummer und Fahrzeug stehen über die Wörter in geschweiften Klammern im Text, die App füllt sie beim Senden; fehlt ein Wert, fällt das Wort weg. Links, Anhänge und Pflichtangaben (Widerruf, AGB, Abmelden, E-Rechnung) setzt die App selbst dazu. Ein leeres Feld setzt den Standardtext zurück. Gruß und Signatur kommen aus{" "}
          <Link href="/admin/einstellungen?bereich=mail#signatur" className="underline">
            Einstellungen → E-Mail → Signatur
          </Link>
          , unterschrieben wird mit dem Namen des Inhabers. Hinweise ans Büro gehen ohne Signatur.
        </p>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
          {MAIL_PLATZHALTER.map(([k, t]) => (
            <div key={k} className="contents">
              <dt className="font-semibold">{`{${k}}`}</dt>
              <dd className="text-grau">{t}</dd>
            </div>
          ))}
        </dl>
      </Abschnitt>
    </AutoFormular>
  );
}

/** Text einer Mail zum Aufklappen: Betreff, Text, Satz nach dem Link, mit „angepasst“, wenn vom Standard abweichend. */
function MailText({ v, e, titel, marke }: { v: Vorlage; e: Einstellungen; titel?: string; marke?: string }) {
  const standard = MAIL_STANDARD[v.schluessel];
  const eigen = e.mailTexte.vorlagen[v.schluessel] ?? {};
  const angepasst = MAIL_FELDER.some((f) => standard[f.feld] !== undefined && eigen[f.feld]);
  return (
    <details id={`mail-${v.schluessel}`} className={titel ? "py-1" : "border-b border-linie py-3 last:border-b-0"}>
      <summary className="cursor-pointer">
        {titel ? (
          <span className="text-sm underline">{titel}</span>
        ) : (
          <>
            <span className="font-semibold">{v.titel}</span>
            {marke ? (
              <span className="ml-2">
                <Marke ton="hell">{marke}</Marke>
              </span>
            ) : null}
            <span className="block text-sm text-grau">{v.wann}</span>
          </>
        )}
        {angepasst ? <span className="ml-2 text-sm text-grau">angepasst</span> : null}
      </summary>
      <div className="mt-3 grid gap-3">
        {MAIL_FELDER.filter((f) => standard[f.feld] !== undefined).map((f) =>
          f.zeilen === 1 ? (
            <Feld key={f.feld} label={f.titel} name={`${v.schluessel}.${f.feld}`} wert={eigen[f.feld] || standard[f.feld]} />
          ) : (
            <Textfeld key={f.feld} label={f.titel} name={`${v.schluessel}.${f.feld}`} wert={eigen[f.feld] || standard[f.feld]} zeilen={f.zeilen} />
          ),
        )}
        <p className="text-sm text-grau">Platzhalter: {MAIL_PLATZHALTER_JE[v.schluessel].map((k) => `{${k}}`).join(", ")}</p>
      </div>
    </details>
  );
}
