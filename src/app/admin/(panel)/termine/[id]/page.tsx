import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { AblaufAmTermin } from "@/components/admin/ablauf-termin";
import { AbholungBereich } from "@/components/admin/abholung";
import { AnnahmeFormular, AuftragBereich, KvAmTerminBereich } from "@/components/admin/auftrag";
import { Formular, Senden } from "@/components/admin/formular";
import { NotizenAbschnitt } from "@/components/admin/notizen";
import { TerminAktionen } from "@/components/admin/termin-aktionen";
import { ZusatzBereich } from "@/components/admin/zusatz-bereich";
import { AusDerWerkstatt } from "@/components/admin/werkstatt-meldungen";
import { OffenePraemie } from "@/components/admin/einloesung-knoepfe";
import { FormulareBereich } from "@/components/admin/formulare-bereich";
import { FahrzeugHinweis, ZurueckgestelltHinweis } from "@/components/admin/fahrzeug-hinweis";
import { TerminKundeAendern } from "@/components/admin/termin-kunde-aendern";
import { TerminLoeschen } from "@/components/admin/termin-loeschen";
import { AngebotPreise, AnzahlungStand, TerminFotos, TerminRechnungen, TerminVerlauf } from "@/components/admin/termin-teile";
import { Abschnitt, Auswahl, Kopf, Marke, Textfeld } from "@/components/admin/ui";
import {
  ablehnenAktion,
  absagenAktion,
  bestaetigenAktion,
  detailsSpeichern,
  einplanenAktion,
  erledigtAktion,
  gegenvorschlagAktion,
  kundeVerknuepfen,
  verschiebenAktion,
} from "@/lib/aktionen/termine";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, AUFTRAG_STAND_TON, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { datumLangText, datumZeit, telHref, zeit } from "@/lib/format";
import { kalenderHref, kalLesen, kalWert } from "@/lib/kalender-ansicht";
import { kundenSuchen } from "@/lib/kunden";
import { darf } from "@/lib/rollen";
import { TERMIN_TON } from "@/lib/status";
import { freieRechnungen, kvsZumTermin, leistungNamen, terminZusatz } from "@/lib/termin-daten";
import { anfrageLage, einplanenVorgabe, STATUS_TEXT } from "@/lib/termine";
import { offeneEinloesungen } from "@/lib/treue/daten";
import { zahlungZumTermin } from "@/lib/zahlung/daten";
import { berlinDatum, berlinUhrzeit } from "@/lib/zeit";

export default async function TerminDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kal?: string }> }) {
  const b = await benutzerMitRecht("termine");
  const { id } = await params;
  // Aus dem Kalender geöffnet: „Zurück“ und Löschen führen in genau diese Ansicht
  const kal = kalLesen((await searchParams).kal);
  const t = await auftragLaden(id);
  if (!t) notFound();
  const mitRechnungen = darf(b.rolle, "rechnungen");
  const [z, zuletzt, frei, lage, kvs, vorgabe, praemien, zahlung] = await Promise.all([
    terminZusatz(id),
    darf(b.rolle, "kunden") ? kundenSuchen("", 8) : Promise.resolve([]),
    mitRechnungen ? freieRechnungen(t.kunde?.id ?? null) : Promise.resolve([]),
    t.status === "angefragt" ? anfrageLage(t) : Promise.resolve(undefined),
    mitRechnungen ? kvsZumTermin(id, t.kunde?.id ?? null) : Promise.resolve(null),
    t.beginn ? Promise.resolve(null) : einplanenVorgabe(t),
    // Eingelöste Prämien des Kunden: beim Termin ausgeben oder in die Rechnung nehmen
    darf(b.rolle, "kunden") ? offeneEinloesungen(t.kunde?.id) : Promise.resolve([]),
    zahlungZumTermin(id),
  ]);
  const stand = auftragStand(t);
  // Vorab ausgewertet: Ohne erteilten Auftrag und ohne Einträge gibt es auch die Überschrift nicht
  const zusatz = await ZusatzBereich({ t, ort: "admin" });
  const angebotPreise = Object.keys(t.angebot_preise ?? {});
  const angebotNamen = await leistungNamen(angebotPreise);
  // Anfragen zu einer belegten Zeit halten von Anfang an nichts; dort ist der Hinweis überflüssig.
  const haltAbgelaufen = t.status === "angefragt" && t.wunschzeit_frei !== false && t.halten_bis && new Date(t.halten_bis) < new Date();
  const vorschlagOffen =
    t.status === "angefragt" && t.vorschlag_am && t.beginn
      ? `Vorschlag ${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr ist beim Kunden (gesendet ${datumZeit(t.vorschlag_am)}${t.wunsch_beginn ? `, Wunsch war ${datumLangText(t.wunsch_beginn)}, ${zeit(t.wunsch_beginn)} Uhr` : ""}). Er sagt über seinen Link zu oder ab.`
      : undefined;

  return (
    <>
      <Kopf
        zurueck={kal ? { href: kalenderHref(kal), text: "Kalender" } : { href: "/admin/termine", text: "Termine" }}
        titel={t.leistung_name}
        unter={
          <span className="flex flex-wrap items-center gap-2">
            <Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>
            {stand !== "kein" ? <Marke ton={AUFTRAG_STAND_TON[stand]}>{`Auftrag ${AUFTRAG_STAND_TEXT[stand].toLowerCase()}`}</Marke> : null}
            <span>
              {t.beginn && t.ende ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} bis ${zeit(t.ende)} Uhr` : "noch ohne Termin"} ·{" "}
              {t.quelle === "website" ? "über die Website" : "eingetragen"}
            </span>
          </span>
        }
      >
        <TerminLoeschen id={t.id} status={t.status} ziel="/admin/termine" kal={kal ? kalWert(kal) : undefined} />
      </Kopf>
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <Abschnitt titel="Kunde">
            <dl className="grid gap-y-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <dt className="text-grau">Name</dt>
              <dd>
                {t.kunde ? (
                  <Link href={`/admin/kunden/${t.kunde.id}`} className="font-semibold hover:underline">
                    {t.kunde.name}
                  </Link>
                ) : "–"}
              </dd>
              <dt className="text-grau">Telefon</dt>
              <dd>{t.kunde?.telefon ? <a href={telHref(t.kunde.telefon)} className="underline">{t.kunde.telefon}</a> : "–"}</dd>
              <dt className="text-grau">E-Mail</dt>
              <dd className="break-all">{t.kunde?.email || "–"}</dd>
              <dt className="text-grau">Fahrzeug</dt>
              <dd>
                {t.fahrzeug ? [t.fahrzeug.kennzeichen, t.fahrzeug.marke_modell].filter(Boolean).join(", ") : "–"}
                {t.fahrzeug && darf(b.rolle, "kunden") ? <> · <Link href={`/admin/fahrzeuge/${t.fahrzeug.id}`} className="underline">Fahrzeugakte</Link></> : null}
                <ZurueckgestelltHinweis fahrzeugId={t.fahrzeug?.id} terminId={t.id} akte={darf(b.rolle, "kunden")} className="mt-1" />
                <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} kundeId={darf(b.rolle, "kunden") ? t.kunde?.id : null} className="mt-1" />
              </dd>
              {angebotPreise.length ? (
                <>
                  <dt className="text-grau">Angebot</dt>
                  <dd>
                    <AngebotPreise preise={t.angebot_preise} namen={angebotNamen} />
                  </dd>
                </>
              ) : null}
              {zahlung ? (
                <>
                  <dt className="text-grau">Anzahlung</dt>
                  <dd>
                    <AnzahlungStand z={zahlung} />
                  </dd>
                </>
              ) : null}
              {t.notiz_kunde ? (
                <>
                  <dt className="text-grau">Nachricht</dt>
                  <dd className="whitespace-pre-line">{t.notiz_kunde}</dd>
                </>
              ) : null}
            </dl>
            {darf(b.rolle, "kunden") ? <TerminKundeAendern hatKunde={Boolean(t.kunde)} zuletzt={zuletzt} aktion={kundeVerknuepfen.bind(null, t.id)} /> : null}
            {praemien.length ? (
              <div className="mt-4 border-t border-linie pt-3">
                <p className="mb-1 text-sm font-semibold">Eingelöste Prämie{praemien.length > 1 ? "n" : ""} des Kunden</p>
                <ul className="-mx-4 divide-y divide-linie md:-mx-6">
                  {praemien.map((x) => (
                    <OffenePraemie key={x.id} e={x} />
                  ))}
                </ul>
              </div>
            ) : null}
          </Abschnitt>

          <Abschnitt titel="Werkstattauftrag">
            <AuftragBereich t={t} ort="admin" kal={kal} />
          </Abschnitt>

          {zusatz ? (
            <Abschnitt titel="Zusatzarbeiten" id="zusatz">
              {zusatz}
            </Abschnitt>
          ) : null}

          {["abgelehnt", "storniert"].includes(t.status) ? null : (
            <Abschnitt titel="Formulare">
              <FormulareBereich terminId={t.id} />
            </Abschnitt>
          )}

          {["abgelehnt", "storniert", "nicht_erschienen"].includes(t.status) ? null : (
            <Abschnitt titel="Ablaufplan">
              <AblaufAmTermin terminId={t.id} />
            </Abschnitt>
          )}

          <Abschnitt titel="Fahrzeugannahme">
            <AnnahmeFormular t={t} fotos={z.fotos} />
          </Abschnitt>

          <Abschnitt titel="Werkstatt">
            <div className="mb-6 empty:hidden">
              <AusDerWerkstatt terminId={t.id} />
            </div>
            <Formular aktion={detailsSpeichern.bind(null, t.id)} className="grid gap-4 sm:grid-cols-2">
              <Auswahl label="Mitarbeiter" name="zugewiesen_an" wert={t.zugewiesen_an} leer="niemand" optionen={z.team.map((p) => [p.id, p.name || "ohne Namen"])} />
              <Textfeld label="Interne Notiz" name="notiz_intern" wert={t.notiz_intern} zeilen={3} className="sm:col-span-2" />
              <div className="sm:col-span-2">
                <Senden vorab="Gespeichert">Speichern</Senden>
              </div>
            </Formular>
            <div className="mt-6 empty:hidden">
              <TerminFotos fotos={z.fotos} />
            </div>
          </Abschnitt>

          {darf(b.rolle, "notizen") ? <NotizenAbschnitt b={b} terminId={t.id} /> : null}

          <Abschnitt titel="Verlauf">
            <TerminVerlauf t={t} verlauf={z.verlauf} />
          </Abschnitt>
        </div>

        <div>
          <Abschnitt titel={t.status === "ungeplant" ? "Termin" : "Entscheidung"}>
            {haltAbgelaufen ? <p className="mb-3 text-sm text-warnung">Die Haltezeit ist abgelaufen. Der Slot ist eventuell schon an jemand anderen vergeben.</p> : null}
            <TerminAktionen
              status={t.status}
              datum={t.beginn ? berlinDatum(new Date(t.beginn)) : (vorgabe?.datum ?? "")}
              uhrzeit={t.beginn ? berlinUhrzeit(new Date(t.beginn)) : (vorgabe?.uhrzeit ?? "")}
              aktionen={{
                bestaetigen: bestaetigenAktion.bind(null, t.id),
                ablehnen: ablehnenAktion.bind(null, t.id),
                absagen: absagenAktion.bind(null, t.id),
                verschieben: verschiebenAktion.bind(null, t.id),
                erledigt: erledigtAktion.bind(null, t.id),
                gegenvorschlag: gegenvorschlagAktion.bind(null, t.id),
                einplanen: einplanenAktion.bind(null, t.id),
              }}
              lage={lage}
              vorschlagOffen={vorschlagOffen}
              team={z.team}
              person={t.zugewiesen_an}
              dauer={vorgabe?.dauer}
              auftragBleibt={Boolean(t.auftrag_nummer) && t.auftrag_status === "offen"}
            />
            {!["ungeplant", "angefragt", "bestaetigt"].includes(t.status) ? <p className="text-grau">Keine offene Entscheidung.</p> : null}
          </Abschnitt>
          {t.beginn && ["bestaetigt", "erledigt"].includes(t.status) ? (
            <Abschnitt titel="Abholung">
              <AbholungBereich t={t} />
            </Abschnitt>
          ) : null}
          {kvs ? (
            <Abschnitt titel="Kostenvoranschlag">
              <KvAmTerminBereich terminId={t.id} ort="admin" kvs={kvs} ohneZeit={t.status === "ungeplant"} />
            </Abschnitt>
          ) : null}
          <Abschnitt titel="Rechnung">
            <TerminRechnungen t={t} rechnungen={z.rechnungen} frei={frei} mitRechnungen={mitRechnungen} basis="/admin/rechnungen" />
          </Abschnitt>
          <p className="px-1 text-sm text-grau">
            Link für den Kunden: <a href={`/t/${t.token}`} className="underline" target="_blank" rel="noopener">Terminseite</a>
          </p>
        </div>
      </div>
    </>
  );
}
