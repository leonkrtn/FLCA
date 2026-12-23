import Link from "@/components/ort-link";
import { Hinweis, type Kachel, Kacheln, Leer, Marke, Menge } from "@/components/admin/ui";
import { Unten } from "@/components/icons";
import { PushHinweis } from "@/components/mobil/push-abgleich";
import { TageBand } from "@/components/mobil/tage-band";
import { SuchKnopf } from "@/components/mobil/app-suche";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile, ZeilenPfeil } from "@/components/mobil/teile";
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
 * Startseite der Werkstatt-App. Im Kopf die Woche zum Antippen. Heute: die Zahlen des Tages, was zu erledigen ist, dann die Termine mit dem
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
  // Der volle Tag steht darunter: „Mittwoch“ passt am Handy neben die Lupe, „Mittwoch, 23. Dezember“ nicht
  const name = istHeute ? "Heute" : tag === plusTage(heute, 1) ? "Morgen" : datumLangText(tag).split(",")[0];
  const zahlen: Kachel[] = u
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
  const meine = [
    stempelt ? (eintrag ? `${eintrag.pause_seit ? "Pause" : "eingestempelt"} seit ${zeit(eintrag.pause_seit ?? eintrag.beginn)} Uhr` : "nicht eingestempelt") : "",
    eigene ? `${eigene} ${eigene === 1 ? "Auftrag" : "Aufträge"} heute` : "",
  ].filter(Boolean);
  return (
    <>
      <MobilKopf titel={name} aktion={<SuchKnopf />} band={<TageBand tag={tag} heute={heute} ziel={(d) => (d === heute ? "/app" : `/app?tag=${d}`)} />} />
      <Inhalt>
        {istHeute ? (
          <div className="grid gap-2 empty:hidden">
            <PushHinweis />
            {erinnerungen ? <Hinweis href="/app/notizen?ansicht=erinnerungen">{erinnerungen === 1 ? "1 Erinnerung fällig" : `${erinnerungen} Erinnerungen fällig`}</Hinweis> : null}
            <Kacheln eintraege={zahlen} />
            {meine.length ? (
              <ul className="liste">
                <Zeile href="/app/ich" titel="Meine Arbeit" unter={meine.join(" · ")} pfeil />
              </ul>
            ) : null}
          </div>
        ) : null}
        {zuTun.length ? (
          <Gruppe titel="Zu erledigen">
            <div className="karte overflow-hidden bg-weiss">
              <AufgabenListe liste={zuTun.slice(0, AUFGABEN_OFFEN)} />
              {zuTun.length > AUFGABEN_OFFEN ? (
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 shadow-[inset_0_1px_0_var(--color-linie)] group-open:hidden [&::-webkit-details-marker]:hidden">
                    <Menge anzahl={zuTun.length - AUFGABEN_OFFEN} />
                    <span className="flex-1 text-grau">weitere anzeigen</span>
                    <Unten className="size-5 text-grau-hell" />
                  </summary>
                  <div className="shadow-[inset_0_1px_0_var(--color-linie)]">
                    <AufgabenListe liste={zuTun.slice(AUFGABEN_OFFEN)} />
                  </div>
                </details>
              ) : null}
            </div>
          </Gruppe>
        ) : null}
        <Gruppe titel="Termine" anzahl={termine.length} rechts={<Link href={`/app/kalender?tag=${tag}`}>Kalender</Link>}>
          {termine.length ? (
            <ul className="liste">
              {termine.map((x) => {
                const stand = x.status === "bestaetigt" ? standHeute(x) : { text: STATUS_TEXT[x.status], ton: TERMIN_TON[x.status] };
                const daran = arbeitet(x.id) || x.mitarbeiter?.name?.split(" ")[0];
                return (
                  <Zeile
                    key={x.id}
                    href={`/app/termine/${x.id}`}
                    links={zeit(x.beginn)}
                    titel={x.leistung_name}
                    unter={[x.fahrzeug?.kennzeichen, x.kunde?.name, daran].filter(Boolean).join(" · ")}
                    rechts={<Marke ton={stand.ton}>{stand.text}</Marke>}
                  />
                );
              })}
            </ul>
          ) : (
            <Karte>
              <Leer>Keine Termine.</Leer>
            </Karte>
          )}
        </Gruppe>
        {u?.fertig.length ? (
          <Gruppe titel="Abholbereit" anzahl={u.fertig.length} id="abholbereit">
            <ul className="liste">
              {u.fertig.map((x) => (
                <Zeile
                  key={x.id}
                  href={`/app/termine/${x.id}`}
                  titel={[x.fahrzeug?.kennzeichen, x.kunde?.name].filter(Boolean).join(" · ") || x.leistung_name}
                  unter={x.abholung_am ? `Abholung ab ${datumZeit(x.abholung_am)}` : <span className="text-rot">Kunde hat noch keine Abholzeit</span>}
                  pfeil
                />
              ))}
            </ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}

function AufgabenListe({ liste }: { liste: Aufgabe[] }) {
  return (
    <ul className="liste">
      {liste.map((a) => (
        <li key={a.schluessel}>
          <Link href={a.href} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-papier">
            <Menge anzahl={a.anzahl} rot={a.dringend} />
            <span className="min-w-0 flex-1 truncate font-semibold">{a.text}</span>
            <ZeilenPfeil />
          </Link>
        </li>
      ))}
    </ul>
  );
}
