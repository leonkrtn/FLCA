import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AbsageKnopf } from "@/components/site/absage";
import { AuftragErteilen } from "@/components/site/auftrag-erteilen";
import { VorschlagAntwort } from "@/components/site/vorschlag-antwort";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { kundenFormulare } from "@/lib/konto/daten";
import { einstellungen } from "@/lib/einstellungen";
import { scheinFuerAuftragNoetig } from "@/lib/fahrzeugschein";
import { auftragFassung } from "@/lib/auftrag";
import { auftragStand, erteiltText, freigegebenBis } from "@/lib/auftrag-regeln";
import { datumLangText, euro, euroGenau, telHref, zeit } from "@/lib/format";
import { berechne, einzelpreisAnzeige, rabattText, zeilenbetrag } from "@/lib/rechnung/berechnung";
import { db } from "@/lib/supabase/admin";
import { terminPerToken } from "@/lib/termine";
import { zahlungZumTermin } from "@/lib/zahlung/daten";
import { jetztMs } from "@/lib/zeit";
import { ZusatzAntwort } from "@/components/site/zusatz-antwort";
import { weich } from "@/lib/fehler";
import { rechnungZumTerminDa, zusatzFotos, zusatzZumTermin } from "@/lib/zusatz/daten";
import { entscheidungText, istFernabsatz, type Zusatzarbeit, zusatzHindernis } from "@/lib/zusatz/regeln";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ihr Termin", robots: { index: false, follow: false } };

const STATUS: Record<string, [string, string]> = {
  ungeplant: ["Termin folgt", "Ihr Auftrag ist bei uns. Den Termin vereinbaren wir mit Ihnen."],
  angefragt: ["Angefragt", "Wir halten den Termin für Sie frei und bestätigen ihn per E-Mail."],
  bestaetigt: ["Bestätigt", "Ihr Termin steht. Wir freuen uns auf Sie."],
  abgelehnt: ["Nicht möglich", "Zu dieser Zeit klappt es leider nicht. Bitte wählen Sie einen anderen Termin."],
  storniert: ["Abgesagt", "Dieser Termin ist abgesagt."],
  erledigt: ["Erledigt", "Danke für Ihren Besuch."],
  nicht_erschienen: ["Abgeschlossen", ""],
};

export default async function KundenTermin({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await terminPerToken(token);
  if (!t) notFound();
  const { firma, buchung } = await einstellungen();
  const { data: rechnungen } = await db()
    .from("rechnungen")
    .select("nummer, token, summe_brutto_cent, status, storno_zu")
    .eq("termin_id", t.id)
    .in("status", ["gestellt", "bezahlt", "storniert"]);
  const formulare = await kundenFormulare([t.id]);
  // Auftrag aus einem Kostenvoranschlag, der noch ohne Termin wartet: Die Zeit wählt der Kunde dort.
  const { data: kv } =
    t.status === "ungeplant" && buchung.aktiv
      ? await db().from("kostenvoranschlaege").select("token").eq("termin_id", t.id).eq("status", "angenommen").limit(1).maybeSingle()
      : { data: null };
  // Anfrage zur belegten Zeit und offener Gegenvorschlag haben eigene Texte
  // Online geschlossen (Auftrag über diesen Link, per Mail oder Telefon, oder angezahlt): Widerrufsfunktion zeigen (§ 356a BGB)
  const zahlung = await zahlungZumTermin(t.id);
  const zusatz = ((await weich(zusatzZumTermin(t.id), null, "Zusatzarbeiten auf der Terminseite")) ?? []).filter((z) => ["offen", "genehmigt", "abgelehnt"].includes(z.status));
  const vertragOnline = zusatz.some((z) => z.status === "genehmigt" && istFernabsatz(z.entschieden_wie)) || Boolean(t.auftrag_erteilt_am && t.auftrag_erteilt_wie !== "unterschrift") || Boolean(zahlung && zahlung.status !== "offen" && zahlung.status !== "verfallen");
  const vorschlag = t.status === "angefragt" && Boolean(t.vorschlag_am);
  const [status, erklaerung] = vorschlag
    ? ["Unser Vorschlag", `${t.wunsch_beginn ? `Am ${datumLangText(t.wunsch_beginn)} um ${zeit(t.wunsch_beginn)} Uhr` : "Zu Ihrer Wunschzeit"} klappt es leider nicht. Passt Ihnen dieser Termin?`]
    : t.status === "angefragt" && t.wunschzeit_frei === false
      ? ["Angefragt", "Zu dieser Zeit ist es bei uns eng. Wir melden uns mit einer Zusage oder einem anderen Vorschlag."]
      : t.status === "bestaetigt" && t.abholung_am
        ? ["Fertig", "Ihr Auto ist fertig. Sie können es zur unten genannten Zeit abholen."]
        : STATUS[t.status];
  const absagbar =
    t.status === "angefragt" || (t.status === "bestaetigt" && t.beginn !== null && new Date(t.beginn).getTime() - jetztMs() >= buchung.stornoFristStd * 3600000);

  return (
    <div className="rand pb-24 *:max-w-3xl pt-8 md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Ihr Termin</p>
      <h1 id="stand" className="schmal mb-2 text-4xl md:text-5xl">{t.leistung_name}</h1>
      <p className="mb-8 text-lg">
        <span className={`mr-3 inline-block px-2 py-0.5 text-sm font-semibold ${t.status === "bestaetigt" ? "bg-white/10 text-tinte" : "bg-linie"}`}>{status}</span>
        {erklaerung}
      </p>
      <dl className="grid gap-y-4 border-t border-grau-hell pt-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
        {/* Die Uhrzeit ist die Abgabe des Autos, keine Dauer: Abholen kann der Kunde, wenn wir uns melden. */}
        <dt className="text-grau">{vorschlag ? "Vorschlag Abgabe" : "Abgabe"}</dt>
        <dd className="font-semibold">{t.beginn ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "wird noch vereinbart"}</dd>
        {t.abholung_am && ["bestaetigt", "erledigt"].includes(t.status) ? (
          <>
            <dt className="text-grau">Abholung</dt>
            <dd className="font-semibold">ab {datumLangText(t.abholung_am)}, {zeit(t.abholung_am)} Uhr</dd>
          </>
        ) : null}
        {vorschlag && t.vorschlag_nachricht ? (
          <>
            <dt className="text-grau">Nachricht</dt>
            <dd className="whitespace-pre-line">{t.vorschlag_nachricht}</dd>
          </>
        ) : null}
        {t.fahrzeug ? (
          <>
            <dt className="text-grau">Fahrzeug</dt>
            <dd>{[t.fahrzeug.kennzeichen, t.fahrzeug.marke_modell].filter(Boolean).join(", ")}</dd>
          </>
        ) : null}
        <dt className="text-grau">Wo</dt>
        <dd>
          {firma.strasse}, {firma.plz} {firma.ort}
          <br />
          <span className="text-grau">{firma.hinweisAnfahrt}</span>
        </dd>
      </dl>

      {zusatz.length ? <Zusatz t={t} token={token} liste={zusatz} telefon={firma.telefon} /> : null}

      {t.auftrag_nummer ? <Auftrag t={t} token={token} scheinNoetig={await scheinFuerAuftragNoetig({ id: t.fahrzeug?.id })} /> : null}

      {rechnungen?.length ? (
        <section className="mt-10">
          <h2 className="mb-3 font-semibold">Rechnung</h2>
          <ul className="border-t border-linie">
            {rechnungen.map((r) => (
              <li key={r.token} className="flex items-center justify-between gap-3 border-b border-linie py-3">
                <span className="min-w-0">
                  {r.storno_zu ? "Stornorechnung" : "Rechnung"} {r.nummer} <span className="zahlen ml-2 text-grau">{euro(r.summe_brutto_cent)}</span>
                </span>
                <a href={`/r/${r.token}`} className="font-semibold underline">
                  PDF
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {formulare.length ? (
        <section className="mt-10">
          <h2 className="mb-3 font-semibold">Protokolle</h2>
          <ul className="border-t border-linie">
            {formulare.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 border-b border-linie py-3">
                <span className="min-w-0">{f.art}</span>
                <DateiKnopf art="datei" href={`/t/${token}/formular/${f.id}`} className="font-semibold underline">
                  Ansehen
                </DateiKnopf>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-12 flex flex-wrap items-start gap-3">
        {vorschlag ? <VorschlagAntwort token={token} /> : null}
        {kv ? (
          <a href={`/k/${kv.token}`} className="knopf knopf-rot">
            Termin wählen
          </a>
        ) : null}
        {absagbar && !vorschlag ? <AbsageKnopf token={token} /> : null}
        <a href={telHref(firma.telefon)} className="knopf knopf-rahmen">
          Anrufen
        </a>
        {["abgelehnt", "storniert"].includes(t.status) ? (
          <Link href="/termin" className="knopf knopf-rot">
            Neuen Termin wählen
          </Link>
        ) : null}
        {vertragOnline ? (
          <Link href={`/vertrag-widerrufen?termin=${token}`} className="knopf knopf-rahmen">
            Vertrag widerrufen
          </Link>
        ) : null}
      </div>
      {t.status === "bestaetigt" && !absagbar ? (
        <p className="mt-4 text-sm text-grau">Online absagen geht nur bis {buchung.stornoFristStd} Stunden vorher. Bitte rufen Sie uns an.</p>
      ) : null}
    </div>
  );
}

/** Zusatzarbeiten: erst, worüber der Kunde noch entscheiden soll, darunter, was er schon entschieden hat. */
async function Zusatz({ t, token, liste, telefon }: { t: NonNullable<Awaited<ReturnType<typeof terminPerToken>>>; token: string; liste: Zusatzarbeit[]; telefon: string }) {
  const offen = liste.filter((z) => z.status === "offen");
  const entschieden = liste.filter((z) => z.status !== "offen");
  const [fotos, hindernis] = await Promise.all([
    offen.length ? weich(zusatzFotos(t.id, true), [], "Fotos zu Zusatzarbeiten") : [],
    offen.length ? rechnungZumTerminDa(t.id).then((da) => zusatzHindernis(t, da)) : "",
  ]);
  const zahl = (n: number) => String(n).replace(".", ",");
  return (
    <section id="zusatz" className="mt-10 scroll-mt-24">
      <h2 className="schmal mb-2 text-3xl">Uns ist noch etwas aufgefallen</h2>
      {offen.length && !hindernis ? (
        <>
          <p className="mb-5 max-w-prose text-grau">Diese Arbeiten gehören noch nicht zu Ihrem Auftrag. Entscheiden Sie bitte einzeln, was wir gleich miterledigen sollen. Ohne Ihre Zusage machen wir nichts davon.</p>
          <ZusatzAntwort
            token={token}
            name={t.kunde?.name ?? ""}
            angebote={offen.map((z) => ({
              id: z.id,
              titel: z.titel,
              beschreibung: z.beschreibung,
              zeilen: z.positionen.map((p) => (p.rabatt ? rabattText(p) : `${zahl(p.menge)} ${p.einheit} ${p.text}`)),
              cent: Number(z.summe_brutto_cent),
              fotos: fotos.filter((f) => f.zusatz_id === z.id).map(({ id, url }) => ({ id, url })),
            }))}
          />
        </>
      ) : offen.length ? (
        <p className="mb-5 max-w-prose text-grau">
          {offen.map((z) => z.titel).join(", ")}: Online lässt sich das gerade nicht mehr freigeben. Bitte rufen Sie uns an: <a href={telHref(telefon)} className="underline">{telefon}</a>
        </p>
      ) : null}
      {entschieden.length ? (
        <ul className={`grid gap-2 ${offen.length ? "mt-6" : ""}`}>
          {entschieden.map((z) => (
            <li key={z.id} className="flex items-start justify-between gap-4 rounded-lg bg-flaeche px-4 py-3">
              <span className="min-w-0">
                <span className="font-semibold">{z.titel}</span>
                <span className="block text-sm text-grau">{entscheidungText(z)}</span>
              </span>
              <span className={`zahlen shrink-0 ${z.status === "abgelehnt" ? "text-grau line-through" : ""}`}>{euro(Number(z.summe_brutto_cent))}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Werkstattauftrag für den Kunden: was gemacht wird, zu welchem Preis, und (solange offen) Auftrag erteilen. */
function Auftrag({ t, token, scheinNoetig }: { t: NonNullable<Awaited<ReturnType<typeof terminPerToken>>>; token: string; scheinNoetig: boolean }) {
  const positionen = t.auftrag_positionen ?? [];
  const s = berechne(positionen);
  const erteilt = auftragStand(t) === "erteilt";
  const offen = ["ungeplant", "angefragt", "bestaetigt", "erledigt"].includes(t.status);
  return (
    <section id="auftrag" className="mt-10 scroll-mt-24">
      <h2 className="mb-1 font-semibold">Werkstattauftrag {t.auftrag_nummer}</h2>
      <p className="mb-4 text-grau">{erteilt ? `${erteiltText(t)}.` : "Bitte prüfen Sie die Arbeiten und erteilen Sie uns den Auftrag."}</p>
      {t.auftrag_beschreibung ? <p className="mb-4 whitespace-pre-line">Ihr Anliegen: {t.auftrag_beschreibung}</p> : null}
      {positionen.length ? (
        <>
          <ul className="divide-y divide-linie border-y border-linie">
            {positionen.map((p, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-3">
                <span className="min-w-0 break-words">
                  {p.rabatt ? rabattText(p) : p.text}
                  {p.rabatt ? null : (
                    <span className="block text-sm text-grau">
                      {String(p.menge).replace(".", ",")} {p.einheit} × {euroGenau(einzelpreisAnzeige(p, s, i))}
                      {s.preisart === "netto" ? " netto" : ""}
                    </span>
                  )}
                </span>
                <span className="zahlen text-right">{euro(zeilenbetrag(s, i))}</span>
              </li>
            ))}
          </ul>
          <dl className="zahlen ml-auto mt-3 grid max-w-xs grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 text-right">
            <dt className="font-sans text-grau">Netto</dt>
            <dd>{euro(s.netto)}</dd>
            <dt className="font-sans text-grau">MwSt.</dt>
            <dd>{euro(s.steuer)}</dd>
            <dt className="font-sans font-semibold">Voraussichtlich</dt>
            <dd className="text-xl font-semibold">{euro(s.brutto)}</dd>
          </dl>
        </>
      ) : null}
      {t.auftrag_kostengrenze_cent != null ? (
        <p className="mt-4">Kostengrenze: Arbeiten bis {euro(freigegebenBis(t)!)} sind freigegeben. Was darüber hinausgeht, besprechen wir vorher mit Ihnen.</p>
      ) : null}
      <div className="mt-6 grid gap-4">
        {!erteilt && offen && positionen.length ? <AuftragErteilen token={token} name={t.kunde?.name ?? ""} fassung={auftragFassung(t)} scheinNoetig={scheinNoetig} /> : null}
        <a href={`/t/${token}/auftrag`} className="knopf knopf-rahmen justify-self-start">Auftrag als PDF</a>
      </div>
    </section>
  );
}

