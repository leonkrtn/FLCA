import { Klappe } from "@/components/mobil/klappe";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Marke } from "@/components/admin/ui";
import { DateiHochladen } from "@/components/geraete/hochladen";
import { PflegeKarte } from "@/components/geraete/mobil";
import { StoerungKarte, StoerungMelden } from "@/components/geraete/stoerung";
import { Daten, StatusMarke } from "@/components/geraete/teile";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Inhalt, MobilKopf } from "@/components/mobil/teile";
import { aufgabeErledigen, ausgeben, updateEintragen, zurueckgeben } from "@/lib/aktionen/geraete";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datum, datumZeit, euro, telHref } from "@/lib/format";
import { afaArt, buchwertAm } from "@/lib/geraete/afa";
import { akteLaden, anlageVon, kostenJeJahr, partnerAuswahl, personen, signiert } from "@/lib/geraete/daten";
import { ANSCHAFFUNGSARTEN, AUFGABEN_ARTEN, DOKUMENT_ARTEN, intervallText, pruefgerecht, stufe, VERTRAGS_TYPEN, vertragStand } from "@/lib/geraete/regeln";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Gerät" };

const ERGEBNIS = { bestanden: "bestanden", maengel: "mit Mängeln", nicht_bestanden: "nicht bestanden" } as const;

/**
 * Geräteakte in der Werkstatt-App: alles auf einen Blick, das Wichtigste zum Tippen (Störung, Ausgabe, Prüfung
 * oder Pflege erledigt, Update). Alles Weitere (Stammdaten, Kosten, Verträge) steht unter „bearbeiten“, derselben Seite wie in der Verwaltung.
 */
export default async function AppGeraet({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("geraete");
  const { id } = await params;
  const [akte, e] = await Promise.all([akteLaden(id), einstellungen()]);
  if (!akte || !e.module.geraete) notFound();
  const g = akte.geraet;
  const heute = berlinDatum();
  const [bilder, leute, partner] = await Promise.all([signiert([g.foto_pfad, ...akte.stoerungen.flatMap((s) => s.foto_pfade)]), personen(), partnerAuswahl()]);
  const offen = akte.stoerungen.filter((s) => !s.behoben_am);
  const bei = akte.ausgaben.find((x) => !x.zurueck_am);
  const aufgaben = akte.aufgaben.filter((a) => a.aktiv && a.art !== "pflege");
  const pflege = akte.aufgaben.filter((a) => a.aktiv && a.art === "pflege" && a.naechste_am <= heute);
  const anlage = anlageVon(g, akte.kategorie);
  const art = afaArt(anlage);
  const kosten = kostenJeJahr(akte.positionen).reduce((s, k) => s + k.netto, 0);
  const pg = pruefgerecht(akte.aufgaben, heute);
  const bearbeiten = `/app/geraete/${g.id}/bearbeiten`;
  return (
    <>
      <MobilKopf titel={g.name} zurueck="/app/geraete" />
      <Inhalt>
        <div className="grid gap-2">
        <div className="flex h-7 items-center gap-2 px-1">
          <StatusMarke status={akte.status} pruefgerecht={pg} />
        </div>
        {g.foto_pfad && bilder.get(g.foto_pfad) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bilder.get(g.foto_pfad)} alt={g.name} className="h-48 w-full rounded-lg bg-boden object-cover" />
        ) : null}
        {offen.map((s) => (
          <StoerungKarte key={s.id} s={s} fotos={bilder} namen={akte.namen} partner={partner.filter((p) => p.aktiv)} buero />
        ))}
        {pflege.map((a) => (
          <PflegeKarte key={a.id} a={a} geraet={g} mitGeraet={false} basis="/app/geraete" />
        ))}

        </div>

        <div className="liste">
          <Klappe id="auf-einen-blick" titel="Auf einen Blick" offen>
            <Daten
              eintraege={[
                ["Inventarnummer", g.inventarnummer],
                ["Kategorie", akte.kategorie?.name],
                ["Standort", [akte.standort?.name, g.ist_arbeitsplatz ? "Arbeitsplatz" : ""].filter(Boolean).join(" · ")],
                ["Hersteller und Modell", [g.hersteller, g.modell].filter(Boolean).join(" ")],
                ["Seriennummer", g.seriennummer],
                ["Baujahr", g.baujahr],
                ["Zuständig", g.zustaendig_id ? akte.namen.get(g.zustaendig_id) : "Inhaber und Büro"],
                ["Software", g.software_version ? `${g.software_version}${g.software_stand_am ? ` (${datum(g.software_stand_am)})` : ""}` : ""],
                ["Anschaffung", `${ANSCHAFFUNGSARTEN[g.anschaffungsart]}${g.anschaffung_am ? ` am ${datum(g.anschaffung_am)}` : ""}`],
                ["Zubehör von", akte.eltern ? <Link href={`/app/geraete/${akte.eltern.id}`} className="underline">{akte.eltern.name}</Link> : null],
              ]}
            />
            {g.beschreibung ? <p className="mt-3 whitespace-pre-line text-sm">{g.beschreibung}</p> : null}
            {akte.kinder.length ? (
              <p className="mt-3 text-sm">
                Zubehör:{" "}
                {akte.kinder.map((k, i) => (
                  <span key={k.id}>
                    {i ? ", " : ""}
                    <Link href={`/app/geraete/${k.id}`} className="underline">
                      {k.name}
                    </Link>
                  </span>
                ))}
              </p>
            ) : null}
          </Klappe>

          {!g.abgang_am ? (
            <Klappe id="stoerung-melden" titel="Störung melden">
              <StoerungMelden geraetId={g.id} buero breit />
            </Klappe>
          ) : null}

          {!g.abgang_am ? (
            <Klappe id="wer-hat-es" titel="Wer hat es?" stand={bei ? bei.profil_name : "niemand"}>
              {bei ? (
                <div className="grid gap-3">
                  <p>
                    <span className="font-semibold">{bei.profil_name}</span> seit {datumZeit(bei.ausgegeben_am)}
                  </p>
                  <Formular aktion={zurueckgeben.bind(null, g.id)}>
                    <Senden art="rahmen" className="w-full" vorab="Zurück">
                      Zurückgegeben
                    </Senden>
                  </Formular>
                </div>
              ) : (
                <Formular aktion={ausgeben.bind(null, g.id)} className="grid gap-3">
                  <label className="block">
                    <span className="label">Ausgeben an</span>
                    <select name="profil_id" defaultValue="" className="feld">
                      <option value="">– Person wählen –</option>
                      {leute.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Senden className="w-full" vorab="Ausgegeben">
                    Ausgeben
                  </Senden>
                </Formular>
              )}
            </Klappe>
          ) : null}

          <Klappe id="pruefung-und-wartung" titel="Prüfung und Wartung" stand={aufgaben.some((a) => a.naechste_am < heute) ? <Marke ton="rot">überfällig</Marke> : `${aufgaben.length}`}>
            {aufgaben.length ? (
              <ul className="grid gap-4">
                {aufgaben.map((a) => {
                  const st = stufe(a.naechste_am, heute, e.geraete.vorlaufTage);
                  return (
                    <li key={a.id} className="grid gap-2 border-b border-linie pb-4 last:border-b-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{a.name}</p>
                          <p className="text-sm text-grau">
                            {AUFGABEN_ARTEN[a.art]} · {intervallText(a.intervall_wert, a.intervall_einheit)}
                          </p>
                        </div>
                        <p className={`zahlen shrink-0 text-sm font-semibold ${st === "ueberfaellig" ? "text-rot" : ""}`}>{datum(a.naechste_am)}</p>
                      </div>
                      <details>
                        <summary className="cursor-pointer text-sm font-semibold underline">Erledigt eintragen</summary>
                        <Formular aktion={aufgabeErledigen.bind(null, a.id)} zuruecksetzen className="mt-3 grid gap-3">
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block">
                              <span className="label">Datum</span>
                              <input type="date" name="datum" defaultValue={heute} className="feld" />
                            </label>
                            <label className="block">
                              <span className="label">Ergebnis</span>
                              <select name="ergebnis" defaultValue="bestanden" className="feld">
                                {Object.entries(ERGEBNIS).map(([k, t]) => (
                                  <option key={k} value={k}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="block">
                            <span className="label">Notiz</span>
                            <input name="text" className="feld" />
                          </label>
                          <DateiHochladen ordner="geraet" feld="protokoll" label="Prüfprotokoll (Foto oder PDF)" kamera />
                          <Senden className="w-full" vorab="Eingetragen">
                            Eintragen
                          </Senden>
                        </Formular>
                      </details>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-grau">Nichts eingetragen.</p>
            )}
          </Klappe>

          <Klappe id="software" titel="Software" stand={g.software_version || "–"}>
            <Formular aktion={updateEintragen.bind(null, g.id)} zuruecksetzen className="grid gap-3">
              <label className="block">
                <span className="label">Neue Version nach dem Update</span>
                <input name="version" className="feld" required />
              </label>
              <input type="hidden" name="datum" value={heute} />
              <label className="block">
                <span className="label">Was ist neu (freiwillig)</span>
                <input name="text" className="feld" />
              </label>
              <Senden className="w-full" vorab="Eingetragen">
                Update eintragen
              </Senden>
            </Formular>
          </Klappe>

          <Klappe id="vertraege-und-garantie" titel="Verträge und Garantie" stand={`${akte.vertraege.length}`}>
            {akte.vertraege.length ? (
              <ul className="grid gap-3">
                {akte.vertraege.map((v) => {
                  const st = vertragStand(v, heute);
                  const tel = v.hotline || (v.partner_id ? akte.partner.get(v.partner_id)?.hotline || akte.partner.get(v.partner_id)?.telefon : "");
                  return (
                    <li key={v.id} className="border-b border-linie pb-3 last:border-b-0 last:pb-0">
                      <p className="font-semibold">{v.bezeichnung}</p>
                      <p className="text-sm text-grau">
                        {VERTRAGS_TYPEN[v.typ]}
                        {v.partner_id ? ` · ${akte.partner.get(v.partner_id)?.name ?? ""}` : ""}
                        {st.ende ? ` · bis ${datum(st.ende)}` : ""}
                        {v.vertragsnummer ? ` · Nr. ${v.vertragsnummer}` : ""}
                      </p>
                      {tel ? (
                        <a href={telHref(tel)} className="knopf knopf-rahmen knopf-klein mt-2">
                          {tel} anrufen
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-grau">Keine Verträge.</p>
            )}
          </Klappe>

          <Klappe id="dokumente" titel="Dokumente" stand={`${akte.dokumente.length}`}>
            {akte.dokumente.length ? (
              <ul className="grid gap-2">
                {akte.dokumente.map((d) => (
                  <li key={d.id}>
                    <DateiKnopf art="datei" href={`/admin/geraete/datei/${d.id}`} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
                      <span className="min-w-0 truncate font-semibold underline">{d.name || DOKUMENT_ARTEN[d.art]}</span>
                      <span className="shrink-0 text-sm text-grau">{DOKUMENT_ARTEN[d.art]}</span>
                    </DateiKnopf>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Keine Dokumente.</p>
            )}
          </Klappe>

          <Klappe id="kosten-und-abschreibung" titel="Kosten und Abschreibung">
            <Daten
              eintraege={[
                ["Anschaffungskosten", anlage.akCent ? euro(anlage.akCent) : "–"],
                ["Buchwert heute", art === "keine" || art === "sofort" ? "–" : euro(buchwertAm(anlage, heute))],
                ["Kosten laut Belegen", euro(kosten)],
                ["Rate", g.rate_cent && g.anschaffungsart !== "kauf" ? `${euro(g.rate_cent)} je ${{ monat: "Monat", quartal: "Quartal", jahr: "Jahr" }[g.rate_intervall]}` : ""],
              ]}
            />
          </Klappe>

          <Klappe id="verlauf" titel="Verlauf">
            {akte.eintraege.length || akte.stoerungen.length ? (
              <ul className="grid gap-3 text-sm">
                {akte.eintraege.slice(0, 15).map((x) => (
                  <li key={x.id}>
                    <span className="zahlen text-grau">{datum(x.datum)}</span> <span className="font-semibold">{x.titel}</span>
                    {x.ergebnis ? ` · ${ERGEBNIS[x.ergebnis]}` : ""}
                    {x.text ? <span className="block">{x.text}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Noch nichts.</p>
            )}
          </Klappe>
        </div>
        <Link href={bearbeiten} className="knopf knopf-rahmen">
          Bearbeiten, Kosten, Verträge
        </Link>
      </Inhalt>
    </>
  );
}
