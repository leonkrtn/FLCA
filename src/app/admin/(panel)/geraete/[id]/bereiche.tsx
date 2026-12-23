import { AuswahlFeld } from "@/components/auswahl-feld";
import Link from "@/components/ort-link";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Auswahl, Feld, Leer, Marke, Schalter, Tabelle, Textfeld } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { FinanzFelder } from "@/components/geraete/finanz-felder";
import { BildHochladen, DateiHochladen } from "@/components/geraete/hochladen";
import { StoerungKarte, StoerungMelden } from "@/components/geraete/stoerung";
import { Daten, FaelligListe, StufeMarke } from "@/components/geraete/teile";
import {
  abgangAufheben,
  abgangSpeichern,
  aufgabeErledigen,
  aufgabeLoeschen,
  aufgabeSpeichern,
  ausgeben,
  dokumentHinzufuegen,
  dokumentLoeschen,
  eintragLoeschen,
  eintragSpeichern,
  geraetFinanzenSpeichern,
  geraetLoeschen,
  geraetStammdatenSpeichern,
  softwareSpeichern,
  unterweisungEintragen,
  updateEintragen,
  vertragLoeschen,
  vertragSpeichern,
  vorlagenUebernehmen,
  zurueckgeben,
} from "@/lib/aktionen/geraete";
import { einstellungen } from "@/lib/einstellungen";
import { datum, datumZeit, euro, telHref } from "@/lib/format";
import { AFA_NAMEN, afaArt, afaPlan, buchwertAm } from "@/lib/geraete/afa";
import { type Akte, anlageVon, type Aufgabe, einrichtung, erNummer, geraeteListe, kostenJeJahr, partnerAuswahl, personen, signiert, type Vertrag } from "@/lib/geraete/daten";
import {
  ABGANG_ARTEN,
  ANSCHAFFUNGSARTEN,
  AUFGABEN_ARTEN,
  DOKUMENT_ARTEN,
  DOKUMENT_FUER_TEAM,
  EINHEITEN,
  faelligkeiten,
  intervallText,
  jahresKosten,
  KOSTENARTEN,
  stufe,
  unterweisungOffen,
  VERTRAGS_TYPEN,
  vertragStand,
} from "@/lib/geraete/regeln";
import { db } from "@/lib/supabase/admin";
import { leistungen } from "@/lib/termine";
import { berlinDatum } from "@/lib/zeit";

const cent = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toFixed(2).replace(".", ","));
const partnerName = (akte: Akte, id: string | null) => (id ? (akte.partner.get(id)?.name ?? "") : "");
const ERGEBNIS = { bestanden: "bestanden", maengel: "mit Mängeln", nicht_bestanden: "nicht bestanden" } as const;
const EINHEIT_OPT = Object.entries(EINHEITEN).map(([k, [, mehr]]) => [k, mehr]) as [string, string][];

// ---------------------------------------------------------------------------
// Übersicht
// ---------------------------------------------------------------------------

export async function Uebersicht({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const heute = berlinDatum();
  const [bilder, leute, e, partner] = await Promise.all([signiert([g.foto_pfad, g.typenschild_pfad, ...akte.stoerungen.flatMap((s) => s.foto_pfade)]), personen(), einstellungen(), partnerAuswahl()]);
  const naechste = faelligkeiten({ geraete: [g], aufgaben: akte.aufgaben, vertraege: akte.vertraege }, heute, e.geraete.vorlaufTage, true).slice(0, 6);
  const offen = akte.stoerungen.filter((s) => !s.behoben_am);
  const bei = akte.ausgaben.find((x) => !x.zurueck_am);
  const anlage = anlageVon(g, akte.kategorie);
  const art = afaArt(anlage);
  return (
    <div className="spalten">
      <div className="min-w-0">
        <Abschnitt titel="Auf einen Blick" aktion={<Link href="?bereich=stammdaten" className="hover:underline">bearbeiten</Link>}>
          <div className="flex flex-col gap-5 sm:flex-row">
            {g.foto_pfad && bilder.get(g.foto_pfad) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bilder.get(g.foto_pfad)} alt={g.name} className="h-40 w-full shrink-0 rounded bg-boden object-cover sm:w-48" />
            ) : null}
            <div className="min-w-0 flex-1">
              <Daten
                eintraege={[
                  ["Inventarnummer", g.inventarnummer],
                  ["Kategorie", akte.kategorie?.name],
                  ["Standort", [akte.standort?.name, g.ist_arbeitsplatz ? "Arbeitsplatz" : ""].filter(Boolean).join(" · ")],
                  ["Hersteller und Modell", [g.hersteller, g.modell].filter(Boolean).join(" ")],
                  ["Seriennummer", g.seriennummer],
                  ["Baujahr", g.baujahr],
                  ["Zuständig", g.zustaendig_id ? (akte.namen.get(g.zustaendig_id) ?? "") : "Inhaber und Büro"],
                  ["Software", g.software_version ? `${g.software_version}${g.software_stand_am ? ` (${datum(g.software_stand_am)})` : ""}` : ""],
                  ["Anschaffung", `${ANSCHAFFUNGSARTEN[g.anschaffungsart]}${g.anschaffung_am ? ` am ${datum(g.anschaffung_am)}` : ""}`],
                  ["Buchwert heute", art !== "keine" && art !== "sofort" ? euro(buchwertAm(anlage, heute)) : ""],
                  ["Lieferant", partnerName(akte, g.lieferant_id)],
                ]}
              />
            </div>
          </div>
          {g.beschreibung ? <p className="mt-4 whitespace-pre-line text-sm">{g.beschreibung}</p> : null}
        </Abschnitt>
        {offen.length ? (
          <Abschnitt titel="Offene Störungen">
            <div className="grid gap-3">
              {offen.map((s) => (
                <StoerungKarte key={s.id} s={s} fotos={bilder} namen={akte.namen} partner={partner} buero />
              ))}
            </div>
          </Abschnitt>
        ) : null}
        <Abschnitt titel="Als Nächstes" aktion={<Link href="?bereich=instandhaltung" className="hover:underline">alle Aufgaben</Link>}>
          <FaelligListe liste={naechste.map((f) => ({ ...f, geraetId: null, detail: "" }))} basis="/admin/geraete" leer="Keine Prüfung, Wartung oder Frist eingetragen." />
        </Abschnitt>
        {akte.kinder.length ? (
          <Abschnitt titel="Zubehör und Teile">
            <ul className="divide-y divide-linie">
              {akte.kinder.map((k) => (
                <li key={k.id}>
                  <Link href={`/admin/geraete/${k.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-papier">
                    <span className="font-semibold">{k.name}</span>
                    <span className="zahlen text-sm text-grau">
                      {k.inventarnummer}
                      {k.abgang_am ? " · ausgemustert" : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Abschnitt>
        ) : null}
      </div>
      <div>
        {!g.abgang_am ? (
          <>
            <Abschnitt titel="Wer hat es?">
              {bei ? (
                <div className="grid gap-3">
                  <p>
                    <span className="font-semibold">{bei.profil_name}</span>
                    <span className="block text-sm text-grau">seit {datumZeit(bei.ausgegeben_am)}</span>
                  </p>
                  <Formular aktion={zurueckgeben.bind(null, g.id)}>
                    <Senden art="rahmen" className="w-full" vorab="Zurück">
                      Zurückgegeben
                    </Senden>
                  </Formular>
                </div>
              ) : (
                <Formular aktion={ausgeben.bind(null, g.id)} className="grid gap-3">
                  <Auswahl label="Ausgeben an" name="profil_id" leer="– Person wählen –" optionen={leute.map((p) => [p.id, p.name])} />
                  <Feld label="Notiz (freiwillig)" name="notiz" />
                  <Senden art="rahmen" vorab="Ausgegeben">
                    Ausgeben
                  </Senden>
                </Formular>
              )}
            </Abschnitt>
            <Abschnitt titel="Störung melden">
              <StoerungMelden geraetId={g.id} buero />
            </Abschnitt>
          </>
        ) : (
          <Abschnitt titel="Ausgemustert">
            <p>
              {g.abgang_art ? ABGANG_ARTEN[g.abgang_art] : "Abgang"} am {datum(g.abgang_am)}
            </p>
          </Abschnitt>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stammdaten
// ---------------------------------------------------------------------------

export async function Stammdaten({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const [{ kategorien, standorte }, leute, alle, e, bilder, ls] = await Promise.all([einrichtung(), personen(), geraeteListe(), einstellungen(), signiert([g.foto_pfad, g.typenschild_pfad]), leistungen(false)]);
  const moegliche = alle.geraete.filter((x) => x.id !== g.id && !x.abgang_am);
  return (
    <>
      <Abschnitt titel="Stammdaten">
        <Formular aktion={geraetStammdatenSpeichern.bind(null, g.id)} className="grid gap-4 sm:grid-cols-2">
          <Feld label="Name" name="name" wert={g.name} required className="sm:col-span-2" />
          <Auswahl label="Kategorie" name="kategorie_id" wert={g.kategorie_id} leer="ohne Kategorie" optionen={kategorien.map((k) => [k.id, k.name])} />
          <Auswahl label="Standort" name="standort_id" wert={g.standort_id} leer="ohne Standort" optionen={standorte.map((s) => [s.id, s.name])} />
          <Feld label="Hersteller" name="hersteller" wert={g.hersteller} />
          <Feld label="Modell" name="modell" wert={g.modell} />
          <Feld label="Seriennummer" name="seriennummer" wert={g.seriennummer} />
          <Feld label="Baujahr" name="baujahr" wert={g.baujahr} inputMode="numeric" />
          <Auswahl label="Zuständig" name="zustaendig_id" wert={g.zustaendig_id} leer="Inhaber und Büro" optionen={leute.map((p) => [p.id, p.name])} />
          <Auswahl label="Gehört zu (Zubehör von)" name="parent_id" wert={g.parent_id} leer="eigenständiges Gerät" optionen={moegliche.map((x) => [x.id, `${x.name} (${x.inventarnummer})`])} />
          <Textfeld label="Beschreibung" name="beschreibung" wert={g.beschreibung} zeilen={3} className="sm:col-span-2" />
          <BildHochladen name="foto_pfad" label="Foto" vorhanden={g.foto_pfad} vorschau={g.foto_pfad ? (bilder.get(g.foto_pfad) ?? null) : null} />
          <BildHochladen name="typenschild_pfad" label="Typenschild" vorhanden={g.typenschild_pfad} vorschau={g.typenschild_pfad ? (bilder.get(g.typenschild_pfad) ?? null) : null} />
          <div className="sm:col-span-2">
            <Schalter label="QR-Etikett klebt am Gerät" name="qr_etikett" an={g.qr_etikett} hilfe="Nur zur Übersicht. Der Code funktioniert immer, auch ohne Haken." />
          </div>

          <fieldset className="grid gap-3 sm:col-span-2">
            <legend className="mb-1 font-semibold">Terminplanung</legend>
            <Schalter label="Ist ein Arbeitsplatz (Hebebühne, Platz)" name="ist_arbeitsplatz" an={g.ist_arbeitsplatz} hilfe={`Ist es als Defekt gemeldet, plant die Terminvergabe mit einem Platz weniger als „Fahrzeuge gleichzeitig“ (Einstellungen → Terminvergabe).`} />
            <details open={g.leistung_ids.length > 0}>
              <summary className="cursor-pointer text-sm font-semibold">Wird gebraucht für Leistungen{g.leistung_ids.length ? ` (${g.leistung_ids.length})` : ""}</summary>
              <p className="mt-1 text-sm text-grau">Sind alle Geräte für eine Leistung defekt, ist sie online nicht buchbar.</p>
              <div className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {ls.map((l) => (
                  <label key={l.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="leistung_ids" value={l.id} defaultChecked={g.leistung_ids.includes(l.id)} className="size-5 shrink-0" />
                    {l.name}
                  </label>
                ))}
              </div>
            </details>
          </fieldset>

          {e.geraete.unterweisung ? (
            <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
              <legend className="mb-1 font-semibold">Unterweisung</legend>
              <Schalter label="Unterweisung nötig" name="unterweisung" an={Boolean(g.unterweisung_monate)} hilfe="Mitarbeiter bestätigen in der Team-App, dass sie die Betriebsanweisung kennen." />
              <Feld label="Wiederholen alle … Monate" name="unterweisung_monate" wert={g.unterweisung_monate ?? 12} inputMode="numeric" />
            </fieldset>
          ) : (
            <input type="hidden" name="unterweisung" value={g.unterweisung_monate ? "on" : ""} />
          )}
          {!e.geraete.unterweisung && g.unterweisung_monate ? <input type="hidden" name="unterweisung_monate" value={g.unterweisung_monate} /> : null}
          <div className="sm:col-span-2">
            <Senden vorab="Gespeichert">Speichern</Senden>
          </div>
        </Formular>
      </Abschnitt>

      <Abschnitt titel={g.abgang_am ? "Ausgemustert" : "Ausmustern"}>
        {g.abgang_am ? (
          <div className="grid gap-3">
            <p>
              {g.abgang_art ? ABGANG_ARTEN[g.abgang_art] : "Abgang"} am {datum(g.abgang_am)}
              {g.abgang_erloes_netto_cent ? `, Erlös ${euro(g.abgang_erloes_netto_cent)} netto` : ""}
              {g.abgang_notiz ? ` · ${g.abgang_notiz}` : ""}
            </p>
            <Formular aktion={abgangAufheben.bind(null, g.id)} bestaetigen="Das Gerät wieder in den Bestand nehmen?">
              <Senden art="rahmen" klein>
                Wieder in den Bestand
              </Senden>
            </Formular>
          </div>
        ) : (
          <Formular aktion={abgangSpeichern.bind(null, g.id)} bestaetigen={`„${g.name}“ ausmustern? Es bleibt im Verlauf und im Anlagenspiegel des Jahres.`} className="grid gap-4 sm:grid-cols-3">
            <Feld label="Datum" name="abgang_am" typ="date" wert={berlinDatum()} />
            <Auswahl label="Grund" name="abgang_art" wert="verschrottung" optionen={Object.entries(ABGANG_ARTEN)} />
            <Feld label="Erlös netto (€), bei Verkauf" name="erloes" inputMode="decimal" />
            <Feld label="Notiz" name="abgang_notiz" className="sm:col-span-3" />
            <div className="sm:col-span-3">
              <Senden art="rahmen" vorab="Ausgemustert">
                Ausmustern
              </Senden>
            </div>
          </Formular>
        )}
      </Abschnitt>
      <Abschnitt titel="Löschen">
        <p className="mb-3 text-sm text-grau">Nur für Fehleingaben. Geräte mit Kaufpreis oder Eingangsrechnung bleiben fürs Anlagenverzeichnis und werden ausgemustert.</p>
        <Formular aktion={geraetLoeschen.bind(null, g.id)} bestaetigen={`„${g.name}“ mit Verlauf und Dokumenten endgültig löschen?`}>
          <Senden art="rahmen" klein>
            Endgültig löschen
          </Senden>
        </Formular>
      </Abschnitt>
    </>
  );
}

// ---------------------------------------------------------------------------
// Anschaffung und Kosten
// ---------------------------------------------------------------------------

export async function Finanzen({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const heute = berlinDatum();
  const partner = (await partnerAuswahl()).filter((p) => p.aktiv || p.id === g.lieferant_id || p.id === g.finanz_partner_id);
  const anlage = anlageVon(g, akte.kategorie);
  const art = afaArt(anlage);
  const plan = afaPlan(anlage);
  const jahr = Number(heute.slice(0, 4));
  const kosten = kostenJeJahr(akte.positionen);
  const kostenSumme = kosten.reduce((s, k) => s + k.netto, 0);
  const vertragsKosten = akte.vertraege.filter((v) => !vertragStand(v, heute).abgelaufen).reduce((s, v) => s + jahresKosten(v.kosten_cent, v.kosten_intervall), 0);
  const raten = g.anschaffungsart !== "kauf" && g.rate_cent ? jahresKosten(g.rate_cent, g.rate_intervall) : 0;
  const nd = g.nutzungsdauer_monate;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-linie lg:grid-cols-4">
        {(
          [
            ["Anschaffungskosten", anlage.akCent ? euro(anlage.akCent) : "–"],
            ["Buchwert heute", art === "keine" || art === "sofort" ? "–" : euro(buchwertAm(anlage, heute))],
            [`Kosten laut Belegen`, euro(kostenSumme)],
            ["Laufend je Jahr", euro(vertragsKosten + raten)],
          ] as const
        ).map(([t, w]) => (
          <div key={t} className="bg-weiss px-4 py-3">
            <span className="zahlen block text-2xl">{w}</span>
            <span className="text-xs text-grau">{t}</span>
          </div>
        ))}
      </div>
      <Abschnitt titel="Anschaffung">
        <Formular aktion={geraetFinanzenSpeichern.bind(null, g.id)} className="grid gap-6">
          <FinanzFelder
            partner={partner}
            ndVorschlag={akte.kategorie?.nutzungsdauer_jahre ?? 10}
            w={{
              anschaffungsart: g.anschaffungsart,
              lieferant_id: g.lieferant_id,
              anschaffung_am: g.anschaffung_am,
              inbetriebnahme_am: g.inbetriebnahme_am,
              ek_netto: cent(g.ek_netto_cent),
              nebenkosten_netto: cent(g.nebenkosten_netto_cent || null),
              afa_methode: g.afa_methode,
              nutzungsdauer_jahre: nd ? String(Math.floor(nd / 12)) : "",
              nutzungsdauer_monate_rest: nd && nd % 12 ? String(nd % 12) : "",
              finanz_partner_id: g.finanz_partner_id,
              vertragsnummer: g.vertragsnummer,
              rate: cent(g.rate_cent),
              rate_intervall: g.rate_intervall,
              anzahlung: cent(g.anzahlung_cent),
              restwert: cent(g.restwert_cent),
              zinssatz: g.zinssatz === null ? "" : String(g.zinssatz).replace(".", ","),
              laufzeit_beginn: g.laufzeit_beginn,
              laufzeit_ende: g.laufzeit_ende,
              kuendigungsfrist_wert: g.kuendigungsfrist_wert === null ? "" : String(g.kuendigungsfrist_wert),
              kuendigungsfrist_einheit: g.kuendigungsfrist_einheit,
            }}
          />
          <div>
            <Senden vorab="Gespeichert">Speichern</Senden>
          </div>
        </Formular>
      </Abschnitt>
      {plan.length ? (
        <Abschnitt titel="Abschreibung" aktion={<span className="text-sm text-grau">{AFA_NAMEN[art]}{art === "linear" ? `, ${Math.floor(anlage.nutzungsdauerMonate! / 12)} Jahre${anlage.nutzungsdauerMonate! % 12 ? ` ${anlage.nutzungsdauerMonate! % 12} Monate` : ""}` : ""}</span>}>
          <Tabelle kopf={["Jahr", { text: "Buchwert Anfang", zahl: true }, { text: "AfA", zahl: true }, { text: "Buchwert Ende", zahl: true }]}>
            {plan.map((p) => (
              <tr key={p.jahr} className={p.jahr === jahr ? "font-semibold" : ""}>
                <td className="zahlen">{p.jahr}</td>
                <td className="zahl">{euro(p.buchwertAnfang)}</td>
                <td className="zahl">{euro(p.afa)}</td>
                <td className="zahl">{euro(p.buchwertEnde)}</td>
              </tr>
            ))}
          </Tabelle>
          {g.abgang_am && g.abgang_erloes_netto_cent !== null ? <p className="mt-3 text-sm">Verkauft am {datum(g.abgang_am)} für {euro(g.abgang_erloes_netto_cent ?? 0)} netto.</p> : null}
        </Abschnitt>
      ) : null}
      <Abschnitt titel="Kosten laut Eingangsrechnungen" aktion={<Link href={`/admin/eingangsrechnungen/neu?geraet=${g.id}`} className="hover:underline">Rechnung erfassen</Link>}>
        {akte.positionen.length ? (
          <>
            <Tabelle kopf={["Datum", "Beleg", "Partner", "Bezeichnung", "Art", { text: "Netto", zahl: true }]}>
              {akte.positionen
                .sort((a, b) => (b.rechnung?.rechnungsdatum ?? "").localeCompare(a.rechnung?.rechnungsdatum ?? ""))
                .map((p) => (
                  <tr key={p.id} className="hover:bg-papier">
                    <td className="zahlen whitespace-nowrap">{datum(p.rechnung?.rechnungsdatum)}</td>
                    <td className="zahlen whitespace-nowrap">
                      <Link href={`/admin/eingangsrechnungen/${p.rechnung_id}`} className="hover:underline">
                        {p.rechnung ? erNummer(p.rechnung.nummer) : ""}
                      </Link>
                    </td>
                    <td>{partnerName(akte, p.rechnung?.partner_id ?? null)}</td>
                    <td>{p.bezeichnung}</td>
                    <td>{KOSTENARTEN[p.kostenart]}</td>
                    <td className="zahl">{euro(Number(p.netto_cent))}</td>
                  </tr>
                ))}
            </Tabelle>
            <p className="zahlen mt-3 text-sm">
              {kosten.map((k) => `${k.jahr}: ${euro(k.netto)}`).join(" · ")} · <span className="font-semibold">gesamt {euro(kostenSumme)}</span>
            </p>
          </>
        ) : (
          <Leer>Noch keine Eingangsrechnung zu diesem Gerät.</Leer>
        )}
      </Abschnitt>
    </>
  );
}

// ---------------------------------------------------------------------------
// Prüfung, Wartung, Pflege, Störungen
// ---------------------------------------------------------------------------

function AufgabeFelder({ a, partner, leute }: { a?: Aufgabe; partner: { id: string; name: string }[]; leute: { id: string; name: string }[] }) {
  return (
    <>
      <Feld label="Bezeichnung" name="name" wert={a?.name} required className="sm:col-span-2" />
      <Auswahl label="Art" name="art" wert={a?.art ?? "pruefung"} optionen={Object.entries(AUFGABEN_ARTEN)} />
      <div className="grid grid-cols-2 gap-2">
        <Feld label="Alle" name="intervall_wert" wert={a?.intervall_wert ?? 12} inputMode="numeric" />
        <Auswahl label="Einheit" name="intervall_einheit" wert={a?.intervall_einheit ?? "monat"} optionen={EINHEIT_OPT} />
      </div>
      <Feld label="Nächste Fälligkeit" name="naechste_am" typ="date" wert={a?.naechste_am} hilfe={a ? undefined : "Leer = ein Intervall ab heute, Pflege ab heute"} />
      <Auswahl label="Prüfer oder Service" name="partner_id" wert={a?.partner_id} leer="–" optionen={partner.map((p) => [p.id, p.name])} />
      <Auswahl label="Wer macht es (Pflege)" name="zustaendig_id" wert={a?.zustaendig_id} leer="wer zuständig ist, sonst alle" optionen={leute.map((p) => [p.id, p.name])} />
      <Feld label="Hinweis" name="beschreibung" wert={a?.beschreibung} />
    </>
  );
}

export async function Instandhaltung({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const heute = berlinDatum();
  const [partner, leute, e, fotos] = await Promise.all([partnerAuswahl(), personen(), einstellungen(), signiert(akte.stoerungen.flatMap((s) => s.foto_pfade))]);
  const aktiv = partner.filter((p) => p.aktiv);
  const reihenfolge = ["pruefung", "kalibrierung", "wartung", "pflege"];
  const aufgaben = [...akte.aufgaben].sort((a, b) => Number(b.aktiv) - Number(a.aktiv) || reihenfolge.indexOf(a.art) - reihenfolge.indexOf(b.art) || a.naechste_am.localeCompare(b.naechste_am));
  const letzter = (a: Aufgabe) => akte.eintraege.find((x) => x.aufgabe_id === a.id);
  return (
    <>
      <Abschnitt
        titel="Prüfungen, Wartung, Pflege"
        aktion={
          akte.kategorie ? (
            <Formular aktion={vorlagenUebernehmen.bind(null, g.id)}>
              <Senden art="rahmen" klein vorab="Übernommen">
                Vorlagen der Kategorie
              </Senden>
            </Formular>
          ) : null
        }
      >
        {aufgaben.length ? (
          <ul className="grid gap-3">
            {aufgaben.map((a) => {
              const st = stufe(a.naechste_am, heute, a.art === "pflege" ? 0 : e.geraete.vorlaufTage);
              const l = letzter(a);
              return (
                <li key={a.id} className={`rounded-lg border border-linie ${a.aktiv ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-semibold">{a.name}</p>
                      <p className="text-sm text-grau">
                        {AUFGABEN_ARTEN[a.art]} · {intervallText(a.intervall_wert, a.intervall_einheit)}
                        {a.partner_id && partnerName(akte, a.partner_id) ? ` · ${partnerName(akte, a.partner_id)}` : ""}
                        {a.zustaendig_id && akte.namen.get(a.zustaendig_id) ? ` · ${akte.namen.get(a.zustaendig_id)}` : ""}
                      </p>
                      {l ? (
                        <p className="text-sm text-grau">
                          Zuletzt {datum(l.datum)}
                          {l.ergebnis ? ` · ${ERGEBNIS[l.ergebnis]}` : ""}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <p className="zahlen font-semibold">{a.aktiv ? datum(a.naechste_am) : "pausiert"}</p>
                      {a.aktiv ? <StufeMarke stufe={st} /> : null}
                    </div>
                  </div>
                  <div className="grid gap-2 border-t border-linie px-4 py-3">
                    {a.aktiv ? (
                      <details open={st === "ueberfaellig" && a.art !== "pflege"}>
                        <summary className="cursor-pointer text-sm font-semibold">Erledigt eintragen</summary>
                        <Formular aktion={aufgabeErledigen.bind(null, a.id)} zuruecksetzen className="mt-3 grid gap-3 sm:grid-cols-2">
                          <Feld label="Datum" name="datum" typ="date" wert={heute} />
                          {a.art !== "pflege" ? (
                            <Auswahl label="Ergebnis" name="ergebnis" wert="bestanden" optionen={Object.entries(ERGEBNIS)} />
                          ) : (
                            <Auswahl label="Wer" name="person_id" leer="ich" optionen={leute.map((p) => [p.id, p.name])} />
                          )}
                          {a.art !== "pflege" ? <Auswahl label="Durch" name="partner_id" wert={a.partner_id} leer="selbst" optionen={aktiv.map((p) => [p.id, p.name])} /> : null}
                          <Feld label="Notiz" name="text" className={a.art !== "pflege" ? "" : "sm:col-span-2"} />
                          {a.art !== "pflege" ? (
                            <div className="sm:col-span-2">
                              <DateiHochladen ordner="geraet" feld="protokoll" label="Prüfprotokoll (freiwillig)" />
                            </div>
                          ) : null}
                          {a.art !== "pflege" ? <p className="text-sm text-grau sm:col-span-2">„Nicht bestanden“ meldet das Gerät als defekt, „mit Mängeln“ als Schaden.</p> : null}
                          <div className="sm:col-span-2">
                            <Senden vorab="Eingetragen">Eintragen</Senden>
                          </div>
                        </Formular>
                      </details>
                    ) : null}
                    <details>
                      <summary className="cursor-pointer text-sm text-grau">Ändern</summary>
                      <Formular aktion={aufgabeSpeichern.bind(null, g.id, a.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <AufgabeFelder a={a} partner={aktiv} leute={leute} />
                        <div className="sm:col-span-2">
                          <Schalter label="Aktiv" name="aktiv" an={a.aktiv} hilfe="Pausiert erinnert nicht." />
                        </div>
                        <div className="sm:col-span-2">
                          <Senden art="rahmen" klein vorab="Gespeichert">
                            Speichern
                          </Senden>
                        </div>
                      </Formular>
                      <Formular aktion={aufgabeLoeschen.bind(null, a.id)} bestaetigen={`„${a.name}“ entfernen? Erledigte Einträge bleiben im Verlauf.`}>
                        <Absenden className="mt-2 text-sm text-grau underline">entfernen</Absenden>
                      </Formular>
                    </details>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Leer>Noch keine Prüfung, Wartung oder Pflege.</Leer>
        )}
        <details className="mt-5 border-t border-linie pt-4">
          <summary className="knopf knopf-rahmen knopf-klein w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">Neue Aufgabe</summary>
          <Formular aktion={aufgabeSpeichern.bind(null, g.id, null)} zuruecksetzen className="mt-3 grid gap-3 sm:grid-cols-2">
            <AufgabeFelder partner={aktiv} leute={leute} />
            <div className="sm:col-span-2">
              <Senden vorab="Angelegt">Anlegen</Senden>
            </div>
          </Formular>
        </details>
      </Abschnitt>
      <Abschnitt titel="Störungen">
        {akte.stoerungen.length ? (
          <div className="grid gap-3">
            {akte.stoerungen.map((s) => (
              <StoerungKarte key={s.id} s={s} fotos={fotos} namen={akte.namen} partner={aktiv} buero />
            ))}
          </div>
        ) : (
          <Leer>Keine Störungen gemeldet.</Leer>
        )}
        {!g.abgang_am ? (
          <details className="mt-5 border-t border-linie pt-4">
            <summary className="knopf knopf-rahmen knopf-klein w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">Störung melden</summary>
            <div className="mt-3 max-w-xl">
              <StoerungMelden geraetId={g.id} buero />
            </div>
          </details>
        ) : null}
      </Abschnitt>
    </>
  );
}

// ---------------------------------------------------------------------------
// Software
// ---------------------------------------------------------------------------

export async function Software({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const leute = await personen();
  const updates = akte.eintraege.filter((x) => x.typ === "update");
  const lizenzen = akte.vertraege.filter((v) => v.typ === "lizenz");
  const heute = berlinDatum();
  return (
    <div className="grid gap-x-8 lg:grid-cols-2">
      <div>
        <Abschnitt titel="Stand">
          <Daten
            eintraege={[
              ["Version", g.software_version || "–"],
              ["Stand vom", g.software_stand_am ? datum(g.software_stand_am) : "–"],
            ]}
          />
          <Formular aktion={softwareSpeichern.bind(null, g.id)} className="mt-5 grid gap-3 border-t border-linie pt-4">
            <Schalter label="An Updates erinnern" name="pruefen" an={Boolean(g.update_intervall_wert)} hilfe="Fällig ein Intervall nach dem letzten Update." />
            <div className="grid grid-cols-2 gap-2">
              <Feld label="Alle" name="update_intervall_wert" wert={g.update_intervall_wert ?? 3} inputMode="numeric" />
              <Auswahl label="Einheit" name="update_intervall_einheit" wert={g.update_intervall_einheit} optionen={EINHEIT_OPT} />
            </div>
            <div>
              <Senden art="rahmen" klein vorab="Gespeichert">
                Speichern
              </Senden>
            </div>
          </Formular>
        </Abschnitt>
        <Abschnitt titel="Update eintragen">
          <Formular aktion={updateEintragen.bind(null, g.id)} zuruecksetzen className="grid gap-3 sm:grid-cols-2">
            <Feld label="Neue Version" name="version" required placeholder="z. B. 2026.3 oder Datenstand 11/2026" />
            <Feld label="Datum" name="datum" typ="date" wert={heute} />
            <Auswahl label="Wer" name="person_id" leer="ich" optionen={leute.map((p) => [p.id, p.name])} />
            <Feld label="Was ist neu (freiwillig)" name="text" />
            <div className="sm:col-span-2">
              <Senden vorab="Eingetragen">Eintragen</Senden>
            </div>
          </Formular>
        </Abschnitt>
      </div>
      <div>
        <Abschnitt titel="Updates">
          {updates.length ? (
            <ul className="divide-y divide-linie">
              {updates.map((u) => (
                <li key={u.id} className="py-2.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{u.version || u.titel}</span>
                    <span className="zahlen text-sm text-grau">{datum(u.datum)}</span>
                  </span>
                  {u.text ? <span className="block text-sm">{u.text}</span> : null}
                  {u.person_id && akte.namen.get(u.person_id) ? <span className="block text-xs text-grau">{akte.namen.get(u.person_id)}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <Leer>Noch kein Update eingetragen.</Leer>
          )}
        </Abschnitt>
        <Abschnitt titel="Lizenzen und Abos" aktion={<Link href="?bereich=vertraege" className="hover:underline">bei den Verträgen</Link>}>
          {lizenzen.length ? (
            <ul className="divide-y divide-linie">
              {lizenzen.map((v) => {
                const st = vertragStand(v, heute);
                return (
                  <li key={v.id} className="py-2.5">
                    <span className="font-semibold">{v.bezeichnung}</span>
                    <span className="block text-sm text-grau">
                      {st.ende ? `läuft bis ${datum(st.ende)}` : "unbefristet"}
                      {st.kuendigenBis ? ` · kündigen bis ${datum(st.kuendigenBis)}` : ""}
                      {v.kosten_cent ? ` · ${euro(v.kosten_cent)} je ${v.kosten_intervall === "einmalig" ? "einmalig" : { monat: "Monat", quartal: "Quartal", jahr: "Jahr" }[v.kosten_intervall]}` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Leer>Keine Lizenz eingetragen.</Leer>
          )}
        </Abschnitt>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Verträge
// ---------------------------------------------------------------------------

function VertragFelder({ v, partner, geraete, aktuell }: { v?: Vertrag; partner: { id: string; name: string }[]; geraete: { id: string; name: string; inventarnummer: string }[]; aktuell: string }) {
  const ids = v?.geraet_ids ?? [aktuell];
  return (
    <>
      <Auswahl label="Art" name="typ" wert={v?.typ ?? "garantie"} optionen={Object.entries(VERTRAGS_TYPEN)} />
      <Feld label="Bezeichnung" name="bezeichnung" wert={v?.bezeichnung} required placeholder="z. B. Herstellergarantie, Diagnose-Abo" />
      <Auswahl label="Partner" name="partner_id" wert={v?.partner_id} leer="–" optionen={partner.map((p) => [p.id, p.name])} />
      <Feld label="Vertrags- oder Policennummer" name="vertragsnummer" wert={v?.vertragsnummer} />
      <Feld label="Beginn" name="beginn" typ="date" wert={v?.beginn} />
      <Feld label="Ende" name="ende" typ="date" wert={v?.ende} hilfe="Leer = unbefristet" />
      <div className="sm:col-span-2">
        <Schalter label="Verlängert sich von selbst" name="automatische_verlaengerung" an={v?.automatische_verlaengerung ?? false} hilfe="Dann kommt die Erinnerung vor der Kündigungsfrist." />
      </div>
      <Feld label="Verlängerung um (Monate)" name="verlaengerung_monate" wert={v?.verlaengerung_monate ?? 12} inputMode="numeric" />
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
        <Feld label="Kündigungsfrist" name="kuendigungsfrist_wert" wert={v?.kuendigungsfrist_wert} inputMode="numeric" />
        <Auswahl label="Einheit" name="kuendigungsfrist_einheit" wert={v?.kuendigungsfrist_einheit ?? "monat"} optionen={[["tag", "Tage"], ["woche", "Wochen"], ["monat", "Monate"]]} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
        <Feld label="Kosten netto (€)" name="kosten" wert={cent(v?.kosten_cent)} inputMode="decimal" />
        <Auswahl label="je" name="kosten_intervall" wert={v?.kosten_intervall ?? "jahr"} optionen={[["monat", "Monat"], ["quartal", "Quartal"], ["jahr", "Jahr"], ["einmalig", "einmalig"]]} />
      </div>
      <Feld label="Gekündigt am" name="gekuendigt_am" typ="date" wert={v?.gekuendigt_am} />
      <Feld label="Lizenzschlüssel, Plätze" name="lizenzschluessel" wert={v?.lizenzschluessel} />
      <Feld label="Hotline" name="hotline" wert={v?.hotline} typ="tel" />
      <Feld label="Reaktionszeit" name="reaktionszeit" wert={v?.reaktionszeit} placeholder="z. B. 24 Stunden" />
      <Feld label="Selbstbeteiligung (€)" name="selbstbeteiligung" wert={cent(v?.selbstbeteiligung_cent)} inputMode="decimal" />
      <Textfeld label="Leistungsumfang, Deckung" name="leistungsumfang" wert={v?.leistungsumfang} zeilen={2} className="sm:col-span-2" />
      <Textfeld label="Notiz" name="notiz" wert={v?.notiz} zeilen={2} className="sm:col-span-2" />
      <label className="block sm:col-span-2">
        <span className="label">Gilt für Geräte</span>
        <AuswahlFeld name="geraet_ids" multiple defaultValue={ids} className="feld min-h-32">
          {geraete.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({x.inventarnummer})
            </option>
          ))}
        </AuswahlFeld>
        <span className="mt-1 block text-sm text-grau">Mehrere mit gedrückter Strg-/Cmd-Taste, am iPhone einfach antippen.</span>
      </label>
      <div className="sm:col-span-2">
        <Schalter label="Erinnern" name="erinnern" an={v?.erinnern ?? true} />
      </div>
    </>
  );
}

export async function Vertraege({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const heute = berlinDatum();
  const [partner, alle] = await Promise.all([partnerAuswahl(), geraeteListe()]);
  const geraete = alle.geraete.filter((x) => !x.abgang_am || x.id === g.id);
  const { data: docs } = akte.vertraege.length ? await db().from("geraet_dokumente").select("id, vertrag_id, name").in("vertrag_id", akte.vertraege.map((v) => v.id)) : { data: [] };
  return (
    <>
      <Abschnitt titel="Verträge, Garantie, Versicherung, Lizenzen">
        {akte.vertraege.length ? (
          <ul className="grid gap-3">
            {akte.vertraege.map((v) => {
              const st = vertragStand(v, heute);
              const dok = (docs ?? []).filter((d) => d.vertrag_id === v.id);
              return (
                <li key={v.id} className="rounded-lg border border-linie">
                  <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-semibold">{v.bezeichnung}</p>
                      <p className="text-sm text-grau">
                        {VERTRAGS_TYPEN[v.typ]}
                        {v.partner_id ? ` · ${partnerName(akte, v.partner_id)}` : ""}
                        {v.vertragsnummer ? ` · Nr. ${v.vertragsnummer}` : ""}
                        {v.geraet_ids.length > 1 ? ` · für ${v.geraet_ids.length} Geräte` : ""}
                      </p>
                      {v.kosten_cent ? <p className="text-sm">{euro(v.kosten_cent)} {v.kosten_intervall === "einmalig" ? "einmalig" : `je ${{ monat: "Monat", quartal: "Quartal", jahr: "Jahr" }[v.kosten_intervall]}`}</p> : null}
                      {v.hotline ? <p className="text-sm">Hotline: <a href={telHref(v.hotline)} className="underline">{v.hotline}</a></p> : null}
                      {dok.map((d) => (
                        <p key={d.id} className="text-sm">
                          <DateiKnopf art="datei" href={`/admin/geraete/datei/${d.id}`} className="underline">
                            {d.name || "Vertrag"}
                          </DateiKnopf>
                        </p>
                      ))}
                    </div>
                    <div className="text-right text-sm">
                      {st.ende ? <p className={`zahlen font-semibold ${st.abgelaufen ? "text-grau line-through" : ""}`}>bis {datum(st.ende)}</p> : <p className="text-grau">unbefristet</p>}
                      {st.kuendigenBis ? <p className="zahlen">kündigen bis {datum(st.kuendigenBis)}</p> : null}
                      {v.gekuendigt_am ? <Marke ton="hell">gekündigt {datum(v.gekuendigt_am)}</Marke> : null}
                    </div>
                  </div>
                  <details className="border-t border-linie px-4 py-3">
                    <summary className="cursor-pointer text-sm text-grau">Ändern</summary>
                    <Formular aktion={vertragSpeichern.bind(null, v.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                      <VertragFelder v={v} partner={partner} geraete={geraete} aktuell={g.id} />
                      <div className="sm:col-span-2">
                        <Senden art="rahmen" klein vorab="Gespeichert">
                          Speichern
                        </Senden>
                      </div>
                    </Formular>
                    <Formular aktion={dokumentHinzufuegen.bind(null, "vertrag", v.id)} zuruecksetzen className="mt-4 grid gap-3 border-t border-linie pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <input type="hidden" name="art" value="vertrag" />
                      <DateiHochladen ordner="geraet" label="Vertrag als PDF anhängen" />
                      <Senden art="rahmen" klein vorab="Angehängt">
                        Anhängen
                      </Senden>
                    </Formular>
                    <Formular aktion={vertragLoeschen.bind(null, v.id)} bestaetigen={`„${v.bezeichnung}“ löschen${v.geraet_ids.length > 1 ? " (für alle Geräte)" : ""}?`}>
                      <Absenden className="mt-3 text-sm text-grau underline">Vertrag löschen</Absenden>
                    </Formular>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <Leer>Noch kein Vertrag. Garantie, Wartungsvertrag, Versicherung oder Lizenz hier eintragen.</Leer>
        )}
      </Abschnitt>
      <Abschnitt titel="Neuer Vertrag">
        <Formular aktion={vertragSpeichern.bind(null, null)} zuruecksetzen className="grid gap-3 sm:grid-cols-2">
          <VertragFelder partner={partner.filter((p) => p.aktiv)} geraete={geraete} aktuell={g.id} />
          <div className="sm:col-span-2">
            <DateiHochladen ordner="geraet" feld="dokument" label="Vertrag als PDF (freiwillig)" />
          </div>
          <div className="sm:col-span-2">
            <Senden vorab="Angelegt">Anlegen</Senden>
          </div>
        </Formular>
      </Abschnitt>
    </>
  );
}

// ---------------------------------------------------------------------------
// Dokumente und Unterweisung
// ---------------------------------------------------------------------------

export async function Dokumente({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const [e, leute] = await Promise.all([einstellungen(), personen()]);
  const heute = berlinDatum();
  const mitUnterweisung = e.geraete.unterweisung && Boolean(g.unterweisung_monate);
  const mitarbeiter = leute.filter((p) => p.rolle === "mitarbeiter");
  const groesse = (b: number) => (!b ? "" : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  return (
    <div className="spalten">
      <div className="min-w-0">
        <Abschnitt titel="Dokumente">
          {akte.dokumente.length ? (
            <ul className="divide-y divide-linie">
              {akte.dokumente.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                  <span className="min-w-0">
                    <DateiKnopf art="datei" href={`/admin/geraete/datei/${d.id}`} className="font-semibold underline">
                      {d.name || DOKUMENT_ARTEN[d.art]}
                    </DateiKnopf>
                    <span className="block text-sm text-grau">
                      {DOKUMENT_ARTEN[d.art]} · {datum(d.erstellt_am)}
                      {d.groesse ? ` · ${groesse(d.groesse)}` : ""}
                      {d.fuer_team ? " · im Team sichtbar" : ""}
                    </span>
                  </span>
                  <Formular aktion={dokumentLoeschen.bind(null, d.id)} bestaetigen={`„${d.name}“ entfernen?`}>
                    <Absenden className="hover:underline">entfernen</Absenden>
                  </Formular>
                </li>
              ))}
            </ul>
          ) : (
            <Leer>Noch keine Dokumente.</Leer>
          )}
        </Abschnitt>
        {mitUnterweisung ? (
          <Abschnitt titel="Unterweisung" aktion={<span className="text-sm text-grau">alle {g.unterweisung_monate} Monate</span>}>
            {!akte.dokumente.some((d) => d.art === "betriebsanweisung") ? <p className="mb-3 hinweis">Es fehlt noch eine Betriebsanweisung. Ohne sie sieht das Team in der App nichts zum Lesen.</p> : null}
            {mitarbeiter.length ? (
              <ul className="divide-y divide-linie">
                {mitarbeiter.map((p) => {
                  const letzte = akte.unterweisungen.find((u) => u.profil_id === p.id);
                  const offen = unterweisungOffen(letzte, heute);
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="font-semibold">{p.name}</span>
                      {offen ? <Marke ton="rot">{letzte ? `abgelaufen ${datum(letzte.gueltig_bis)}` : "fehlt"}</Marke> : <Marke ton="ok">gültig bis {datum(letzte!.gueltig_bis)}</Marke>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Leer>Keine Mitarbeiter angelegt.</Leer>
            )}
            <details className="mt-4 border-t border-linie pt-4">
              <summary className="cursor-pointer text-sm font-semibold">Unterweisung eintragen (z. B. auf Papier unterschrieben)</summary>
              <Formular aktion={unterweisungEintragen.bind(null, g.id)} zuruecksetzen className="mt-3 grid gap-3 sm:grid-cols-3">
                <Auswahl label="Person" name="profil_id" optionen={leute.map((p) => [p.id, p.name])} />
                <Feld label="Datum" name="datum" typ="date" wert={heute} />
                <Feld label="Notiz" name="notiz" />
                <div className="sm:col-span-3">
                  <Senden art="rahmen" klein vorab="Eingetragen">
                    Eintragen
                  </Senden>
                </div>
              </Formular>
            </details>
            {akte.unterweisungen.length ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm text-grau">Nachweise ({akte.unterweisungen.length})</summary>
                <ul className="mt-2 divide-y divide-linie text-sm">
                  {akte.unterweisungen.map((u) => (
                    <li key={u.id} className="py-2">
                      {u.profil_name} · {datum(u.bestaetigt_am)} · {u.unterwiesen_von ? `eingetragen von ${akte.namen.get(u.unterwiesen_von) ?? "Büro"}` : "in der Team-App bestätigt"}
                      {u.notiz ? ` · ${u.notiz}` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Abschnitt>
        ) : null}
      </div>
      <div>
        <Abschnitt titel="Dokument hinzufügen">
          <Formular aktion={dokumentHinzufuegen.bind(null, "geraet", g.id)} zuruecksetzen className="grid gap-3">
            <DateiHochladen ordner="geraet" label="Datei" pflicht />
            <Auswahl label="Art" name="art" wert="anleitung" optionen={Object.entries(DOKUMENT_ARTEN)} />
            <Feld label="Name (freiwillig)" name="name" placeholder="sonst der Dateiname" />
            <Schalter label="Im Team sichtbar" name="fuer_team" an hilfe={`Nur ${DOKUMENT_FUER_TEAM.map((a) => DOKUMENT_ARTEN[a]).join(", ")}; Rechnungen und Verträge nie.`} />
            <Senden vorab="Hinzugefügt">Hinzufügen</Senden>
          </Formular>
        </Abschnitt>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Verlauf
// ---------------------------------------------------------------------------

const TYP_TEXT = { pruefung: "Prüfung", wartung: "Wartung", kalibrierung: "Kalibrierung", pflege: "Pflege", reparatur: "Reparatur", update: "Update", umzug: "Standort", notiz: "Notiz" } as const;

export async function Verlauf({ akte }: { akte: Akte }) {
  const g = akte.geraet;
  const [partner, leute] = await Promise.all([partnerAuswahl(), personen()]);
  type Punkt = { datum: string; zeit: string; titel: string; text?: string; art: string; eintrag?: (typeof akte.eintraege)[number] };
  const punkte: Punkt[] = [
    ...akte.eintraege.map((x) => ({ datum: x.datum, zeit: x.erstellt_am, titel: x.titel || TYP_TEXT[x.typ], text: [x.ergebnis ? ERGEBNIS[x.ergebnis] : "", x.text, x.partner_id ? partnerName(akte, x.partner_id) : "", x.person_id ? (akte.namen.get(x.person_id) ?? "") : ""].filter(Boolean).join(" · "), art: TYP_TEXT[x.typ], eintrag: x })),
    ...akte.stoerungen.flatMap((s) => [
      { datum: berlinDatum(new Date(s.gemeldet_am)), zeit: s.gemeldet_am, titel: `${s.art === "defekt" ? "Defekt" : "Schaden"} gemeldet`, text: [s.beschreibung, s.gemeldet_von ? (akte.namen.get(s.gemeldet_von) ?? "") : ""].filter(Boolean).join(" · "), art: "Störung" },
      ...(s.behoben_am ? [{ datum: berlinDatum(new Date(s.behoben_am)), zeit: s.behoben_am, titel: `${s.art === "defekt" ? "Defekt" : "Schaden"} behoben`, text: s.behebung, art: "Störung" }] : []),
    ]),
    ...akte.ausgaben.flatMap((a) => [
      { datum: berlinDatum(new Date(a.ausgegeben_am)), zeit: a.ausgegeben_am, titel: `Ausgegeben an ${a.profil_name}`, text: a.notiz, art: "Ausgabe" },
      ...(a.zurueck_am ? [{ datum: berlinDatum(new Date(a.zurueck_am)), zeit: a.zurueck_am, titel: `Zurück von ${a.profil_name}`, art: "Ausgabe" }] : []),
    ]),
    ...akte.unterweisungen.map((u) => ({ datum: berlinDatum(new Date(u.bestaetigt_am)), zeit: u.bestaetigt_am, titel: `Unterweisung ${u.profil_name}`, text: u.notiz, art: "Unterweisung" })),
    ...(g.anschaffung_am ? [{ datum: g.anschaffung_am, zeit: "", titel: ANSCHAFFUNGSARTEN[g.anschaffungsart] === "Kauf" ? "Angeschafft" : `${ANSCHAFFUNGSARTEN[g.anschaffungsart]} begonnen`, text: partnerName(akte, g.lieferant_id), art: "Anschaffung" }] : []),
    ...(g.abgang_am ? [{ datum: g.abgang_am, zeit: "", titel: `Ausgemustert: ${g.abgang_art ? ABGANG_ARTEN[g.abgang_art] : ""}`, text: g.abgang_notiz, art: "Abgang" }] : []),
  ].sort((a, b) => b.datum.localeCompare(a.datum) || b.zeit.localeCompare(a.zeit));
  const aktiv = partner.filter((p) => p.aktiv);
  return (
    <>
      <Abschnitt titel="Eintrag hinzufügen">
        <Formular aktion={eintragSpeichern.bind(null, g.id, null)} zuruecksetzen className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Auswahl label="Art" name="typ" wert="notiz" optionen={Object.entries(TYP_TEXT)} />
          <Feld label="Datum" name="datum" typ="date" wert={berlinDatum()} />
          <Feld label="Titel" name="titel" className="sm:col-span-2" />
          <Textfeld label="Text" name="text" zeilen={2} className="sm:col-span-2 lg:col-span-4" />
          <Auswahl label="Partner" name="partner_id" leer="–" optionen={aktiv.map((p) => [p.id, p.name])} />
          <Auswahl label="Person" name="person_id" leer="–" optionen={leute.map((p) => [p.id, p.name])} />
          <div className="sm:col-span-2 lg:col-span-4">
            <Senden vorab="Eingetragen">Eintragen</Senden>
          </div>
        </Formular>
      </Abschnitt>
      <Abschnitt titel="Verlauf">
        {punkte.length ? (
          <ol className="relative grid gap-0 border-l-2 border-linie pl-5">
            {punkte.map((p, i) => (
              <li key={i} className="relative pb-5 last:pb-0">
                <span className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full bg-tinte" aria-hidden />
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-grau">
                  <span className="zahlen">{datum(p.datum)}</span> · {p.art}
                </p>
                <p className="font-semibold">{p.titel}</p>
                {p.text ? <p className="whitespace-pre-line text-sm">{p.text}</p> : null}
                {p.eintrag ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-sm text-grau">ändern</summary>
                    <Formular aktion={eintragSpeichern.bind(null, g.id, p.eintrag.id)} className="mt-2 grid gap-3 sm:grid-cols-2">
                      <Auswahl label="Art" name="typ" wert={p.eintrag.typ} optionen={Object.entries(TYP_TEXT)} />
                      <Feld label="Datum" name="datum" typ="date" wert={p.eintrag.datum} />
                      <Feld label="Titel" name="titel" wert={p.eintrag.titel} className="sm:col-span-2" />
                      <Textfeld label="Text" name="text" wert={p.eintrag.text} zeilen={2} className="sm:col-span-2" />
                      {p.eintrag.ergebnis ? <Auswahl label="Ergebnis" name="ergebnis" wert={p.eintrag.ergebnis} optionen={Object.entries(ERGEBNIS)} /> : null}
                      {p.eintrag.version ? <Feld label="Version" name="version" wert={p.eintrag.version} /> : null}
                      <Auswahl label="Partner" name="partner_id" wert={p.eintrag.partner_id} leer="–" optionen={partner.map((x) => [x.id, x.name])} />
                      <Auswahl label="Person" name="person_id" wert={p.eintrag.person_id} leer="–" optionen={leute.map((x) => [x.id, x.name])} />
                      <div className="knopfreihe knopfreihe-frei sm:col-span-2">
                        <Senden art="rahmen" klein vorab="Gespeichert">
                          Speichern
                        </Senden>
                      </div>
                    </Formular>
                    <Formular aktion={eintragLoeschen.bind(null, p.eintrag.id)} bestaetigen="Eintrag löschen?">
                      <Absenden className="mt-2 text-sm text-grau underline">löschen</Absenden>
                    </Formular>
                  </details>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <Leer>Noch nichts passiert.</Leer>
        )}
      </Abschnitt>
    </>
  );
}
