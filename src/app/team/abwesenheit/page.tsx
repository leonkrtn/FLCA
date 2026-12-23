import { Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Feld, Kacheln, Marke } from "@/components/admin/ui";
import { AntragZeitraum } from "@/components/mobil/antrag-hinweis";
import { EigeneReiter } from "@/components/mobil/eigene-reiter";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { abwesenheitMelden, abwesenheitZurueckziehen } from "@/lib/aktionen/team";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datum } from "@/lib/format";
import { urlaubKonten } from "@/lib/mitarbeiter";
import { db } from "@/lib/supabase/admin";
import { berlin, berlinDatum, plusTage } from "@/lib/zeit";

export const metadata = { title: "Urlaub" };

const tage = (n: number) => `${String(n).replace(".", ",")} ${n === 1 ? "Tag" : "Tage"}`;

/**
 * Urlaub beantragen, krank melden, Anträge zurückziehen. Oben das Urlaubskonto; beim Wählen des Zeitraums
 * zeigt die Seite, welche eigenen Aufträge betroffen sind und wer aus dem Team dann schon fehlt.
 */
export default async function Abwesenheit() {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  const heute = berlinDatum();
  const jahr = heute.slice(0, 4);
  const bis = plusTage(heute, 180);
  const [{ data }, konten, { data: termine }, { data: fehlen }] = await Promise.all([
    db().from("abwesenheiten").select("*").eq("profil_id", b.id).order("von", { ascending: false }).limit(30),
    urlaubKonten(jahr, [b.id]),
    db().from("termine").select("beginn, leistung_name").eq("zugewiesen_an", b.id).in("status", ["angefragt", "bestaetigt"]).gte("beginn", berlin(heute).toISOString()).lt("beginn", berlin(bis).toISOString()).order("beginn"),
    db().from("abwesenheiten").select("von, bis, status, profil:profile!abwesenheiten_profil_id_fkey(name)").neq("profil_id", b.id).neq("status", "abgelehnt").gte("bis", heute).lte("von", bis),
  ]);
  const konto = konten.get(b.id);
  return (
    <>
      <MobilKopf titel="Urlaub und krank" band={<EigeneReiter zeiten={module.zeiterfassung && Boolean(b.zeiterfassung)} />} />
      <Inhalt>
        {konto?.anspruch ? (
          <Kacheln
            eintraege={[
              { titel: `Resturlaub ${jahr}`, wert: tage(konto.rest), rot: konto.rest < 0 },
              { titel: "Anspruch", wert: tage(konto.anspruch) },
              { titel: "Genehmigt", wert: tage(konto.genehmigt) },
              { titel: "Beantragt", wert: tage(konto.beantragt) },
            ]}
          />
        ) : null}
        <Gruppe titel="Antrag oder Krankmeldung">
          <Karte className="py-4">
          <Formular aktion={abwesenheitMelden.bind(null, null)} zuruecksetzen className="grid gap-4">
            <Auswahl label="Was?" name="art" optionen={[["urlaub", "Urlaub beantragen"], ["krank", "Krank melden"], ["sonstiges", "Sonstiges (frei)"]]} />
            <AntragZeitraum
              vorgabe={heute}
              rest={konto?.anspruch ? konto.rest : null}
              auftraege={(termine ?? []).map((t) => ({ tag: berlinDatum(new Date(t.beginn)), text: t.leistung_name }))}
              kollegen={((fehlen ?? []) as unknown as { von: string; bis: string; status: string; profil: { name: string } | null }[]).map((a) => ({ name: a.profil?.name || "jemand", von: a.von, bis: a.bis, beantragt: a.status === "beantragt" }))}
            />
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">Nur ein halber Tag</summary>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <Feld label="Ab Uhrzeit" name="von_zeit" typ="time" />
                <Feld label="Bis Uhrzeit" name="bis_zeit" typ="time" />
              </div>
            </details>
            <Feld label="Notiz (optional)" name="notiz" />
            <Senden art="rot" className="w-full" vorab="Gesendet">Senden</Senden>
            <p className="text-sm text-grau">Krank gilt sofort; deine Aufträge gehen dann an Kollegen, die frei sind. Beim Urlaub zählen nur deine Arbeitstage, ein halber Tag 0,5.</p>
          </Formular>
          </Karte>
        </Gruppe>
        {(data ?? []).length ? (
          <Gruppe titel="Bisher gemeldet">
            <ul className="liste">
              {(data ?? []).map((a) => (
                <Zeile
                  key={a.id}
                  titel={a.art === "krank" ? "Krank" : a.art === "urlaub" ? "Urlaub" : "Frei"}
                  unter={`${datum(a.von)}${a.bis !== a.von ? ` bis ${datum(a.bis)}` : ""}${a.von_zeit ? `, ${a.von_zeit.slice(0, 5)}–${a.bis_zeit?.slice(0, 5)} Uhr` : ""}`}
                  rechts={
                    a.status === "beantragt" ? (
                      <Formular aktion={abwesenheitZurueckziehen.bind(null, a.id)} bestaetigen="Antrag zurückziehen?">
                        <Senden art="gefahr" klein vorab="Zurückgezogen">Zurückziehen</Senden>
                      </Formular>
                    ) : (
                      <Marke ton={a.status === "genehmigt" ? "ok" : "rot"}>{a.status}</Marke>
                    )
                  }
                />
              ))}
            </ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
