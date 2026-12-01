import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Marke } from "@/components/admin/ui";
import { MobilBereich, PflegeKarte } from "@/components/geraete/mobil";
import { StoerungKarte, StoerungMelden } from "@/components/geraete/stoerung";
import { Daten, StatusMarke } from "@/components/geraete/teile";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { ausgeben, unterweisungBestaetigen, zurueckgeben } from "@/lib/aktionen/geraete";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datum, datumZeit } from "@/lib/format";
import { akteLaden, signiert } from "@/lib/geraete/daten";
import { DOKUMENT_ARTEN, pruefgerecht, unterweisungOffen } from "@/lib/geraete/regeln";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Gerät" };

/**
 * Gerät in der Team-App: Status und Prüfstand, Anleitung und Betriebsanweisung, Störung melden, Pflege abhaken,
 * „Ich nehme es“, Unterweisung bestätigen. Keine Preise, Kosten, Verträge oder Rechnungen.
 */
export default async function TeamGeraet({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  const [akte, e] = await Promise.all([akteLaden(id), einstellungen()]);
  if (!akte || !e.module.geraete || akte.geraet.abgang_am) notFound();
  const g = akte.geraet;
  const heute = berlinDatum();
  const offen = akte.stoerungen.filter((s) => !s.behoben_am);
  const bilder = await signiert([g.foto_pfad, ...offen.flatMap((s) => s.foto_pfade)]);
  const bei = akte.ausgaben.find((x) => !x.zurueck_am);
  const pflege = akte.aufgaben.filter((a) => a.aktiv && a.art === "pflege" && a.naechste_am <= heute);
  const dokumente = akte.dokumente.filter((d) => d.fuer_team);
  const anweisung = dokumente.filter((d) => d.art === "betriebsanweisung");
  const letzte = akte.unterweisungen.find((u) => u.profil_id === b.id);
  const mitUnterweisung = e.geraete.unterweisung && Boolean(g.unterweisung_monate);
  const brauche = mitUnterweisung && unterweisungOffen(letzte, heute);
  const pg = pruefgerecht(akte.aufgaben, heute);
  const naechstePruefung = akte.aufgaben.filter((a) => a.aktiv && a.art !== "pflege").sort((x, y) => x.naechste_am.localeCompare(y.naechste_am))[0];
  return (
    <>
      <MobilKopf titel={g.name} unter={`${g.inventarnummer}${akte.standort ? ` · ${akte.standort.name}` : ""}`} zurueck="/team/geraete" />
      <div className="grid gap-2 p-2">
        <div className="flex flex-wrap items-center gap-2 px-2 pt-1">
          <StatusMarke status={akte.status} pruefgerecht={pg} />
        </div>
        {akte.status === "defekt" ? <p className="bg-rot px-4 py-3 font-semibold text-weiss">Außer Betrieb. Bitte nicht benutzen.</p> : null}
        {!pg && akte.status !== "defekt" ? <p className="bg-kreide px-4 py-3 font-semibold">Die Prüfung ist überfällig. Im Büro Bescheid geben.</p> : null}
        {brauche ? (
          <Karte className="border-l-4 border-kreide">
            <p id="unterweisung" className="font-semibold">
              Unterweisung {letzte ? "erneuern" : "nötig"}
            </p>
            <p className="text-sm text-grau">Bevor du damit arbeitest: Betriebsanweisung lesen und bestätigen, dass du eingewiesen bist.</p>
            {anweisung.map((d) => (
              <DateiKnopf key={d.id} art="datei" href={`/admin/geraete/datei/${d.id}`} className="knopf knopf-rahmen mt-3 w-full">
                {d.name || "Betriebsanweisung"} öffnen
              </DateiKnopf>
            ))}
            {!anweisung.length ? <p className="mt-2 text-sm">Noch keine Betriebsanweisung hinterlegt. Lass dich vom Büro oder Meister einweisen.</p> : null}
            <Formular aktion={unterweisungBestaetigen.bind(null, g.id)} className="mt-3 grid gap-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" name="gelesen" required className="mt-0.5 size-5 shrink-0 accent-tinte" />
                <span className="text-sm">Ich habe die Betriebsanweisung gelesen und wurde am Gerät eingewiesen.</span>
              </label>
              <Senden className="w-full" vorab="Bestätigt">
                Bestätigen
              </Senden>
            </Formular>
          </Karte>
        ) : null}
        {g.foto_pfad && bilder.get(g.foto_pfad) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bilder.get(g.foto_pfad)} alt={g.name} className="h-48 w-full rounded-lg bg-boden object-cover" />
        ) : null}
        {offen.map((s) => (
          <StoerungKarte key={s.id} s={s} fotos={bilder} namen={akte.namen} buero={false} />
        ))}
        {pflege.map((a) => (
          <PflegeKarte key={a.id} a={a} geraet={g} mitGeraet={false} basis="/team/geraete" />
        ))}
        <Karte>
          {bei ? (
            <div className="grid gap-3">
              <p>
                {bei.profil_id === b.id ? "Hast du" : <>Hat <span className="font-semibold">{bei.profil_name}</span></>} seit {datumZeit(bei.ausgegeben_am)}
              </p>
              {bei.profil_id === b.id ? (
                <Formular aktion={zurueckgeben.bind(null, g.id)}>
                  <Senden art="rahmen" className="w-full" vorab="Zurück">
                    Zurückgegeben
                  </Senden>
                </Formular>
              ) : (
                <Formular aktion={ausgeben.bind(null, g.id)}>
                  <Senden art="rahmen" className="w-full" vorab="Bei dir">
                    Ich habe es jetzt
                  </Senden>
                </Formular>
              )}
            </div>
          ) : (
            <Formular aktion={ausgeben.bind(null, g.id)} className="grid gap-2">
              <p className="text-sm text-grau">Gerade bei niemandem.</p>
              <Senden art="rahmen" className="w-full" vorab="Bei dir">
                Ich nehme es
              </Senden>
            </Formular>
          )}
        </Karte>
        <div className="grid gap-px overflow-hidden rounded-lg bg-linie">
          <MobilBereich titel="Störung melden" offen={!offen.length}>
            <StoerungMelden geraetId={g.id} du breit />
          </MobilBereich>
          <MobilBereich titel="Anleitungen" zusatz={`${dokumente.length}`}>
            {dokumente.length ? (
              <ul className="grid gap-2">
                {dokumente.map((d) => (
                  <li key={d.id}>
                    <DateiKnopf art="datei" href={`/admin/geraete/datei/${d.id}`} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
                      <span className="min-w-0 truncate font-semibold underline">{d.name || DOKUMENT_ARTEN[d.art]}</span>
                      <span className="shrink-0 text-sm text-grau">{DOKUMENT_ARTEN[d.art]}</span>
                    </DateiKnopf>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Noch keine Anleitung hinterlegt.</p>
            )}
          </MobilBereich>
          <MobilBereich titel="Angaben">
            <Daten
              eintraege={[
                ["Hersteller und Modell", [g.hersteller, g.modell].filter(Boolean).join(" ")],
                ["Seriennummer", g.seriennummer],
                ["Software", g.software_version],
                ["Zuständig", g.zustaendig_id ? akte.namen.get(g.zustaendig_id) : "Büro"],
                ["Nächste Prüfung", naechstePruefung ? `${naechstePruefung.name}, ${datum(naechstePruefung.naechste_am)}` : ""],
                ["Unterweisung", mitUnterweisung ? (letzte && !brauche ? <Marke ton="ok">gültig bis {datum(letzte.gueltig_bis)}</Marke> : <Marke ton="rot">offen</Marke>) : null],
              ]}
            />
            {g.beschreibung ? <p className="mt-3 whitespace-pre-line text-sm">{g.beschreibung}</p> : null}
          </MobilBereich>
        </div>
      </div>
    </>
  );
}
