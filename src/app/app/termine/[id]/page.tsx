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
import { Aktionen } from "@/components/mobil/aktionen";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { Zuteilen } from "@/components/mobil/zuteilen";
import { ablehnenAktion, absagenAktion, bestaetigenAktion, einplanenAktion, erledigtAktion, gegenvorschlagAktion, kundeVerknuepfen, notizInternSpeichern, verschiebenAktion } from "@/lib/aktionen/termine";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { weich } from "@/lib/fehler";
import { darf } from "@/lib/rollen";
import { naechsterSchritt, type SchrittArt } from "@/lib/termin-schritt";
import { freieRechnungen, kvsZumTermin, leistungNamen, terminZusatz } from "@/lib/termin-daten";
import { datumKurzText, datumZeit, euro, telHref, whatsappHref, zeit } from "@/lib/format";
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
 * Termin in der Werkstatt-App: Anrufen und WhatsApp, der nächste Schritt (`naechsterSchritt`) mit seinem Formular, alles
 * andere in zwei Listen zugeklappt mit dem Stand in der Zeile. Früher standen bis zu 13 Karten offen untereinander.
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
  const stand = auftragStand(t);
  const [zusatzBereich, zusatzListe, werkstatt] = await Promise.all([ZusatzBereich({ t, ort: "app" }), weich(zusatzZumTermin(id), [], "Zusatzarbeiten am Termin"), AusDerWerkstatt({ terminId: id, basis: "/app" })]);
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
    abholung: <AbholungBereich t={t} />,
    rechnung: <TerminRechnungen t={t} rechnungen={z.rechnungen} frei={frei} mitRechnungen={mitRechnungen} basis="/app/rechnungen" />,
  };
  const oben = schritt?.art ? SCHRITT_BEREICH[schritt.art] : null;
  const abgesagt = ["abgelehnt", "storniert"].includes(t.status);
  const kennzeichen = t.fahrzeug?.kennzeichen;
  const mitBezug = angebote.length || zahlung || t.notiz_kunde || t.notiz_intern;
  return (
    <>
      {/* Das Kennzeichen ist das, wonach man auf dem Hof sucht; ohne Auto steht die Arbeit da */}
      <MobilKopf
        titel={kennzeichen || t.leistung_name}
        zurueck="/app"
        aktion={<Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>}
      />
      <Inhalt>
        <Aktionen
          mehr={
            <>
              <DateiKnopf art="link" href={`/t/${t.token}`} className="knopf">Terminseite des Kunden</DateiKnopf>
              <TerminLoeschen id={t.id} status={t.status} ziel="/app" />
            </>
          }
        >
          {t.kunde?.telefon ? <a href={telHref(t.kunde.telefon)} className="knopf knopf-rahmen">Anrufen</a> : null}
          {/* Nachricht passend zum Stand (Bestätigung, Freigabe, fertig …), Texte unter Einstellungen → WhatsApp */}
          {t.kunde?.telefon ? (
            wa ? (
              <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "termin", t.id, wa.vorlage)} />
            ) : (
              <a href={whatsappHref(t.kunde.telefon)} className="knopf knopf-rahmen" rel="noopener noreferrer">WhatsApp</a>
            )
          ) : null}
        </Aktionen>

        {schritt ? (
          <Gruppe titel="Als Nächstes">
            <Karte className="hauptsache py-4">
              <h3 className="text-lg font-semibold">{schritt.titel}</h3>
              {schritt.text ? <p className="text-[0.9375rem] text-grau">{schritt.text}</p> : null}
              {oben ? (
                <div id={oben} className="mt-3 scroll-mt-24">
                  {bereiche[oben]}
                </div>
              ) : null}
            </Karte>
          </Gruppe>
        ) : null}

        <Gruppe titel="Termin, Kunde und Auto">
          <div className="grid gap-2">
            {/* Name und Fahrzeug führen in ihre Akten; dort steht alles, was nicht zu diesem Termin gehört */}
            <ul className="liste">
              <Zeile titel={t.beginn && t.ende ? `${datumKurzText(t.beginn)}, ${zeit(t.beginn)} bis ${zeit(t.ende)} Uhr` : "Noch ohne Termin"} unter={t.leistung_name} />
              <Zeile href={t.kunde && mitKunden ? `/app/kunden/${t.kunde.id}` : undefined} titel={t.kunde?.name ?? "ohne Kunden"} unter={t.kunde?.telefon || "keine Telefonnummer"} pfeil={Boolean(t.kunde && mitKunden)} nutzung="Kundenakte" />
              {t.fahrzeug ? <Zeile href={mitKunden ? `/app/fahrzeuge/${t.fahrzeug.id}` : undefined} titel={kennzeichen} unter={t.fahrzeug.marke_modell || "Fahrzeug"} pfeil={mitKunden} nutzung="Fahrzeugakte" /> : null}
            </ul>
            <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} kundeId={mitKunden ? t.kunde?.id : null} />
            <ZurueckgestelltHinweis fahrzeugId={t.fahrzeug?.id} terminId={t.id} akte={mitKunden} />
            {mitBezug ? (
              <Karte className="grid gap-2">
                {t.notiz_kunde ? <p className="whitespace-pre-line">„{t.notiz_kunde}“</p> : null}
                {t.notiz_intern ? <p className="text-[0.9375rem] text-grau">Intern: {t.notiz_intern}</p> : null}
                {angebote.length ? (
                  <p className="text-[0.9375rem]">
                    <span className="text-grau">Angebot: </span>
                    <AngebotPreise preise={t.angebot_preise} namen={angebotNamen} />
                  </p>
                ) : null}
                {zahlung ? (
                  <p className="text-[0.9375rem]">
                    <span className="text-grau">Anzahlung: </span>
                    <AnzahlungStand z={zahlung} />
                  </p>
                ) : null}
              </Karte>
            ) : null}
            {praemien.length ? (
              <Karte>
                <p className="font-semibold">Eingelöste Prämie{praemien.length > 1 ? "n" : ""}</p>
                <ul className="divide-y divide-linie">
                  {praemien.map((x) => (
                    <OffenePraemie key={x.id} e={x} />
                  ))}
                </ul>
              </Karte>
            ) : null}
          </div>
        </Gruppe>

        {/* Befunde, angeforderte Teile und Arbeitszeit aus der Team-App; ohne sie bleibt die Gruppe weg */}
        {werkstatt ? <Gruppe titel="Aus der Werkstatt">{werkstatt}</Gruppe> : null}

        <Gruppe titel="Auftrag">
          <div className="liste">
            {oben !== "termin" && t.status === "bestaetigt" ? (
              <Klappe id="termin" titel="Termin und Mitarbeiter" stand={t.mitarbeiter?.name ?? "niemand"}>
                {bereiche.termin}
              </Klappe>
            ) : null}
            {oben !== "auftrag" ? (
              <Klappe id="auftrag" titel="Werkstattauftrag" stand={stand === "kein" ? "noch keiner" : AUFTRAG_STAND_TEXT[stand]}>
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
            {abgesagt || t.status === "nicht_erschienen" ? null : (
              <Klappe id="ablaufplan" titel="Ablaufplan">
                <AblaufAmTermin terminId={t.id} ort="app" />
              </Klappe>
            )}
            {abgesagt ? null : (
              <Klappe id="formulare" titel="Formulare">
                <FormulareBereich terminId={t.id} />
              </Klappe>
            )}
            {oben !== "abholung" && t.beginn && ["bestaetigt", "erledigt"].includes(t.status) ? (
              <Klappe id="abholung" titel="Abholung" stand={t.abholung_am ? `ab ${datumZeit(t.abholung_am)}` : "nicht gesendet"}>
                {bereiche.abholung}
              </Klappe>
            ) : null}
            {kvs ? (
              <Klappe id="kostenvoranschlag" titel="Kostenvoranschlag" stand={kvs.verknuepft.map((k) => k.nummer ?? "Entwurf").join(", ")}>
                <KvAmTerminBereich terminId={t.id} ort="app" kvs={kvs} ohneZeit={t.status === "ungeplant"} />
              </Klappe>
            ) : null}
            {oben !== "rechnung" && mitRechnungen ? (
              <Klappe id="rechnung" titel="Rechnung" stand={rechnung ? [rechnung.nummer ?? "Entwurf", rechnung.status === "bezahlt" ? "bezahlt" : euro(rechnung.summe_brutto_cent)].join(" · ") : "noch keine"}>
                {bereiche.rechnung}
              </Klappe>
            ) : null}
          </div>
        </Gruppe>

        <Gruppe titel="Notizen und Verlauf">
          <div className="liste">
            <Klappe id="notiz" titel="Interne Notiz" stand={t.notiz_intern ? "eingetragen" : ""}>
              <Formular aktion={notizInternSpeichern.bind(null, t.id)} className="grid gap-3">
                <Textfeld label="Nur für die Werkstatt, der Kunde sieht sie nicht" name="notiz_intern" wert={t.notiz_intern} zeilen={3} />
                <Senden className="w-full" vorab="Gespeichert">Speichern</Senden>
              </Formular>
            </Klappe>
            {mitNotizen ? (
              <Klappe id="notizen" titel="Erinnerungen" stand={notizen.length ? String(notizen.length) : ""}>
                <ul className="-mx-4 divide-y divide-linie">
                  {notizen.map((n) => (
                    <li key={n.id}>
                      <NotizZeile n={n} href={`/app/notizen/${n.id}`} jetzt={jetzt} />
                    </li>
                  ))}
                </ul>
                <Link href={`/app/notizen/neu?termin=${t.id}`} className="knopf knopf-rahmen mt-2 w-full">Notiz anlegen</Link>
              </Klappe>
            ) : null}
            {z.fotos.some((f) => f.art !== "vorschaden") ? (
              <Klappe id="fotos" titel="Fotos" stand={String(z.fotos.filter((f) => f.art !== "vorschaden").length)}>
                <TerminFotos fotos={z.fotos} />
              </Klappe>
            ) : null}
            <Klappe id="verlauf" titel="Verlauf">
              <TerminVerlauf t={t} verlauf={z.verlauf} />
            </Klappe>
            {mitKunden ? (
              <Klappe id="kunde" titel={t.kunde ? "Anderen Kunden verknüpfen" : "Kunden verknüpfen"}>
                <TerminKundeAendern zuletzt={zuletzt} aktion={kundeVerknuepfen.bind(null, t.id)} />
              </Klappe>
            ) : null}
          </div>
        </Gruppe>
      </Inhalt>
    </>
  );
}
