import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Angaben, Auswahl, Hinweis, Marke } from "@/components/admin/ui";
import { Gruppe, Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { abwesenheitEntscheiden } from "@/lib/aktionen/team";
import { antragLaden, tageText, vonBis, zeitraumText } from "@/lib/antrag";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText } from "@/lib/format";
import { abwesenheitText } from "@/lib/planung";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Antrag" };

/**
 * Antrag auf Urlaub oder frei am Handy entscheiden, mit denselben Hinweisen und Vorschlägen wie in der Verwaltung,
 * nur ohne die breite Tabelle.
 */
export default async function AppAntrag({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("team");
  const antrag = await antragLaden((await params).id);
  if (!antrag) notFound();
  const { a, offen, jahr, name, wer, vorname, andere, arbeitstage, konto, vorschau, beantragtAm, hinweise } = antrag;
  return (
    <>
      <MobilKopf
        titel={wer}
        zurueck="/app/team"
        aktion={offen ? <Marke ton="warnung">beantragt</Marke> : a.status === "genehmigt" ? <Marke ton="ok">genehmigt</Marke> : <Marke ton="hell">abgelehnt</Marke>}
      />
      <Inhalt>
        {hinweise.length ? (
          <Hinweis>
            <ul className="grid gap-1">
              {hinweise.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </Hinweis>
        ) : null}
        <Gruppe titel="Antrag">
            <Angaben
              zeilen={[
                ["Art", abwesenheitText(a)],
                ["Zeitraum", <span key="z">{zeitraumText(a)}{arbeitstage !== null ? ` (${tageText(arbeitstage)})` : ""}</span>],
                a.notiz ? ["Notiz", <span key="n" className="whitespace-pre-line break-words">{a.notiz}</span>] : null,
                // Der Rest zählt einen offenen Antrag schon mit
                konto?.anspruch ? [`Resturlaub ${jahr}`, <span key="r" className={konto.rest < 0 ? "text-rot" : ""}>{tageText(konto.rest)}{offen ? " danach" : ""}</span>] : null,
                [
                  "Sonst nicht da",
                  andere.length
                    ? andere.map((x) => (
                        <span key={x.id} className="block">
                          {name(x.profil_id)}, {abwesenheitText(x)} {zeitraumText(x)}
                          {x.status === "beantragt" ? (
                            <>
                              {" "}(<Link href={`/app/team/antrag/${x.id}`} className="underline">beantragt</Link>)
                            </>
                          ) : null}
                        </span>
                      ))
                    : "niemand",
                ],
              ]}
            />
          </Gruppe>
        {offen && vorschau ? (
          <Gruppe titel="Entscheiden">
          <Karte>
            <Formular aktion={abwesenheitEntscheiden.bind(null, a.id)} className="grid gap-4">
              {!vorschau.termine.length ? (
                <p className="text-sm text-grau">{vorname} hat in der Zeit keine offenen Termine.</p>
              ) : !vorschau.aktiv ? (
                <p className="text-sm">
                  {vorschau.termine.length === 1 ? "1 Termin bleibt" : `${vorschau.termine.length} Termine bleiben`} bei {vorname}, weil niemand eingeplant wird. Bitte am Termin jemand anderem geben.
                </p>
              ) : (
                <>
                  <p className="text-sm text-grau">Beim Genehmigen gehen die Termine von {vorname} an Kollegen. Vorgeschlagen ist, wer frei ist und die Arbeit darf.</p>
                  <ul className="grid gap-4">
                    {vorschau.termine.map((t) => (
                      <li key={t.id}>
                        <p className="zahlen text-sm text-grau">{datumKurzText(t.beginn)} {vonBis(t)}</p>
                        <p className="mb-2 font-semibold">{[t.leistung_name || "Termin", t.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")}</p>
                        <Auswahl
                          label="Übernimmt"
                          name={`person_${t.id}`}
                          wert={t.vorschlag ?? ""}
                          leer="Niemand, später zuteilen"
                          optionen={t.moeglich.map((pid): [string, string] => [pid, `${name(pid)}${pid === t.vorschlag ? " (Vorschlag)" : ""}${beantragtAm(pid, berlinDatum(new Date(t.beginn))) ? ", hat Urlaub beantragt" : ""}`])}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="knopfreihe">
                <Senden art="rot" name="entscheidung" value="genehmigt" vorab="Genehmigt">Genehmigen</Senden>
                <Senden art="gefahr" name="entscheidung" value="abgelehnt" vorab="Abgelehnt">Ablehnen</Senden>
              </div>
            </Formular>
          </Karte>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
