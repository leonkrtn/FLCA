import Link from "next/link";
import { Senden } from "@/components/admin/formular";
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
import { Marke } from "@/components/admin/ui";
import { Klappe } from "@/components/mobil/klappe";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { Zuteilen } from "@/components/mobil/zuteilen";
import { ablehnenAktion, absagenAktion, bestaetigenAktion, einplanenAktion, erledigtAktion, gegenvorschlagAktion, rechnungAusTermin, verschiebenAktion } from "@/lib/aktionen/termine";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { weich } from "@/lib/fehler";
import { darf } from "@/lib/rollen";
import { naechsterSchritt, type SchrittArt } from "@/lib/termin-schritt";
import { kvsZumTermin, terminZusatz } from "@/lib/termin-daten";
import { datumLangText, datumZeit, euro, telHref, whatsappHref, zeit } from "@/lib/format";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import { whatsappVermerken } from "@/lib/aktionen/whatsapp";
import { terminWhatsapp } from "@/lib/whatsapp-daten";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { anfrageLage, einplanenVorgabe, STATUS_TEXT } from "@/lib/termine";
import { berlinDatum, berlinUhrzeit } from "@/lib/zeit";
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
  const [{ data: rechnungen }, lage, z, kvs, wa, vorgabe] = await Promise.all([
    db().from("rechnungen").select("id, nummer, status, summe_brutto_cent, storno_zu").eq("termin_id", id),
    t.status === "angefragt" ? anfrageLage(t) : Promise.resolve(undefined),
    terminZusatz(id),
    mitRechnungen ? kvsZumTermin(id, t.kunde?.id ?? null) : Promise.resolve(null),
    terminWhatsapp(t),
    t.beginn ? Promise.resolve(null) : einplanenVorgabe(t),
  ]);
  const stand = auftragStand(t);
  const [zusatzBereich, zusatzListe] = await Promise.all([ZusatzBereich({ t, ort: "app" }), weich(zusatzZumTermin(id), [], "Zusatzarbeiten am Termin")]);
  const rechnung = (rechnungen ?? []).find((r) => r.status !== "storniert" && !r.storno_zu);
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
    rechnung: rechnung ? (
      <Link href={`/app/rechnungen/${rechnung.id}`} className={`knopf w-full ${rechnung.status === "entwurf" ? "knopf-dunkel" : "knopf-rahmen"}`}>
        {rechnung.status === "entwurf" ? "Rechnungsentwurf öffnen" : "Rechnung öffnen"}
      </Link>
    ) : (
      <form action={rechnungAusTermin.bind(null, t.id, "/app/rechnungen")}>
        <Senden className="w-full">Rechnung erstellen</Senden>
      </form>
    ),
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
          <p className="text-lg font-semibold">{t.kunde?.name}</p>
          <p className="text-grau">{[t.fahrzeug?.kennzeichen, t.fahrzeug?.marke_modell].filter(Boolean).join(" · ")}</p>
          <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} className="mt-2" />
          <ZurueckgestelltHinweis fahrzeugId={t.fahrzeug?.id} terminId={t.id} className="mt-2" />
          {t.notiz_kunde ? <p className="mt-2 whitespace-pre-line">„{t.notiz_kunde}“</p> : null}
          {t.notiz_intern ? <p className="mt-2 text-sm text-grau">Intern: {t.notiz_intern}</p> : null}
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
          rechnung ? (
            <Karte href={`/app/rechnungen/${rechnung.id}`}>
              <span className="flex items-center justify-between gap-3">
                <span className="min-w-0 font-semibold">{rechnung.nummer ? `Rechnung ${rechnung.nummer}` : "Rechnungsentwurf"}</span>
                <span className="zahlen shrink-0 text-sm text-grau">{[euro(rechnung.summe_brutto_cent), rechnung.status === "bezahlt" ? "bezahlt" : ""].filter(Boolean).join(" · ")}</span>
              </span>
            </Karte>
          ) : (
            <Klappe id="rechnung" titel="Rechnung">{bereiche.rechnung}</Klappe>
          )
        ) : null}
        <div className="grid gap-2 px-2 pt-3">
          <Link href={`/app/notizen/neu?termin=${t.id}`} className="knopf knopf-rahmen w-full">Notiz zum Termin</Link>
          <TerminLoeschen id={t.id} status={t.status} ziel="/app" gross />
        </div>
      </div>
    </>
  );
}
