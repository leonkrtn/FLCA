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
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Klappe } from "@/components/mobil/klappe";
import { Zeile } from "@/components/mobil/teile";
import { weich } from "@/lib/fehler";
import { naechsterSchritt, type SchrittArt } from "@/lib/termin-schritt";
import { zusatzZumTermin } from "@/lib/zusatz/daten";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, AUFTRAG_STAND_TON, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { datumLangText, datumZeit, telHref, zeit, datumKurzText } from "@/lib/format";
import { kalenderHref, kalLesen, kalWert } from "@/lib/kalender-ansicht";
import { kundenSuchen } from "@/lib/kunden";
import { darf } from "@/lib/rollen";
import { TERMIN_TON } from "@/lib/status";
import { freieRechnungen, kvsZumTermin, leistungNamen, terminZusatz } from "@/lib/termin-daten";
import { anfrageLage, einplanenVorgabe, STATUS_TEXT } from "@/lib/termine";
import { offeneEinloesungen } from "@/lib/treue/daten";
import { zahlungZumTermin } from "@/lib/zahlung/daten";
import { berlinDatum, berlinUhrzeit } from "@/lib/zeit";

/** Welcher Bereich der Seite zu welchem Schritt gehört (wie in der Werkstatt-App). */
const SCHRITT_BEREICH: Record<SchrittArt, "termin" | "auftrag" | "zusatz" | "abholung" | "rechnung"> = {
  anfrage: "termin",
  einplanen: "termin",
  abschliessen: "termin",
  auftrag: "auftrag",
  zusatz: "zusatz",
  abholung: "abholung",
  rechnung: "rechnung",
  rechnung_stellen: "rechnung",
  zahlung: "rechnung",
};

/** Terminseite am Rechner: oben links, was als Nächstes dran ist, darunter der Auftrag; rechts Kunde, Termin und Belege. */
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

  const mitKunden = darf(b.rolle, "kunden");
  const rechnung = z.rechnungen.find((r) => r.status !== "storniert" && !r.storno_zu);
  const zusatzListe = await weich(zusatzZumTermin(id), [], "Zusatzarbeiten am Termin");
  const schritt = naechsterSchritt(t, {
    tag: t.beginn ? berlinDatum(new Date(t.beginn)) : null,
    heute: berlinDatum(),
    rechnung: rechnung ? (rechnung.status as "entwurf" | "gestellt" | "bezahlt") : null,
    zusatzEntwurf: zusatzListe?.filter((x) => x.status === "entwurf").length ?? 0,
    zusatzOffen: zusatzListe?.filter((x) => x.status === "offen").length ?? 0,
    mitRechnungen,
  });
  const oben = schritt?.art ? SCHRITT_BEREICH[schritt.art] : null;
  const werkstatt = await AusDerWerkstatt({ terminId: t.id });
  const abgesagt = ["abgelehnt", "storniert"].includes(t.status);

  // Wie in der Werkstatt-App steht jeder Bereich genau einmal da: oben, wenn er dran ist, sonst an seinem Platz.
  const bereiche: Record<string, React.ReactNode> = {
    termin: (
      <>
        {haltAbgelaufen ? <p className="hinweis mb-3">Die Haltezeit ist abgelaufen. Der Slot ist eventuell schon an jemand anderen vergeben.</p> : null}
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
      </>
    ),
    auftrag: <AuftragBereich t={t} ort="admin" kal={kal} />,
    zusatz,
    abholung: <AbholungBereich t={t} />,
    rechnung: <TerminRechnungen t={t} rechnungen={z.rechnungen} frei={frei} mitRechnungen={mitRechnungen} basis="/admin/rechnungen" />,
  };
  const terminAenderbar = ["ungeplant", "angefragt", "bestaetigt"].includes(t.status);

  return (
    <>
      <Kopf
        zurueck={kal ? { href: kalenderHref(kal), text: "Kalender" } : { href: "/admin/termine", text: "Termine" }}
        titel={t.fahrzeug?.kennzeichen || t.leistung_name} marke={<Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>}
        mehr={
          <>
            <DateiKnopf art="link" href={`/t/${t.token}`} className="knopf">Terminseite des Kunden</DateiKnopf>
            {mitKunden && t.kunde ? <Link href={`/admin/kunden/${t.kunde.id}`} className="knopf">Kundenakte</Link> : null}
            <TerminLoeschen id={t.id} status={t.status} ziel="/admin/termine" kal={kal ? kalWert(kal) : undefined} />
          </>
        }
      >
        {t.auftrag_nummer ? <DateiKnopf art="datei" href={`/admin/termine/${t.id}/auftrag/pdf`} className="knopf knopf-rahmen">Auftrag drucken</DateiKnopf> : null}
      </Kopf>
      <div className="spalten">
        <div>
          {schritt ? (
            <Abschnitt titel="Als Nächstes" className="hauptsache">
              <p className="text-lg font-semibold">{schritt.titel}</p>
              {schritt.text ? <p className="text-grau">{schritt.text}</p> : null}
              {oben ? (
                <div id={oben} className="mt-4 scroll-mt-24">
                  {bereiche[oben]}
                </div>
              ) : null}
            </Abschnitt>
          ) : null}

          {werkstatt ? (
            <Abschnitt titel="Aus der Werkstatt" flach>
              {werkstatt}
            </Abschnitt>
          ) : null}

          {oben !== "auftrag" ? (
            <Abschnitt titel="Werkstattauftrag" id="auftrag" aktion={<Marke ton={AUFTRAG_STAND_TON[stand]}>{stand === "kein" ? "noch keiner" : AUFTRAG_STAND_TEXT[stand]}</Marke>}>
              {bereiche.auftrag}
            </Abschnitt>
          ) : null}

          {zusatz && oben !== "zusatz" ? (
            <Abschnitt titel="Zusatzarbeiten" id="zusatz">
              {zusatz}
            </Abschnitt>
          ) : null}

          {/* Selten gebraucht: eine Liste zum Aufklappen statt sieben offener Kästen */}
          <Abschnitt titel="Mehr zum Auftrag" flach>
            <div className="liste">
              <Klappe id="annahme" titel="Fahrzeugannahme" stand={t.annahme?.tank || t.km_stand != null ? "eingetragen" : ""}>
                <AnnahmeFormular t={t} fotos={z.fotos} />
              </Klappe>
              {abgesagt || t.status === "nicht_erschienen" ? null : (
                <Klappe id="ablaufplan" titel="Ablaufplan">
                  <AblaufAmTermin terminId={t.id} />
                </Klappe>
              )}
              {abgesagt ? null : (
                <Klappe id="formulare" titel="Formulare">
                  <FormulareBereich terminId={t.id} />
                </Klappe>
              )}
              {z.fotos.some((f) => f.art !== "vorschaden") ? (
                <Klappe id="fotos" titel="Fotos" stand={String(z.fotos.filter((f) => f.art !== "vorschaden").length)}>
                  <TerminFotos fotos={z.fotos} />
                </Klappe>
              ) : null}
              <Klappe id="verlauf" titel="Verlauf">
                <TerminVerlauf t={t} verlauf={z.verlauf} />
              </Klappe>
            </div>
          </Abschnitt>

          {darf(b.rolle, "notizen") ? <NotizenAbschnitt b={b} terminId={t.id} /> : null}
        </div>

        <div>
          <Abschnitt titel="Termin, Kunde und Auto" flach>
            <div className="grid gap-2">
              <ul className="liste">
                <Zeile
                  titel={t.beginn && t.ende ? `${datumKurzText(t.beginn)}, ${zeit(t.beginn)} bis ${zeit(t.ende)} Uhr` : "Noch ohne Termin"}
                  unter={[t.leistung_name, t.quelle === "website" ? "über die Website" : ""].filter(Boolean).join(" · ")}
                />
                <Zeile href={t.kunde && mitKunden ? `/admin/kunden/${t.kunde.id}` : undefined} titel={t.kunde?.name ?? "ohne Kunden"} unter={t.kunde?.email || "keine E-Mail"} pfeil={Boolean(t.kunde && mitKunden)} />
                {t.fahrzeug ? <Zeile href={mitKunden ? `/admin/fahrzeuge/${t.fahrzeug.id}` : undefined} titel={t.fahrzeug.kennzeichen} unter={t.fahrzeug.marke_modell || "Fahrzeug"} pfeil={mitKunden} /> : null}
                {t.kunde?.telefon ? <Zeile titel="Telefon" rechts={<a href={telHref(t.kunde.telefon)} className="zahlen font-semibold hover:underline">{t.kunde.telefon}</a>} /> : null}
                {mitKunden ? (
                  <li>
                    <Klappe id="kunde" titel={t.kunde ? "Anderen Kunden verknüpfen" : "Kunden verknüpfen"}>
                      <TerminKundeAendern zuletzt={zuletzt} aktion={kundeVerknuepfen.bind(null, t.id)} />
                    </Klappe>
                  </li>
                ) : null}
              </ul>
              <ZurueckgestelltHinweis fahrzeugId={t.fahrzeug?.id} terminId={t.id} akte={mitKunden} />
              <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} kundeId={mitKunden ? t.kunde?.id : null} />
              {t.notiz_kunde || angebotPreise.length || zahlung ? (
                <div className="karte grid gap-2 bg-weiss p-4">
                  {t.notiz_kunde ? <p className="whitespace-pre-line">„{t.notiz_kunde}“</p> : null}
                  {angebotPreise.length ? (
                    <p>
                      <span className="text-grau">Angebot: </span>
                      <AngebotPreise preise={t.angebot_preise} namen={angebotNamen} />
                    </p>
                  ) : null}
                  {zahlung ? (
                    <p>
                      <span className="text-grau">Anzahlung: </span>
                      <AnzahlungStand z={zahlung} />
                    </p>
                  ) : null}
                </div>
              ) : null}
              {praemien.length ? (
                <div className="karte bg-weiss px-4 py-3">
                  <p className="font-semibold">Eingelöste Prämie{praemien.length > 1 ? "n" : ""}</p>
                  <ul className="divide-y divide-linie">
                    {praemien.map((x) => (
                      <OffenePraemie key={x.id} e={x} />
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </Abschnitt>

          {oben !== "termin" && terminAenderbar ? <Abschnitt titel="Termin" id="termin">{bereiche.termin}</Abschnitt> : null}
          <Abschnitt titel="Mitarbeiter und interne Notiz">
            <Formular aktion={detailsSpeichern.bind(null, t.id)} className="grid gap-3">
              <Auswahl label="Mitarbeiter" name="zugewiesen_an" wert={t.zugewiesen_an} leer="niemand" optionen={z.team.map((p) => [p.id, p.name || "ohne Namen"])} />
              <Textfeld label="Interne Notiz" name="notiz_intern" wert={t.notiz_intern} zeilen={3} />
              <Senden vorab="Gespeichert">Speichern</Senden>
            </Formular>
          </Abschnitt>
          {oben !== "abholung" && t.beginn && ["bestaetigt", "erledigt"].includes(t.status) ? (
            <Abschnitt titel="Abholung" id="abholung">
              {bereiche.abholung}
            </Abschnitt>
          ) : null}
          {kvs ? (
            <Abschnitt titel="Kostenvoranschlag">
              <KvAmTerminBereich terminId={t.id} ort="admin" kvs={kvs} ohneZeit={t.status === "ungeplant"} />
            </Abschnitt>
          ) : null}
          {oben !== "rechnung" ? (
            <Abschnitt titel="Rechnung" id="rechnung">
              {bereiche.rechnung}
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
