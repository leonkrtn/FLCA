import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Marke } from "@/components/admin/ui";
import { Karte, MobilKopf } from "@/components/mobil/teile";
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
        unter={`${abwesenheitText(a)} · ${zeitraumText(a)}`}
        zurueck="/app/team"
        aktion={offen ? <Marke ton="warnung">beantragt</Marke> : a.status === "genehmigt" ? <Marke ton="ok">genehmigt</Marke> : <Marke ton="hell">abgelehnt</Marke>}
      />
      <div className="grid gap-2 p-2">
        {hinweise.length ? (
          <Karte className="border-l-4 border-kreide">
            <h2 className="font-semibold">Worauf achten</h2>
            <ul className="mt-1 grid gap-1 text-sm">
              {hinweise.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </Karte>
        ) : null}
        <Karte>
          <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-grau">Zeitraum</dt>
            <dd className="zahlen">{zeitraumText(a)}{arbeitstage !== null ? ` (${tageText(arbeitstage)})` : ""}</dd>
            {a.notiz ? (
              <>
                <dt className="text-grau">Notiz</dt>
                <dd className="whitespace-pre-line break-words">{a.notiz}</dd>
              </>
            ) : null}
            {konto?.anspruch ? (
              <>
                <dt className="text-grau">Resturlaub {jahr}</dt>
                {/* Der Rest zählt einen offenen Antrag schon mit */}
                <dd className={`zahlen ${konto.rest < 0 ? "text-rot" : ""}`}>{tageText(konto.rest)}{offen ? " nach diesem Antrag" : ""}</dd>
              </>
            ) : null}
            <dt className="text-grau">Sonst nicht da</dt>
            <dd>
              {andere.length
                ? andere.map((x) => (
                    <span key={x.id} className="zahlen block">
                      {name(x.profil_id)}, {abwesenheitText(x)} {zeitraumText(x)}
                      {x.status === "beantragt" ? (
                        <>
                          {" "}(<Link href={`/app/team/antrag/${x.id}`} className="underline">beantragt</Link>)
                        </>
                      ) : null}
                    </span>
                  ))
                : "niemand"}
            </dd>
          </dl>
        </Karte>
        {offen && vorschau ? (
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
                <Senden name="entscheidung" value="genehmigt" vorab="Genehmigt">Genehmigen</Senden>
                <Senden art="rahmen" name="entscheidung" value="abgelehnt" vorab="Abgelehnt">Ablehnen</Senden>
              </div>
            </Formular>
          </Karte>
        ) : null}
      </div>
    </>
  );
}
