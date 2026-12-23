import { EigeneReiter } from "@/components/mobil/eigene-reiter";
import { Inhalt, MobilKopf, Zeile } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datumKurzText, zeit } from "@/lib/format";
import { db } from "@/lib/supabase/admin";
import { planPersonen } from "@/lib/mitarbeiter";
import { arbeitsfenster } from "@/lib/planung";
import { berlin, berlinDatum, plusTage } from "@/lib/zeit";

export const metadata = { title: "Woche" };

/** Die nächsten 7 Tage: wann arbeite ich, was habe ich auf der Bühne, wann bin ich nicht da. */
export default async function Woche() {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  const heute = berlinDatum();
  const ende = plusTage(heute, 7);
  const [plan, { data: termine }, { data: abw }] = await Promise.all([
    planPersonen(heute, ende, false, [b.id]).then((alle) => alle[0] ?? null),
    db().from("termine").select("id, beginn, ende, leistung_name, fahrzeug:fahrzeuge(kennzeichen)").eq("zugewiesen_an", b.id).eq("status", "bestaetigt").gte("beginn", berlin(heute).toISOString()).lt("beginn", berlin(ende).toISOString()).order("beginn"),
    db().from("abwesenheiten").select("art, von, bis, von_zeit, bis_zeit, status").eq("profil_id", b.id).lte("von", ende).gte("bis", heute).neq("status", "abgelehnt"),
  ]);
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(heute, i));
  return (
    <>
      <MobilKopf titel="Deine Woche" band={<EigeneReiter zeiten={module.zeiterfassung && Boolean(b.zeiterfassung)} />} />
      <Inhalt className="gap-y-4">
        {tage.map((d) => {
          // Wochenplan mit Ausnahmen und genehmigten Abwesenheiten; beantragte stehen nur als Hinweis daneben
          const z = plan ? arbeitsfenster(plan, d) : [];
          const a = (abw ?? []).find((x) => x.von <= d && x.bis >= d && (!x.von_zeit || x.status === "beantragt"));
          const halb = (abw ?? []).find((x) => x.von <= d && x.bis >= d && x.von_zeit && x.status === "genehmigt");
          const t = (termine ?? []).filter((x) => berlinDatum(new Date(x.beginn)) === d) as unknown as { id: string; beginn: string; ende: string; leistung_name: string; fahrzeug: { kennzeichen: string } | null }[];
          const art = (x: { art: string }) => (x.art === "krank" ? "krank" : x.art === "urlaub" ? "Urlaub" : "frei");
          const weg = [a ? `${art(a)}${a.status === "beantragt" ? " (beantragt)" : ""}` : "", halb ? `${art(halb)} ${halb.von_zeit?.slice(0, 5)}–${halb.bis_zeit?.slice(0, 5)}` : ""].filter(Boolean).join(", ");
          const arbeitszeit = z.map(([x, y]) => `${x}–${y}`).join(", ");
          return (
            // Links der Tag, rechts seine Einträge: jeder Eintrag eine Zeile, alle gleich hoch
            <section key={d} aria-label={datumKurzText(d)} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-3">
              <div className={`grid h-14 content-center rounded-lg text-center ${d === heute ? "bg-rot text-hell" : ""}`}>
                <span className={`text-sm leading-4 ${d === heute ? "" : "text-grau"}`}>{datumKurzText(d).slice(0, 2)}</span>
                <span className="zahlen text-lg font-semibold leading-6">{Number(d.slice(8))}</span>
              </div>
              <ul className="liste">
                {weg || !t.length ? <Zeile titel={weg || (arbeitszeit ? "Nichts eingeplant" : "Frei")} unter={arbeitszeit ? `${arbeitszeit} Uhr` : undefined} /> : null}
                {t.map((x) => (
                  <Zeile key={x.id} href={`/team/auftrag/${x.id}`} links={zeit(x.beginn)} titel={x.leistung_name} unter={[`bis ${zeit(x.ende)}`, x.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")} pfeil nutzung="Auftrag der Woche" />
                ))}
              </ul>
            </section>
          );
        })}
      </Inhalt>
    </>
  );
}
