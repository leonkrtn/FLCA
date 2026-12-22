import Link from "@/components/ort-link";
import { Marke } from "@/components/admin/ui";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { HerkunftMerken } from "@/components/mobil/zurueck";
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
  const da = personen.filter((p) => p.stand.gruppe === "da").length;
  return (
    <>
      <MobilKopf titel="Team" unter={personen.length ? `${da} von ${personen.length} heute eingeplant` : "Heute"} />
      <HerkunftMerken href="/app/team" />
      <div className="grid gap-2 p-2">
        {antraege.length ? (
          <>
            <h2 className="px-2 pt-2 font-semibold">Anträge</h2>
            {antraege.map((a) => (
              <Karte key={a.id} href={`/app/team/antrag/${a.id}`} className="border-l-4 border-kreide">
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{a.profil?.name ?? "?"}</span>
                    <span className="zahlen block text-sm text-grau">{abwesenheitText(a)} · {zeitraumText(a)}</span>
                  </span>
                  <span aria-hidden className="shrink-0">→</span>
                </span>
              </Karte>
            ))}
          </>
        ) : null}

        <h2 className="px-2 pt-2 font-semibold">Heute</h2>
        {personen.map((p) => (
          <Karte key={p.id}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/app/mitarbeiter/${p.id}`} className="block truncate font-semibold" data-nutzung="Person öffnen">{p.name}</Link>
                <p className="mt-0.5"><Marke ton={p.stand.ton}><span className="zahlen">{p.stand.text}</span></Marke></p>
                {p.auftrag ? (
                  <Link href={`/app/termine/${p.auftrag.id}`} className="mt-1 block truncate text-sm underline" data-nutzung="Laufender Auftrag">arbeitet an {p.auftrag.text}</Link>
                ) : p.termine ? (
                  <p className="mt-1 text-sm text-grau">{p.termine === 1 ? "1 Termin heute" : `${p.termine} Termine heute`}</p>
                ) : null}
                {/* Korrigieren geht nur in der Zeiterfassung der Person */}
                {p.vermerk ? <Link href={`/app/mitarbeiter/${p.id}?bereich=zeiterfassung`} className="mt-1 block text-sm underline" data-nutzung="Vermerk am Zeiteintrag">{p.vermerk}</Link> : null}
              </div>
              {p.telefon ? <a href={telHref(p.telefon)} className="knopf knopf-rahmen knopf-klein shrink-0" data-nutzung="Mitarbeiter anrufen" aria-label={`${p.name} anrufen`}>Anrufen</a> : null}
            </div>
          </Karte>
        ))}
        {!personen.length ? <p className="px-2 py-4 text-grau">Noch niemand mit Arbeitszeiten. Eintragen geht unter „Alle Mitarbeiter“.</p> : null}

        {termine.length ? (
          <>
            <h2 id="ohne-mitarbeiter" className="scroll-mt-28 px-2 pt-4 font-semibold">Termine ohne Mitarbeiter</h2>
            {termine.map((t) => (
              <Karte key={t.id}>
                <Link href={`/app/termine/${t.id}`} className="block">
                  <p className="zahlen text-sm text-grau">{datumKurzText(t.beginn)} · {zeit(t.beginn)}–{zeit(t.ende)} Uhr</p>
                  <p className="font-semibold">{t.leistung_name}</p>
                  <p className="truncate text-sm">{[t.kunde?.name, t.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")}</p>
                </Link>
                <div className="mt-3">
                  <Zuteilen terminId={t.id} person={null} team={(profile ?? []) as { id: string; name: string }[]} />
                </div>
              </Karte>
            ))}
          </>
        ) : null}

        {demnaechst.length ? (
          <>
            <h2 className="px-2 pt-4 font-semibold">Demnächst nicht da</h2>
            <Karte>
              <ul className="grid gap-1 text-sm">
                {demnaechst.map((a) => (
                  <li key={a.id} className="zahlen">
                    <span className="font-semibold">{a.profil?.name ?? "?"}</span> <span className="text-grau">· {abwesenheitText(a)} {zeitraumText(a)}</span>
                  </li>
                ))}
              </ul>
            </Karte>
          </>
        ) : null}
        <Link href="/app/mitarbeiter" className="knopf knopf-rahmen mt-2 w-full">Alle Mitarbeiter, Arbeitszeiten, Urlaub</Link>
      </div>
    </>
  );
}
