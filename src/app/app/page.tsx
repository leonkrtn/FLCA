import Link from "@/components/ort-link";
import { Marke } from "@/components/admin/ui";
import { AppSuche } from "@/components/mobil/app-suche";
import { PushHinweis } from "@/components/mobil/push-abgleich";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { HerkunftMerken } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { datumLangText, datumZeit, euro, monatText, zeit } from "@/lib/format";
import { teamOffen } from "@/lib/mitarbeiter";
import { faelligeAnzahl } from "@/lib/notizen";
import { darf } from "@/lib/rollen";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { type GeplanterTermin, STATUS_TEXT, TERMIN_FELDER } from "@/lib/termine";
import { uebersichtLaden } from "@/lib/uebersicht/daten";
import { type Aufgabe, aufgaben, standHeute } from "@/lib/uebersicht/regeln";
import { auftragZeiten } from "@/lib/werkstatt";
import { berlin, berlinDatum, istDatum, plusTage } from "@/lib/zeit";

export const metadata = { title: "Heute" };

/** So viele Aufgaben stehen gleich da, der Rest klappt auf: Sonst rutschen die Termine des Tages aus dem Bild. */
const AUFGABEN_OFFEN = 4;

/**
 * Startseite der Werkstatt-App. Heute: Suche, die Zahlen des Tages, was zu erledigen ist, dann die Termine mit dem
 * Stand aus der Werkstatt. An anderen Tagen nur die Termine. Gezählt wird wie auf der Übersicht der Verwaltung.
 */
export default async function Heute({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
  const b = await benutzerMitRecht("termine");
  const { tag: t } = await searchParams;
  const heute = berlinDatum();
  const tag = istDatum(t) ? t : heute;
  const istHeute = tag === heute;
  const { module } = await einstellungen();
  const stempelt = istHeute && module.zeiterfassung && Boolean(b.zeiterfassung);
  const [{ data }, erinnerungen, u, team, { data: eintrag }] = await Promise.all([
    db()
      .from("termine")
      .select(TERMIN_FELDER)
      .in("status", ["angefragt", "bestaetigt", "erledigt", "nicht_erschienen"])
      .gte("beginn", berlin(tag).toISOString())
      .lt("beginn", berlin(plusTage(tag, 1)).toISOString())
      .order("beginn"),
    darf(b.rolle, "notizen") ? faelligeAnzahl(b) : 0,
    istHeute ? uebersichtLaden(b.rolle) : null,
    istHeute && darf(b.rolle, "team") ? teamOffen() : null,
    stempelt ? db().from("zeiteintraege").select("beginn, pause_seit").eq("profil_id", b.id).is("ende", null).maybeSingle() : { data: null },
  ]);
  // Nach Zeitraum gefragt: Jeder Treffer hat eine Zeit.
  const termine = (data ?? []) as GeplanterTermin[];
  const laufend = (await weich(auftragZeiten(termine.map((x) => x.id)), [], "Werkstatt-App: laufende Aufträge")).filter((z) => !z.ende);
  const arbeitet = (id: string) => laufend.filter((z) => z.termin_id === id).map((z) => z.profil?.name?.split(" ")[0]).filter(Boolean).join(", ");
  const eigene = termine.filter((x) => x.zugewiesen_an === b.id && x.status !== "angefragt").length;
  const zuTun = u ? aufgaben({ ...u.stand, ...team }, "app") : [];
  const name = istHeute ? "Heute" : tag === plusTage(heute, 1) ? "Morgen" : datumLangText(tag);
  const zahlen = u
    ? [
        ...(u.geld
          ? [
              { titel: "Umsatz heute", wert: euro(u.geld.heuteCent), unter: "netto" },
              { titel: `Umsatz ${monatText(heute)}`, wert: euro(u.geld.monatCent), unter: "netto, bis heute" },
              { titel: "Offene Rechnungen", wert: euro(u.geld.offenCent), unter: u.geld.ueberfaellig.length ? `${u.geld.ueberfaellig.length} von ${u.geld.offen} überfällig` : `${u.geld.offen} offen`, href: "/app/rechnungen" },
            ]
          : []),
        { titel: "Auslastung", wert: u.tag.quote === null ? "geschlossen" : `${u.tag.quote} %`, unter: u.tag.quote === null ? "keine Öffnungszeit" : `${Math.round(u.tag.belegtMin / 60)} von ${Math.round(u.tag.moeglichMin / 60)} Std.${u.inArbeit ? `, ${u.inArbeit} in Arbeit` : ""}` },
      ]
    : [];
  return (
    <>
      <MobilKopf
        titel={name}
        unter={istHeute || tag === plusTage(heute, 1) ? datumLangText(tag) : `${termine.length} ${termine.length === 1 ? "Termin" : "Termine"}`}
        aktion={
          <div className="flex gap-1">
            <Link href={`/app?tag=${plusTage(tag, -1)}`} className="knopf knopf-rahmen knopf-klein w-10 px-0" aria-label="Tag zurück">←</Link>
            <Link href={`/app?tag=${plusTage(tag, 1)}`} className="knopf knopf-rahmen knopf-klein w-10 px-0" aria-label="Tag vor">→</Link>
          </div>
        }
      />
      <HerkunftMerken href={istHeute ? "/app" : `/app?tag=${tag}`} />
      <AppSuche>
        <PushHinweis />
        {erinnerungen ? (
          <Link href="/app/notizen?ansicht=erinnerungen" className="flex items-center justify-between gap-3 border-b border-linie bg-kreide px-4 py-3 font-semibold text-tinte">
            {erinnerungen === 1 ? "1 Erinnerung fällig" : `${erinnerungen} Erinnerungen fällig`}
            <span aria-hidden>→</span>
          </Link>
        ) : null}
        {istHeute && (stempelt || eigene) ? (
          <Link href="/app/ich" className="flex min-h-12 items-center justify-between gap-3 border-b border-linie bg-weiss px-4 py-2 active:bg-papier">
            <span className="min-w-0">
              <span className="block font-semibold">Meine Arbeit</span>
              <span className="zahlen block truncate text-sm text-grau">
                {[stempelt ? (eintrag ? `${eintrag.pause_seit ? "Pause" : "eingestempelt"} seit ${zeit(eintrag.pause_seit ?? eintrag.beginn)} Uhr` : "nicht eingestempelt") : "", eigene ? `${eigene} ${eigene === 1 ? "Auftrag" : "Aufträge"} heute` : ""].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span aria-hidden className="shrink-0">→</span>
          </Link>
        ) : null}
        {zahlen.length ? (
          <dl className="grid grid-cols-2 gap-px border-b border-linie bg-linie">
            {zahlen.map((z) => (
              <div key={z.titel} className="relative bg-weiss px-4 py-2.5 last:odd:col-span-2">
                <dt className="truncate text-sm text-grau">{z.href ? <Link href={z.href} className="after:absolute after:inset-0">{z.titel}</Link> : z.titel}</dt>
                <dd className="zahlen truncate text-xl font-semibold">{z.wert}</dd>
                <dd className="zahlen truncate text-sm text-grau">{z.unter}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {zuTun.length ? (
          <section>
            <h2 className="bg-boden px-4 pb-2 pt-4 text-sm font-semibold text-grau">Zu erledigen</h2>
            <AufgabenListe liste={zuTun.slice(0, AUFGABEN_OFFEN)} />
            {zuTun.length > AUFGABEN_OFFEN ? (
              <details className="group border-t border-linie bg-weiss">
                <summary className="cursor-pointer px-4 py-3 text-sm text-grau underline group-open:hidden">{zuTun.length - AUFGABEN_OFFEN} weitere</summary>
                <AufgabenListe liste={zuTun.slice(AUFGABEN_OFFEN)} />
              </details>
            ) : null}
          </section>
        ) : null}
        {istHeute ? (
          <div className="flex items-baseline justify-between gap-3 bg-boden px-4 pt-2">
            <h2 className="text-sm font-semibold text-grau">Termine{termine.length ? ` (${termine.length})` : ""}</h2>
            <Link href="/app/kalender" className="flex min-h-9 items-center text-sm underline">Kalender</Link>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-px bg-linie">
          {termine.map((x) => {
            const stand = x.status === "bestaetigt" ? standHeute(x) : { text: STATUS_TEXT[x.status], ton: TERMIN_TON[x.status] };
            const daran = arbeitet(x.id);
            return (
              <Karte key={x.id} href={`/app/termine/${x.id}`}>
                <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3">
                  <span className="zahlen text-lg">{zeit(x.beginn)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{x.leistung_name}</span>
                    <span className="block truncate text-sm text-grau">{[x.fahrzeug?.kennzeichen, x.kunde?.name].filter(Boolean).join(" · ")}</span>
                    {daran || x.mitarbeiter ? <span className="block truncate text-sm text-grau">{daran ? `${daran} arbeitet daran` : x.mitarbeiter?.name}</span> : null}
                  </span>
                  <Marke ton={stand.ton}>{stand.text}</Marke>
                </div>
              </Karte>
            );
          })}
        </div>
        {!termine.length ? <p className="px-4 py-10 text-center text-grau">Keine Termine.</p> : null}
        {u?.fertig.length ? (
          <section>
            <h2 id="abholbereit" className="scroll-mt-20 bg-boden px-4 pb-2 pt-4 text-sm font-semibold text-grau">Abholbereit ({u.fertig.length})</h2>
            <div className="grid grid-cols-1 gap-px bg-linie">
              {u.fertig.map((x) => (
                <Karte key={x.id} href={`/app/termine/${x.id}`}>
                  <span className="block truncate font-semibold">{[x.fahrzeug?.kennzeichen, x.kunde?.name].filter(Boolean).join(" · ") || x.leistung_name}</span>
                  <span className={`block text-sm ${x.abholung_am ? "zahlen text-grau" : "text-rot"}`}>{x.abholung_am ? `Abholung ab ${datumZeit(x.abholung_am)}` : "Kunde hat noch keine Abholzeit"}</span>
                </Karte>
              ))}
            </div>
          </section>
        ) : null}
        {!istHeute ? (
          <p className="px-4 pt-4">
            <Link href="/app" className="text-sm underline">zu heute</Link>
          </p>
        ) : null}
      </AppSuche>
    </>
  );
}

function AufgabenListe({ liste }: { liste: Aufgabe[] }) {
  return (
    <ul className="divide-y divide-linie bg-weiss">
      {liste.map((a) => (
        <li key={a.schluessel}>
          <Link href={a.href} className="grid min-h-12 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-4 py-2 active:bg-papier">
            <span className={`zahlen text-lg font-semibold ${a.dringend ? "text-rot" : ""}`}>{a.anzahl}</span>
            <span>{a.text}</span>
            {a.dringend ? <Marke ton="rot">dringend</Marke> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
