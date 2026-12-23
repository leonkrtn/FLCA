import Link from "@/components/ort-link";
import { Ausblenden } from "@/components/admin/formular";
import { Hinweis, Leer, Marke } from "@/components/admin/ui";
import { AuftragKnoepfe, Uebernehmen } from "@/components/mobil/auftrag";
import { EigeneReiter } from "@/components/mobil/eigene-reiter";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { Stempeln } from "@/components/mobil/stempeln";
import { Tagesverlauf } from "@/components/mobil/tagesverlauf";
import { arbeitsMinuten, grenzeText } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { datumKurzText, datumLangText, zeit } from "@/lib/format";
import { pflegeFuer, unterweisungenFuer } from "@/lib/geraete/daten";
import { planPersonen } from "@/lib/mitarbeiter";
import { faelligeAnzahl } from "@/lib/notizen";
import { abwesenheitAm, abwesenheitText, arbeitsfenster } from "@/lib/planung";
import { db } from "@/lib/supabase/admin";
import { type GeplanterTermin, TERMIN_FELDER } from "@/lib/termine";
import { auftragZeiten, freieAuftraege } from "@/lib/werkstatt";
import { meineFreienPlaene, planNummer } from "@/lib/ablauf/daten";
import { berlin, berlinDatum, plusTage } from "@/lib/zeit";
import { monatszeiten, stunden, type Zeiteintrag } from "@/lib/zeiterfassung";

export const metadata = { title: "Heute" };

const AUFTRAG: Record<string, [string, "hell" | "warnung" | "ok"]> = { offen: ["offen", "hell"], in_arbeit: ["in Arbeit", "warnung"], fertig: ["fertig", "ok"] };

/**
 * Startseite der Team-App: oben der nächste Auftrag groß mit Uhr, darunter der eigene Tag als Zeitleiste, die
 * übrigen Aufträge und freie Aufträge, die man selbst übernehmen darf.
 */
export default async function TeamHeute() {
  const b = await benutzerMitRecht("werkstatt");
  const { module, standort } = await einstellungen();
  const heute = berlinDatum();
  const [{ data: auftraege }, plan, { data: offen }, erinnerungen] = await Promise.all([
    db().from("termine").select(TERMIN_FELDER).eq("zugewiesen_an", b.id).in("status", ["bestaetigt", "erledigt"]).gte("beginn", berlin(heute).toISOString()).lt("beginn", berlin(plusTage(heute, 1)).toISOString()).order("beginn"),
    planPersonen(heute, heute, false, [b.id]).then((alle) => alle[0] ?? null),
    db().from("zeiteintraege").select("*").eq("profil_id", b.id).is("ende", null).maybeSingle(),
    faelligeAnzahl(b),
  ]);
  // Nach Zeitraum gefragt: Jeder Treffer hat eine Zeit.
  const liste = (auftraege ?? []) as GeplanterTermin[];
  const [zeiten, frei, pflege, unterweisungen, plaene] = await Promise.all([
    weich(auftragZeiten(liste.map((t) => t.id)), [], "Auftragszeiten in der Team-App"),
    weich(freieAuftraege(b.id), [], "Freie Aufträge in der Team-App"),
    module.geraete ? weich(pflegeFuer(b.id), [], "Pflege in der Team-App") : [],
    module.geraete ? weich(unterweisungenFuer(b.id), [], "Unterweisungen in der Team-App") : [],
    // Ablaufpläne ohne Termin (Werkstattpflege, interne Arbeiten); die am Termin hängen am Auftrag
    weich(meineFreienPlaene(b.id), [], "Ablaufpläne in der Team-App"),
  ]);
  // Wochenplan, Ausnahme für heute und Abwesenheit (auch halbe Tage) wie in der Planung
  const abw = plan ? abwesenheitAm(plan, heute) : null;
  const fenster = plan ? arbeitsfenster(plan, heute) : [];
  const zeiterfassung = module.zeiterfassung && b.zeiterfassung;
  const monat = zeiterfassung ? await monatszeiten(b.id, heute.slice(0, 7)) : null;
  const eintrag = offen as Zeiteintrag | null;

  const zeitVon = (id: string) => {
    const z = zeiten.filter((x) => x.termin_id === id && x.profil_id === b.id);
    const laufend = z.find((x) => !x.ende);
    return { seit: laufend?.beginn ?? null, bisher: arbeitsMinuten(z.filter((x) => x.ende)) };
  };
  // Der nächste Auftrag: der laufende, sonst der erste nicht fertige
  const laufendId = zeiten.find((x) => !x.ende && x.profil_id === b.id)?.termin_id;
  const naechster = liste.find((t) => t.id === laufendId) ?? liste.find((t) => t.auftrag_status !== "fertig" && t.status === "bestaetigt") ?? null;
  const arbeitszeit = [
    abw ? (abw.art === "krank" ? "krank gemeldet" : abwesenheitText(abw)) + (abw.von_zeit ? ` ${abw.von_zeit.slice(0, 5)}–${abw.bis_zeit?.slice(0, 5)}` : "") : "",
    abw && !abw.von_zeit ? "" : fenster.length ? fenster.map(([a, z]) => `${a}–${z}`).join(", ") : "frei",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <MobilKopf titel={`Hallo${b.name ? ` ${b.name.split(" ")[0]}` : ""}`} band={<EigeneReiter zeiten={Boolean(zeiterfassung)} />} />
      <Inhalt>
        {zeiterfassung ? (
          <Karte>
            <Stempeln
              seit={eintrag?.beginn ?? null}
              pauseSeit={eintrag?.pause_seit ?? null}
              einVorOrt={standort.nurVorOrt && standort.lat !== null && standort.lng !== null}
              ausPruefen={standort.ausNurVorOrt && standort.lat !== null && standort.lng !== null ? { lat: standort.lat, lng: standort.lng, radiusM: standort.radiusM } : null}
              monat={stunden(monat!.minuten)}
            />
          </Karte>
        ) : null}

        {erinnerungen || pflege.length || unterweisungen.length ? (
          <div className="gleich-hoch gap-2">
            {erinnerungen ? <Hinweis href="/team/notizen">{erinnerungen === 1 ? "1 Erinnerung fällig" : `${erinnerungen} Erinnerungen fällig`}</Hinweis> : null}
            {pflege.length || unterweisungen.length ? (
              <Hinweis href="/team/geraete">
                {[pflege.length ? `${pflege.length} ${pflege.length === 1 ? "Pflegeaufgabe" : "Pflegeaufgaben"} an Geräten` : "", unterweisungen.length ? `${unterweisungen.length} ${unterweisungen.length === 1 ? "Unterweisung" : "Unterweisungen"} offen` : ""].filter(Boolean).join(" · ")}
              </Hinweis>
            ) : null}
          </div>
        ) : null}

        {naechster ? <NaechsterAuftrag t={naechster} {...zeitVon(naechster.id)} /> : null}

        {/* Alle Aufträge des Tages stehen hier genau einmal, angefangen wird auf der Seite des Auftrags */}
        <Gruppe titel={datumLangText(heute)} rechts={<span className="zahlen">{arbeitszeit}</span>}>
          {fenster.length || liste.length ? (
            <Tagesverlauf
              fenster={fenster}
              auftraege={liste.map((t) => ({
                id: t.id,
                beginn: t.beginn,
                ende: t.ende,
                titel: t.leistung_name,
                unter: t.fahrzeug?.kennzeichen ?? "",
                stand: t.auftrag_status === "offen" ? null : <Marke ton={AUFTRAG[t.auftrag_status][1]}>{AUFTRAG[t.auftrag_status][0]}</Marke>,
              }))}
            />
          ) : (
            <Karte>
              <Leer>Heute ist dir kein Auftrag zugewiesen.</Leer>
            </Karte>
          )}
        </Gruppe>

        {plaene.length ? (
          <Gruppe titel="Ablaufpläne" anzahl={plaene.length}>
            <ul className="liste">
              {plaene.map((p) => (
                <Zeile key={p.id} href={`/team/ablauf/${p.id}`} titel={p.titel} unter={`${planNummer(p)} · ${p.gesamt - p.offen} von ${p.gesamt} erledigt`} pfeil />
              ))}
            </ul>
          </Gruppe>
        ) : null}

        {frei.length ? (
          <Gruppe titel="Freie Aufträge" anzahl={frei.length} rechts="darfst du übernehmen">
            {/* Übernehmen blendet die Karte sofort aus; der Auftrag erscheint oben, sobald der Server antwortet. */}
            <div className="gleich-hoch gap-2">
              {frei.map((t) => (
                <Ausblenden key={t.id} className="grid">
                  <Karte className="grid content-between">
                    <AuftragZeilen t={t} tag={berlinDatum(new Date(t.beginn)) === heute ? "heute" : datumKurzText(t.beginn)} />
                    <Uebernehmen id={t.id} />
                  </Karte>
                </Ausblenden>
              ))}
            </div>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}

/** Drei Zeilen zu einem Auftrag, in jeder Karte gleich: Zeit, Arbeit, Auto. */
function AuftragZeilen({ t, tag }: { t: GeplanterTermin; tag?: string }) {
  return (
    <div className="min-w-0">
      <p className="zahlen truncate text-sm text-grau">
        {tag ? `${tag}, ` : ""}
        {zeit(t.beginn)}–{zeit(t.ende)} Uhr
      </p>
      <p className="truncate text-lg font-semibold">{t.leistung_name}</p>
      <p className="truncate">{[t.fahrzeug?.kennzeichen, t.fahrzeug?.marke_modell].filter(Boolean).join(" · ") || "ohne Fahrzeug"}</p>
    </div>
  );
}

function NaechsterAuftrag({ t, seit, bisher }: { t: GeplanterTermin; seit: string | null; bisher: number }) {
  const kunde = t.auftrag_beschreibung || t.notiz_kunde;
  return (
    <Gruppe titel={seit ? "Du arbeitest an" : "Als Nächstes"}>
      <Karte>
        <div className="flex items-start justify-between gap-3">
          <Link href={`/team/auftrag/${t.id}`} className="min-w-0 flex-1" data-nutzung="Nächster Auftrag">
            <AuftragZeilen t={t} />
          </Link>
          {/* Arbeiten geht auch so, aber jeder sieht, dass der Kunde noch nicht zugestimmt hat. */}
          {!t.auftrag_erteilt_am && t.auftrag_status !== "fertig" ? <Marke ton="warnung">nicht erteilt</Marke> : null}
        </div>
        {kunde ? <p className="mt-2 text-sm text-grau">Kunde: „{kunde}“</p> : null}
        {t.notiz_intern ? <p className="mt-1 text-sm">Hinweis: {t.notiz_intern}</p> : null}
        {grenzeText(t) ? <p className="mt-2 text-sm font-semibold text-rot">{grenzeText(t)}</p> : null}
        <AuftragKnoepfe id={t.id} status={t.auftrag_status} seit={seit} bisher={bisher} foto={false} />
        <Link href={`/team/auftrag/${t.id}`} className="knopf knopf-rahmen mt-2 w-full">
          Fahrzeug, Befund, Fotos
        </Link>
      </Karte>
    </Gruppe>
  );
}
