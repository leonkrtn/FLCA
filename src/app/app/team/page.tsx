import Link from "@/components/ort-link";
import { Kuerzel, Leer, Marke } from "@/components/admin/ui";
import { Telefon } from "@/components/icons";
import { SuchKnopf } from "@/components/mobil/app-suche";
import { Gruppe, Inhalt, Karte, MobilKopf, Vorgang, Zeile } from "@/components/mobil/teile";
import { Zuteilen } from "@/components/mobil/zuteilen";
import { zeitraumText } from "@/lib/antrag";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, telHref, zeit } from "@/lib/format";
import { planungAktiv, teamHeute } from "@/lib/mitarbeiter";
import { abwesenheitText, type PlanAbwesenheit } from "@/lib/planung";
import { db } from "@/lib/supabase/admin";
import { type GeplanterTermin, TERMIN_FELDER } from "@/lib/termine";
import { berlinDatum, plusTage } from "@/lib/zeit";

export const metadata = { title: "Team" };

/** So weit voraus zeigt „Demnächst nicht da“. */
const VORAUS_TAGE = 14;

type Abw = PlanAbwesenheit & { id: string; profil: { name: string } | null };

/** Team für Inhaber und Büro: Anträge entscheiden, Termine ohne Mitarbeiter verteilen, sehen, wer heute da ist. */
export default async function Team() {
  const b = await benutzerMitRecht("team");
  const heute = berlinDatum();
  const [personen, aktiv, { data: antraegeRoh }, { data: bald }, { data: ohne }, { data: profile }] = await Promise.all([
    teamHeute(b),
    planungAktiv(),
    db().from("abwesenheiten").select("id, art, von, bis, von_zeit, bis_zeit, profil:profile!abwesenheiten_profil_id_fkey(name)").eq("status", "beantragt").order("von"),
    db().from("abwesenheiten").select("id, art, von, bis, von_zeit, bis_zeit, profil:profile!abwesenheiten_profil_id_fkey(name)").eq("status", "genehmigt").gt("von", heute).lte("von", plusTage(heute, VORAUS_TAGE)).order("von"),
    db().from("termine").select(TERMIN_FELDER, { count: "exact" }).is("zugewiesen_an", null).eq("status", "bestaetigt").gte("beginn", new Date().toISOString()).order("beginn").limit(50),
    db().from("profile").select("id, name").eq("aktiv", true).eq("nimmt_auftraege", true).order("name"),
  ]);
  const antraege = (antraegeRoh ?? []) as unknown as Abw[];
  const demnaechst = (bald ?? []) as unknown as Abw[];
  // Ohne Planung hat kein Termin einen Mitarbeiter, dann wäre die Liste nur Lärm (wie `ohneMitarbeiterAnzahl`)
  const termine = aktiv ? ((ohne ?? []) as GeplanterTermin[]) : [];
  return (
    <>
      <MobilKopf titel="Team" aktion={<SuchKnopf />} />
      <Inhalt>
        {antraege.length ? (
          <Gruppe titel="Anträge" anzahl={antraege.length}>
            <ul className="liste">
              {antraege.map((a) => (
                <Zeile key={a.id} href={`/app/team/antrag/${a.id}`} titel={a.profil?.name ?? "?"} unter={`${abwesenheitText(a)} · ${zeitraumText(a)}`} rechts={<Marke ton="warnung">entscheiden</Marke>} />
              ))}
            </ul>
          </Gruppe>
        ) : null}

        <Gruppe titel="Heute" anzahl={personen.length} rechts={<Link href="/app/mitarbeiter">Wochenplan</Link>}>
          {personen.length ? (
            <ul className="liste">
              {personen.map((p) => (
                <li key={p.id}>
                  <div className="flex min-h-[4.5rem] items-center gap-3 px-4 py-2">
                    <Kuerzel name={p.name} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/app/mitarbeiter/${p.id}`} className="block truncate font-semibold" data-nutzung="Person öffnen">{p.name}</Link>
                      {/* Korrigieren geht nur in der Zeiterfassung der Person */}
                      {p.vermerk ? (
                        <Link href={`/app/mitarbeiter/${p.id}?bereich=zeiterfassung`} className="block truncate text-sm text-warnung underline" data-nutzung="Vermerk am Zeiteintrag">{p.vermerk}</Link>
                      ) : p.auftrag ? (
                        <Link href={`/app/termine/${p.auftrag.id}`} className="block truncate text-sm text-grau underline" data-nutzung="Laufender Auftrag">arbeitet an {p.auftrag.text}</Link>
                      ) : (
                        <span className="block truncate text-sm text-grau">{p.termine ? (p.termine === 1 ? "1 Termin heute" : `${p.termine} Termine heute`) : "kein Termin heute"}</span>
                      )}
                      <span className="mt-1 block truncate">
                        <Marke ton={p.stand.ton}>
                          <span className="zahlen">{p.stand.text}</span>
                        </Marke>
                      </span>
                    </div>
                    {p.telefon ? (
                      <a href={telHref(p.telefon)} className="knopf knopf-rahmen knopf-zeichen" data-nutzung="Mitarbeiter anrufen" aria-label={`${p.name} anrufen`}>
                        <Telefon />
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Karte>
              <Leer>Noch niemand mit Arbeitszeiten. Eintragen geht unter „Alle Mitarbeiter“.</Leer>
            </Karte>
          )}
        </Gruppe>

        {termine.length ? (
          <Gruppe titel="Termine ohne Mitarbeiter" anzahl={termine.length} id="ohne-mitarbeiter">
            <div className="gleich-hoch gap-2">
              {termine.map((t) => (
                <Vorgang
                  key={t.id}
                  href={`/app/termine/${t.id}`}
                  oben={`${datumKurzText(t.beginn)} · ${zeit(t.beginn)}–${zeit(t.ende)} Uhr`}
                  titel={t.leistung_name}
                  unter={[t.kunde?.name, t.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")}
                >
                  <Zuteilen terminId={t.id} person={null} team={(profile ?? []) as { id: string; name: string }[]} />
                </Vorgang>
              ))}
            </div>
          </Gruppe>
        ) : null}

        {demnaechst.length ? (
          <Gruppe titel="Demnächst nicht da" anzahl={demnaechst.length}>
            <ul className="liste">
              {demnaechst.map((a) => (
                <Zeile key={a.id} titel={a.profil?.name ?? "?"} unter={`${abwesenheitText(a)} ${zeitraumText(a)}`} />
              ))}
            </ul>
          </Gruppe>
        ) : null}
        <Link href="/app/mitarbeiter" className="knopf knopf-rahmen">Alle Mitarbeiter, Arbeitszeiten, Urlaub</Link>
      </Inhalt>
    </>
  );
}
