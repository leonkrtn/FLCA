import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { notFound } from "next/navigation";
import { AblaufAmTermin } from "@/components/admin/ablauf-termin";
import { AbholungBereich } from "@/components/admin/abholung";
import { FormulareBereich } from "@/components/admin/formulare-bereich";
import { AnnahmeFormular, AuftragBereich, KvAmTerminBereich } from "@/components/admin/auftrag";
import { TerminAktionen } from "@/components/admin/termin-aktionen";
import { TerminLoeschen } from "@/components/admin/termin-loeschen";
import { ZusatzBereich } from "@/components/admin/zusatz-bereich";
import { AusDerWerkstatt } from "@/components/admin/werkstatt-meldungen";
import { FahrzeugHinweis, ZurueckgestelltHinweis } from "@/components/admin/fahrzeug-hinweis";
import { OffenePraemie } from "@/components/admin/einloesung-knoepfe";
import { NotizZeile } from "@/components/admin/notizen";
import { TerminKundeAendern } from "@/components/admin/termin-kunde-aendern";
import { AngebotPreise, AnzahlungStand, TerminFotos, TerminRechnungen, TerminVerlauf } from "@/components/admin/termin-teile";
import { Marke, Textfeld } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Klappe } from "@/components/mobil/klappe";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { Zuteilen } from "@/components/mobil/zuteilen";
import { ablehnenAktion, absagenAktion, bestaetigenAktion, einplanenAktion, erledigtAktion, gegenvorschlagAktion, kundeVerknuepfen, notizInternSpeichern, verschiebenAktion } from "@/lib/aktionen/termine";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { weich } from "@/lib/fehler";
import { darf } from "@/lib/rollen";
import { naechsterSchritt, type SchrittArt } from "@/lib/termin-schritt";
import { freieRechnungen, kvsZumTermin, leistungNamen, terminZusatz } from "@/lib/termin-daten";
import { datumLangText, datumZeit, euro, telHref, whatsappHref, zeit } from "@/lib/format";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import { whatsappVermerken } from "@/lib/aktionen/whatsapp";
import { terminWhatsapp } from "@/lib/whatsapp-daten";
import { TERMIN_TON } from "@/lib/status";
import { kundenSuchen } from "@/lib/kunden";
import { notizenLaden } from "@/lib/notizen";
import { offeneEinloesungen } from "@/lib/treue/daten";
import { zahlungZumTermin } from "@/lib/zahlung/daten";
import { anfrageLage, einplanenVorgabe, STATUS_TEXT } from "@/lib/termine";
import { berlinDatum, berlinUhrzeit, jetztMs } from "@/lib/zeit";
import { zusatzZumTermin } from "@/lib/zusatz/daten";

/** Welcher Bereich der Seite zu welchem Schritt gehört. */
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

/**
 * Termin in der Werkstatt-App: Kunde, darunter der nächste Schritt (`naechsterSchritt`) mit seinem Formular, alles
 * andere zugeklappt mit dem Stand in der Zeile. Früher standen bis zu 13 Karten offen untereinander.
 */
export default async function AppTermin({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("termine");
  const { id } = await params;
  const t = await auftragLaden(id);
  if (!t) notFound();
  const mitRechnungen = darf(b.rolle, "rechnungen");
  const mitKunden = darf(b.rolle, "kunden");
  const mitNotizen = darf(b.rolle, "notizen");
  const angebote = Object.keys(t.angebot_preise ?? {});
  const [lage, z, kvs, wa, vorgabe, zuletzt, frei, praemien, zahlung, angebotNamen, notizen] = await Promise.all([
    t.status === "angefragt" ? anfrageLage(t) : Promise.resolve(undefined),
    terminZusatz(id),
    mitRechnungen ? kvsZumTermin(id, t.kunde?.id ?? null) : Promise.resolve(null),
    terminWhatsapp(t),
    t.beginn ? Promise.resolve(null) : einplanenVorgabe(t),
    mitKunden ? kundenSuchen("", 8) : Promise.resolve([]),
    mitRechnungen ? freieRechnungen(t.kunde?.id ?? null) : Promise.resolve([]),
    mitKunden ? offeneEinloesungen(t.kunde?.id) : Promise.resolve([]),
    zahlungZumTermin(id),
    leistungNamen(angebote),
    mitNotizen ? weich(notizenLaden(b, { terminId: id, limit: 20 }), [], "Notizen am Termin") : Promise.resolve([]),
  ]);
  const jetzt = jetztMs();
  const fahrzeugText = [t.fahrzeug?.kennzeichen, t.fahrzeug?.marke_modell].filter(Boolean).join(" · ");
  const stand = auftragStand(t);
  const [zusatzBereich, zusatzListe] = await Promise.all([ZusatzBereich({ t, ort: "app" }), weich(zusatzZumTermin(id), [], "Zusatzarbeiten am Termin")]);
  const rechnung = z.rechnungen.find((r) => r.status !== "storniert" && !r.storno_zu);
  const zusatzEntwurf = zusatzListe?.filter((x) => x.status === "entwurf").length ?? 0;
  const zusatzOffen = zusatzListe?.filter((x) => x.status === "offen").length ?? 0;
  const schritt = naechsterSchritt(t, {
    tag: t.beginn ? berlinDatum(new Date(t.beginn)) : null,
    heute: berlinDatum(),
    rechnung: rechnung ? (rechnung.status as "entwurf" | "gestellt" | "bezahlt") : null,
    zusatzEntwurf,
    zusatzOffen,
    mitRechnungen,
  });

  // Jeder Bereich steht genau einmal auf der Seite: oben, wenn er dran ist, sonst zugeklappt an seinem Platz.
  const bereiche: Record<string, React.ReactNode> = {
    termin: (
      <div className="grid gap-4">
        <TerminAktionen
          gross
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
          vorschlagOffen={t.status === "angefragt" && t.vorschlag_am ? "Vorschlag ist beim Kunden, er sagt über seinen Link zu oder ab." : undefined}
          team={z.team}
          person={t.zugewiesen_an}
          dauer={vorgabe?.dauer}
          auftragBleibt={Boolean(t.auftrag_nummer) && t.auftrag_status === "offen"}
        />
        {["angefragt", "bestaetigt"].includes(t.status) ? (
          <div>
            <p className="label">Mitarbeiter</p>
            <Zuteilen terminId={t.id} person={t.zugewiesen_an} team={z.team} />
          </div>
        ) : null}
      </div>
    ),
    auftrag: <AuftragBereich t={t} ort="app" />,
    zusatz: zusatzBereich,
    abholung: <AbholungBereich t={t} gross />,
    rechnung: <TerminRechnungen t={t} rechnungen={z.rechnungen} frei={frei} mitRechnungen={mitRechnungen} basis="/app/rechnungen" />,
  };
  const oben = schritt?.art ? SCHRITT_BEREICH[schritt.art] : null;
  const abgesagt = ["abgelehnt", "storniert"].includes(t.status);
  return (
    <>
      <MobilKopf
        titel={t.leistung_name}
        unter={t.beginn && t.ende ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)}–${zeit(t.ende)} Uhr` : "noch ohne Termin"}
        zurueck="/app"
        herkunft
        aktion={<Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>}
      />
      <div className="grid gap-2 p-2">
        <Karte>
          {/* Name und Fahrzeug führen in ihre Akten; dort steht alles, was nicht zu diesem Termin gehört */}
          {t.kunde && mitKunden ? (
            <Link href={`/app/kunden/${t.kunde.id}`} data-nutzung="Kundenakte" className="flex min-h-11 items-center justify-between gap-3 text-lg font-semibold active:bg-papier">
              <span className="min-w-0 truncate">{t.kunde.name}</span>
              <span aria-hidden className="shrink-0 text-grau">›</span>
            </Link>
          ) : (
            <p className="text-lg font-semibold">{t.kunde?.name ?? "ohne Kunden"}</p>
          )}
          {t.fahrzeug && mitKunden ? (
            <Link href={`/app/fahrzeuge/${t.fahrzeug.id}`} data-nutzung="Fahrzeugakte" className="flex min-h-11 items-center justify-between gap-3 text-grau active:bg-papier">
              <span className="min-w-0 truncate">{fahrzeugText}</span>
              <span aria-hidden className="shrink-0">›</span>
            </Link>
          ) : (
            <p className="text-grau">{fahrzeugText}</p>
          )}
          <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} kundeId={mitKunden ? t.kunde?.id : null} className="mt-2" />
          <ZurueckgestelltHinweis fahrzeugId={t.fahrzeug?.id} terminId={t.id} akte={mitKunden} className="mt-2" />
          {t.notiz_kunde ? <p className="mt-2 whitespace-pre-line">„{t.notiz_kunde}“</p> : null}
          {t.notiz_intern ? <p className="mt-2 text-sm text-grau">Intern: {t.notiz_intern}</p> : null}
          {angebote.length ? (
            <p className="mt-2 text-sm">
              <span className="text-grau">Angebot: </span>
              <AngebotPreise preise={t.angebot_preise} namen={angebotNamen} />
            </p>
          ) : null}
          {zahlung ? (
            <p className="mt-2 text-sm">
              <span className="text-grau">Anzahlung: </span>
              <AnzahlungStand z={zahlung} />
            </p>
          ) : null}
          {t.kunde?.telefon ? (
            <div className="mt-3 knopfreihe">
              <a href={telHref(t.kunde.telefon)} className="knopf knopf-rahmen">Anrufen</a>
              {/* Nachricht passend zum Stand (Bestätigung, Freigabe, fertig …), Texte unter Einstellungen → WhatsApp */}
              {wa ? (
                <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "termin", t.id, wa.vorlage)} />
              ) : (
                <a href={whatsappHref(t.kunde.telefon)} className="knopf knopf-rahmen" rel="noopener noreferrer">WhatsApp</a>
              )}
            </div>
          ) : null}
          {praemien.length ? (
            <div className="mt-3 border-t border-linie pt-3">
              <p className="mb-1 text-sm font-semibold">Eingelöste Prämie{praemien.length > 1 ? "n" : ""} des Kunden</p>
              <ul className="-mx-4 divide-y divide-linie">
                {praemien.map((x) => (
                  <OffenePraemie key={x.id} e={x} />
                ))}
              </ul>
            </div>
          ) : null}
          {mitKunden ? <TerminKundeAendern hatKunde={Boolean(t.kunde)} zuletzt={zuletzt} aktion={kundeVerknuepfen.bind(null, t.id)} /> : null}
        </Karte>
        {schritt ? (
          <Karte className={schritt.art ? "border-l-4 border-tinte" : ""}>
            <h2 className="font-semibold">{schritt.titel}</h2>
            {schritt.text ? <p className="text-sm text-grau">{schritt.text}</p> : null}
            {oben ? (
              <div id={oben} className="mt-3 scroll-mt-28">
                {bereiche[oben]}
              </div>
            ) : null}
          </Karte>
        ) : null}
        {/* Befunde, angeforderte Teile und Arbeitszeit aus der Team-App; ohne sie bleibt die Karte weg */}
        <div className="karte bg-weiss px-4 py-3 empty:hidden">
          <AusDerWerkstatt terminId={t.id} basis="/app" titel="Aus der Werkstatt" />
        </div>
        {oben !== "termin" && t.status === "bestaetigt" ? (
          <Klappe id="termin" titel="Termin ändern oder abschließen" stand={t.mitarbeiter?.name}>
            {bereiche.termin}
          </Klappe>
        ) : null}
        {oben !== "auftrag" ? (
          <Klappe id="auftrag" titel="Werkstattauftrag" stand={stand === "kein" ? "" : AUFTRAG_STAND_TEXT[stand]}>
            {bereiche.auftrag}
          </Klappe>
        ) : null}
        {oben !== "zusatz" && zusatzBereich ? (
          <Klappe id="zusatz" titel="Zusatzarbeiten" stand={zusatzOffen ? `${zusatzOffen} beim Kunden` : zusatzListe?.length ? `${zusatzListe.length} eingetragen` : ""}>
            {zusatzBereich}
          </Klappe>
        ) : null}
        <Klappe id="annahme" titel="Fahrzeugannahme" stand={t.annahme?.tank || t.km_stand != null ? "eingetragen" : ""}>
          <AnnahmeFormular t={t} fotos={z.fotos} kompakt />
        </Klappe>
        {abgesagt ? null : (
          <Klappe id="formulare" titel="Formulare">
            <FormulareBereich terminId={t.id} />
          </Klappe>
        )}
        {abgesagt || t.status === "nicht_erschienen" ? null : (
          <Klappe id="ablaufplan" titel="Ablaufplan">
            <AblaufAmTermin terminId={t.id} ort="app" />
          </Klappe>
        )}
        {oben !== "abholung" && t.beginn && ["bestaetigt", "erledigt"].includes(t.status) ? (
          <Klappe id="abholung" titel="Abholung" stand={t.abholung_am ? `ab ${datumZeit(t.abholung_am)}` : ""}>
            {bereiche.abholung}
          </Klappe>
        ) : null}
        {kvs ? (
          <Klappe id="kostenvoranschlag" titel="Kostenvoranschlag" stand={kvs.verknuepft.map((k) => k.nummer ?? "Entwurf").join(", ")}>
            <KvAmTerminBereich terminId={t.id} ort="app" kvs={kvs} ohneZeit={t.status === "ungeplant"} />
          </Klappe>
        ) : null}
        {oben !== "rechnung" && mitRechnungen ? (
          <Klappe id="rechnung" titel="Rechnung" stand={rechnung ? [rechnung.nummer ?? "Entwurf", euro(rechnung.summe_brutto_cent), rechnung.status === "bezahlt" ? "bezahlt" : ""].filter(Boolean).join(" · ") : ""}>
            {bereiche.rechnung}
          </Klappe>
        ) : null}
        <Klappe id="notiz" titel="Interne Notiz" stand={t.notiz_intern ? "eingetragen" : ""}>
          <Formular aktion={notizInternSpeichern.bind(null, t.id)} className="grid gap-3">
            <Textfeld label="Nur für die Werkstatt, der Kunde sieht sie nicht" name="notiz_intern" wert={t.notiz_intern} zeilen={3} />
            <Senden className="w-full" vorab="Gespeichert">Speichern</Senden>
          </Formular>
        </Klappe>
        {z.fotos.some((f) => f.art !== "vorschaden") ? (
          <Klappe id="fotos" titel="Fotos" stand={String(z.fotos.filter((f) => f.art !== "vorschaden").length)}>
            <TerminFotos fotos={z.fotos} />
          </Klappe>
        ) : null}
        {mitNotizen ? (
          <Klappe id="notizen" titel="Notizen und Erinnerungen" stand={notizen.length ? String(notizen.length) : ""}>
            <ul className="divide-y divide-linie">
              {notizen.map((n) => (
                <li key={n.id}>
                  <NotizZeile n={n} href={`/app/notizen/${n.id}`} jetzt={jetzt} />
                </li>
              ))}
            </ul>
            <Link href={`/app/notizen/neu?termin=${t.id}`} className="knopf knopf-rahmen mt-2 w-full">Notiz anlegen</Link>
          </Klappe>
        ) : null}
        <Klappe id="verlauf" titel="Verlauf">
          <TerminVerlauf t={t} verlauf={z.verlauf} />
        </Klappe>
        <div className="grid gap-2 px-2 pt-3">
          <DateiKnopf art="link" href={`/t/${t.token}`} className="knopf knopf-rahmen w-full">Terminseite des Kunden</DateiKnopf>
          <TerminLoeschen id={t.id} status={t.status} ziel="/app" gross />
        </div>
      </div>
    </>
  );
}
