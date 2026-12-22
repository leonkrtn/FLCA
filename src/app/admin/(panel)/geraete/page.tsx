import Link from "@/components/ort-link";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Auswahl, Feld, Kopf, Leer, Marke, Reiter, Schalter, Tabelle } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { FaelligListe, StatusMarke } from "@/components/geraete/teile";
import {
  geraetAnlegen,
  geraeteEinstellungenSpeichern,
  kategorieLoeschen,
  kategorieSpeichern,
  standortLoeschen,
  standortSpeichern,
  vorlageLoeschen,
  vorlageSpeichern,
} from "@/lib/aktionen/geraete";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { datum, euro } from "@/lib/format";
import { afaArt, sammelpostenGemischt } from "@/lib/geraete/afa";
import { anlageVon, einrichtung, faelligLaden, geraeteListe, type ListenGeraet, partnerAuswahl, personen, ueberbuchteTermine } from "@/lib/geraete/daten";
import { anlagenspiegel } from "@/lib/geraete/export";
import { ANSCHAFFUNGSARTEN, AUFGABEN_ARTEN, EINHEITEN, intervallText } from "@/lib/geraete/regeln";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Geräte" };

type Ansicht = "bestand" | "faellig" | "anlagen" | "einrichtung";

export default async function Geraete({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await benutzerMitRecht("geraete");
  const sp = await searchParams;
  const ansicht: Ansicht = (["bestand", "faellig", "anlagen", "einrichtung"] as const).find((a) => a === sp.ansicht) ?? "bestand";
  const [{ geraete, unmigriert }, f] = await Promise.all([geraeteListe(), faelligLaden(true)]);
  if (unmigriert) {
    return (
      <>
        <Kopf titel="Geräte" />
        <Abschnitt titel="Noch nicht eingerichtet">
          <p>
            Die Geräteverwaltung braucht ihre Tabellen. Bitte im Supabase SQL-Editor die Migration <span className="font-semibold">20261208100000_geraete.sql</span> ausführen und die Seite neu laden.
          </p>
        </Abschnitt>
      </>
    );
  }
  const zaehler = f.liste.filter((x) => x.stufe === "ueberfaellig").length + f.stoerungen.filter((s) => s.art === "defekt").length;
  const r = (a: Ansicht) => `/admin/geraete?ansicht=${a}`;
  return (
    <>
      <Kopf titel="Geräte" unter={`${geraete.filter((g) => !g.abgang_am).length} im Bestand`}>
        <Link href="/admin/geraete/etiketten" className="knopf knopf-rahmen">
          QR-Etiketten
        </Link>
        <Link href="/admin/geraete?neu=1" className="knopf knopf-dunkel">
          Gerät anlegen
        </Link>
      </Kopf>
      {sp.nicht ? <p className="mb-4 bg-kreide px-4 py-3 font-semibold">Zur Nummer „{sp.nicht}“ gibt es kein Gerät.</p> : null}
      {sp.neu ? <Neu geraete={geraete} /> : null}
      <Reiter
        aktiv={r(ansicht)}
        eintraege={[
          { href: r("bestand"), text: "Bestand" },
          { href: r("faellig"), text: "Fällig", anzahl: zaehler },
          { href: r("anlagen"), text: "Anlagen und AfA" },
          { href: r("einrichtung"), text: "Einrichtung" },
        ]}
      />
      {ansicht === "bestand" ? <Bestand geraete={geraete} sp={sp} /> : null}
      {ansicht === "faellig" ? <Faellig f={f} /> : null}
      {ansicht === "anlagen" ? <Anlagen jahr={Number(sp.jahr) || Number(berlinDatum().slice(0, 4))} geraete={geraete} /> : null}
      {ansicht === "einrichtung" ? <Einrichtung /> : null}
    </>
  );
}

async function Neu({ geraete }: { geraete: ListenGeraet[] }) {
  const [{ kategorien, standorte }, leute, partner] = await Promise.all([einrichtung(), personen(), partnerAuswahl()]);
  return (
    <Abschnitt titel="Gerät anlegen" aktion={<Link href="/admin/geraete" className="text-sm text-grau underline">abbrechen</Link>}>
      <Formular aktion={geraetAnlegen} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Feld label="Name" name="name" required placeholder="z. B. Hebebühne 2" className="sm:col-span-2" />
        <Auswahl label="Kategorie" name="kategorie_id" leer="ohne Kategorie" optionen={kategorien.map((k) => [k.id, k.name])} />
        <Auswahl label="Standort" name="standort_id" leer="ohne Standort" optionen={standorte.map((s) => [s.id, s.name])} />
        <Feld label="Hersteller" name="hersteller" />
        <Feld label="Modell" name="modell" />
        <Feld label="Seriennummer" name="seriennummer" />
        <Auswahl label="Zuständig" name="zustaendig_id" leer="Inhaber und Büro" optionen={leute.map((p) => [p.id, p.name])} />
        <Auswahl label="Anschaffung" name="anschaffungsart" wert="kauf" optionen={Object.entries(ANSCHAFFUNGSARTEN)} />
        <Feld label="Angeschafft am" name="anschaffung_am" typ="date" />
        <Feld label="Kaufpreis netto (€)" name="ek_netto" inputMode="decimal" hilfe="Bei Leasing und Miete leer lassen" />
        <Auswahl label="Lieferant" name="lieferant_id" leer="–" optionen={partner.filter((p) => p.aktiv).map((p) => [p.id, p.name])} />
        <Auswahl label="Gehört zu (Zubehör)" name="parent_id" leer="eigenständiges Gerät" optionen={geraete.filter((g) => !g.abgang_am).map((g) => [g.id, `${g.name} (${g.inventarnummer})`])} className="sm:col-span-2" />
        <p className="text-sm text-grau sm:col-span-2 lg:col-span-4">Die Inventarnummer wird automatisch vergeben. Prüfungen und Pflege aus den Vorlagen der Kategorie kommen von selbst dazu.</p>
        <div className="sm:col-span-2 lg:col-span-4">
          <Senden vorab="Angelegt">Anlegen</Senden>
        </div>
      </Formular>
    </Abschnitt>
  );
}

async function Bestand({ geraete, sp }: { geraete: ListenGeraet[]; sp: Record<string, string | undefined> }) {
  const { kategorien, standorte } = await einrichtung();
  const status = sp.status ?? "aktiv";
  const q = (sp.q ?? "").trim().toLowerCase();
  const katName = (id: string | null) => kategorien.find((k) => k.id === id)?.name ?? "";
  const ortName = (id: string | null) => standorte.find((s) => s.id === id)?.name ?? "";
  const eltern = new Map(geraete.map((g) => [g.id, g]));
  const liste = geraete
    .filter((g) => (status === "ausgemustert" ? Boolean(g.abgang_am) : status === "alle" ? true : !g.abgang_am))
    .filter((g) => (status === "defekt" ? g.status === "defekt" || g.status === "schaden" : status === "pruefung" ? !g.pruefgerecht : true))
    .filter((g) => !sp.kategorie || g.kategorie_id === sp.kategorie)
    .filter((g) => !sp.standort || g.standort_id === sp.standort)
    .filter((g) => !q || [g.name, g.inventarnummer, g.hersteller, g.modell, g.seriennummer, g.bei ?? ""].some((x) => x.toLowerCase().includes(q)));
  const heute = berlinDatum();
  return (
    <>
      <form className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Name, Nummer, Seriennummer, Person" className="feld" aria-label="Suche" />
        <select name="kategorie" defaultValue={sp.kategorie ?? ""} className="feld" aria-label="Kategorie">
          <option value="">Alle Kategorien</option>
          {kategorien.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
        <select name="standort" defaultValue={sp.standort ?? ""} className="feld" aria-label="Standort">
          <option value="">Alle Standorte</option>
          {standorte.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} className="feld" aria-label="Status">
          <option value="aktiv">Im Bestand</option>
          <option value="defekt">Mit Schaden oder Defekt</option>
          <option value="pruefung">Prüfung überfällig</option>
          <option value="ausgemustert">Ausgemustert</option>
          <option value="alle">Alle</option>
        </select>
        <button type="submit" className="knopf knopf-rahmen">
          Filtern
        </button>
      </form>
      {!liste.length ? (
        <Leer>{geraete.length ? "Keine Geräte zu diesem Filter." : "Noch keine Geräte. Oben rechts „Gerät anlegen“."}</Leer>
      ) : (
        <>
          {/* Handy: Karten */}
          <ul className="grid gap-2 md:hidden">
            {liste.map((g) => (
              <li key={g.id}>
                <Link href={`/admin/geraete/${g.id}`} className="block rounded-lg bg-weiss px-4 py-3 active:bg-papier">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-semibold">{g.name}</span>
                    <span className="zahlen shrink-0 text-sm text-grau">{g.inventarnummer}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm text-grau">{[katName(g.kategorie_id), ortName(g.standort_id), g.bei ? `bei ${g.bei}` : ""].filter(Boolean).join(" · ")}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusMarke status={g.status} pruefgerecht={g.pruefgerecht} />
                    {g.naechste ? <span className={`text-xs ${g.naechste.datum < heute ? "font-semibold text-rot" : "text-grau"}`}>{g.naechste.titel} {datum(g.naechste.datum)}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {/* Rechner: Tabelle */}
          <div className="hidden bg-weiss p-4 md:block md:p-6">
            <Tabelle kopf={["Nummer", "Gerät", "Kategorie", "Standort", "Status", "Bei", "Nächste Prüfung"]}>
              {liste.map((g) => (
                <tr key={g.id} className="hover:bg-papier">
                  <td className="zahlen whitespace-nowrap font-semibold">
                    <Link href={`/admin/geraete/${g.id}`} className="hover:underline">
                      {g.inventarnummer}
                    </Link>
                  </td>
                  <td>
                    <Link href={`/admin/geraete/${g.id}`} className="font-semibold hover:underline">
                      {g.name}
                    </Link>
                    <span className="block text-xs text-grau">
                      {[g.hersteller, g.modell].filter(Boolean).join(" ")}
                      {g.parent_id && eltern.get(g.parent_id) ? `${g.hersteller || g.modell ? " · " : ""}Teil von ${eltern.get(g.parent_id)!.name}` : ""}
                    </span>
                  </td>
                  <td>{katName(g.kategorie_id)}</td>
                  <td>{ortName(g.standort_id)}</td>
                  <td>
                    <StatusMarke status={g.status} pruefgerecht={g.pruefgerecht} />
                  </td>
                  <td>{g.bei ?? ""}</td>
                  <td className={`zahlen whitespace-nowrap ${g.naechste && g.naechste.datum < heute ? "font-semibold text-rot" : ""}`}>
                    {g.naechste ? (
                      <>
                        {datum(g.naechste.datum)}
                        <span className="block max-w-48 truncate text-xs font-normal text-grau">{g.naechste.titel}</span>
                      </>
                    ) : (
                      ""
                    )}
                  </td>
                </tr>
              ))}
            </Tabelle>
          </div>
        </>
      )}
    </>
  );
}

async function Faellig({ f }: { f: Awaited<ReturnType<typeof faelligLaden>> }) {
  const ueber = await ueberbuchteTermine();
  const gruppen = [
    { titel: "Überfällig", liste: f.liste.filter((x) => x.stufe === "ueberfaellig") },
    { titel: "Bald fällig", liste: f.liste.filter((x) => x.stufe === "bald") },
  ];
  const spaeter = f.liste.filter((x) => x.stufe === "spaeter");
  return (
    <div className="grid gap-x-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        {gruppen.map((g) => (
          <Abschnitt key={g.titel} titel={`${g.titel}${g.liste.length ? ` (${g.liste.length})` : ""}`}>
            <FaelligListe liste={g.liste} basis="/admin/geraete" leer={g.titel === "Überfällig" ? "Nichts überfällig." : "In nächster Zeit steht nichts an."} />
          </Abschnitt>
        ))}
        <Abschnitt titel={`Später (${spaeter.length})`}>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-grau">Anzeigen</summary>
            <div className="mt-2">
              <FaelligListe liste={spaeter} basis="/admin/geraete" />
            </div>
          </details>
        </Abschnitt>
      </div>
      <div>
        <Abschnitt titel="Offene Störungen">
          {f.stoerungen.length ? (
            <ul className="divide-y divide-linie">
              {f.stoerungen.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/geraete/${s.geraet.id}?bereich=instandhaltung`} className="block py-2.5 hover:bg-papier">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-semibold">{s.geraet.name}</span>
                      <Marke ton={s.art === "defekt" ? "rot" : "warnung"}>{s.art === "defekt" ? "Defekt" : "Schaden"}</Marke>
                    </span>
                    <span className="block truncate text-sm text-grau">
                      {datum(s.gemeldet_am)} · {s.beschreibung}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Leer>Keine offenen Störungen.</Leer>
          )}
        </Abschnitt>
        {ueber.length ? (
          <Abschnitt titel="Überbucht wegen Ausfall">
            <p className="mb-3 text-sm text-grau">An diesen Terminen sind mehr Fahrzeuge da, als Arbeitsplätze laufen. Bitte verschieben oder einen Platz freimachen.</p>
            <ul className="divide-y divide-linie">
              {ueber.map((t) => (
                <li key={t.id}>
                  <Link href={`/admin/termine/${t.id}`} className="flex items-baseline justify-between gap-3 py-2.5 hover:bg-papier">
                    <span className="min-w-0 truncate">
                      <span className="font-semibold">{t.leistung_name}</span>
                      {t.kennzeichen ? <span className="text-grau"> · {t.kennzeichen}</span> : null}
                    </span>
                    <span className="zahlen shrink-0 text-sm">{new Date(t.beginn).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Abschnitt>
        ) : null}
      </div>
    </div>
  );
}

async function Anlagen({ jahr, geraete }: { jahr: number; geraete: ListenGeraet[] }) {
  const [s, { kategorien }] = await Promise.all([anlagenspiegel(jahr), einrichtung()]);
  const heute = Number(berlinDatum().slice(0, 4));
  const ersteJahre = geraete.map((g) => Number(g.anschaffung_am?.slice(0, 4))).filter((j) => j > 1900);
  const jahre = Array.from({ length: Math.max(1, heute - Math.min(heute, ...ersteJahre) + 2) }, (_, i) => heute + 1 - i);
  const gemischt = sammelpostenGemischt(geraete.map((g) => anlageVon(g, kategorien.find((k) => k.id === g.kategorie_id))));
  const ohneEk = geraete.filter((g) => !g.abgang_am && (g.anschaffungsart === "kauf" || g.anschaffungsart === "finanzierung") && (!g.ek_netto_cent || !g.anschaffung_am));
  const sofort = geraete.filter((g) => afaArt(anlageVon(g)) === "sofort" && g.anschaffung_am?.startsWith(String(jahr)));
  const z = s.summe;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <form className="flex items-end gap-2">
          <input type="hidden" name="ansicht" value="anlagen" />
          <label className="block">
            <span className="label">Jahr</span>
            <select name="jahr" defaultValue={jahr} className="feld w-32">
              {jahre.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="knopf knopf-rahmen">
            Anzeigen
          </button>
        </form>
        <div className="knopfreihe knopfreihe-frei">
          <DateiKnopf art="datei" href={`/admin/geraete/anlagen/export?jahr=${jahr}&format=pdf`} className="knopf knopf-rahmen">
            Anlagenspiegel PDF
          </DateiKnopf>
          <DateiKnopf art="datei" href={`/admin/geraete/anlagen/export?jahr=${jahr}&format=csv`} className="knopf knopf-rahmen">
            CSV (Excel)
          </DateiKnopf>
          <DateiKnopf art="datei" href={`/admin/geraete/anlagen/export?jahr=${jahr}&format=datev`} className="knopf knopf-rahmen">
            DATEV: AfA-Buchungen
          </DateiKnopf>
        </div>
      </div>
      {gemischt.includes(jahr) ? (
        <p className="mb-4 bg-kreide px-4 py-3 text-sm">
          <span className="font-semibold">Sammelposten {jahr} gemischt:</span> Das Wahlrecht gilt für alle Güter von 250 bis 1.000 € eines Jahres einheitlich. Bitte entweder alle in den Sammelposten oder keines.
        </p>
      ) : null}
      {ohneEk.length ? (
        <p className="mb-4 bg-weiss px-4 py-3 text-sm">
          <span className="font-semibold">Ohne Kaufpreis oder Datum ({ohneEk.length}):</span>{" "}
          {ohneEk.slice(0, 8).map((g, i) => (
            <span key={g.id}>
              {i ? ", " : ""}
              <Link href={`/admin/geraete/${g.id}?bereich=finanzen`} className="underline">
                {g.name}
              </Link>
            </span>
          ))}
          {ohneEk.length > 8 ? " …" : ""}. Sie fehlen im Anlagenspiegel.
        </p>
      ) : null}
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-linie lg:grid-cols-4">
        {[
          ["Buchwert 01.01.", z.buchwertAnfang],
          ["Zugänge", z.zugang],
          [`AfA ${jahr}`, z.afaJahr],
          ["Buchwert 31.12.", z.buchwertEnde],
        ].map(([t, w]) => (
          <div key={t as string} className="bg-weiss px-4 py-3">
            <span className="zahlen block text-2xl">{euro(w as number)}</span>
            <span className="text-xs text-grau">{t}</span>
          </div>
        ))}
      </div>
      {s.eintraege.length ? (
        <div className="bg-weiss p-4 md:p-6">
          <Tabelle kopf={["Nummer", "Gerät", "Anschaffung", "Art", { text: "AK", zahl: true }, { text: `AfA ${jahr}`, zahl: true }, { text: "AfA kum.", zahl: true }, { text: "Buchwert 31.12.", zahl: true }]}>
            {s.jeKategorie.map((k) => (
              <KategorieZeilen key={k.name} name={k.name} summe={k.summe} eintraege={s.eintraege.filter((x) => (x.kategorie?.name ?? "Ohne Kategorie") === k.name)} />
            ))}
            <tr className="font-semibold">
              <td />
              <td>Gesamt</td>
              <td />
              <td />
              <td className="zahl">{euro(z.akAnfang + z.zugang)}</td>
              <td className="zahl">{euro(z.afaJahr)}</td>
              <td className="zahl">{euro(z.afaKumEnde + z.afaAbgang)}</td>
              <td className="zahl">{euro(z.buchwertEnde)}</td>
            </tr>
          </Tabelle>
          {z.restbuchwertAbgang !== null ? (
            <p className="mt-3 text-sm">
              Abgänge {jahr}: Restbuchwert {euro(z.restbuchwertAbgang)}, Erlöse {euro(z.erloes ?? 0)}, {(z.ergebnis ?? 0) >= 0 ? "Gewinn" : "Verlust"} {euro(Math.abs(z.ergebnis ?? 0))}.
            </p>
          ) : null}
        </div>
      ) : (
        <Leer>Für {jahr} steht nichts im Anlagenverzeichnis.</Leer>
      )}
      {sofort.length ? <p className="mt-3 text-sm text-grau">Sofort als Aufwand gebucht ({jahr}, bis 250 €): {sofort.map((g) => g.name).join(", ")}.</p> : null}
      <p className="mt-3 text-sm text-grau">Konten und Nutzungsdauern sind Vorschläge nach SKR03 und AfA-Tabelle (Einrichtung). Vor dem ersten Export mit dem Steuerberater abgleichen.</p>
    </>
  );
}

function KategorieZeilen({ name, summe, eintraege }: { name: string; summe: Awaited<ReturnType<typeof anlagenspiegel>>["summe"]; eintraege: Awaited<ReturnType<typeof anlagenspiegel>>["eintraege"] }) {
  const ART = { gwg: "GWG", sammelposten: "Sammelposten", linear: "linear", sofort: "sofort", keine: "–" } as const;
  return (
    <>
      <tr>
        <td colSpan={8} className="!border-b-0 !pt-5 text-xs font-semibold uppercase tracking-[0.08em] text-grau">
          {name}
        </td>
      </tr>
      {eintraege.map(({ geraet: g, zeile: z, art }) => (
        <tr key={g.id} className="hover:bg-papier">
          <td className="zahlen">
            <Link href={`/admin/geraete/${g.id}?bereich=finanzen`} className="hover:underline">
              {g.inventarnummer}
            </Link>
          </td>
          <td>
            {g.name}
            {z.restbuchwertAbgang !== null ? <span className="block text-xs text-grau">Abgang {datum(g.abgang_am)}</span> : null}
          </td>
          <td className="zahlen whitespace-nowrap">{datum(g.anschaffung_am)}</td>
          <td>{ART[art]}</td>
          <td className="zahl">{euro(z.akAnfang + z.zugang)}</td>
          <td className="zahl">{euro(z.afaJahr)}</td>
          <td className="zahl">{euro(z.afaKumEnde + z.afaAbgang)}</td>
          <td className="zahl">{euro(z.buchwertEnde)}</td>
        </tr>
      ))}
      <tr className="text-grau">
        <td />
        <td>Summe {name}</td>
        <td />
        <td />
        <td className="zahl">{euro(summe.akAnfang + summe.zugang)}</td>
        <td className="zahl">{euro(summe.afaJahr)}</td>
        <td className="zahl">{euro(summe.afaKumEnde + summe.afaAbgang)}</td>
        <td className="zahl">{euro(summe.buchwertEnde)}</td>
      </tr>
    </>
  );
}

/** Raster der Kategorien: Name, Jahre, Konto, Knopf, löschen (am Handy Knopf und löschen in einer zweiten Zeile). */
const KAT = "grid grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_6rem_8rem_4rem] [&_p[role=status]]:col-span-full [&_p[role=status]]:mt-0";
/** Raster der Standorte: Name, Knopf, löschen. */
const ORT = "grid grid-cols-[minmax(0,1fr)_8rem_4rem] items-center gap-2 [&_p[role=status]]:col-span-full [&_p[role=status]]:mt-0";

const KONTEN: [string, string][] = [
  ["kreditorSammel", "Kreditoren (Sammel)"],
  ["anlagenSonstige", "Anlagen ohne Konto"],
  ["gwg", "GWG"],
  ["sammelposten", "Sammelposten"],
  ["sofort", "Sofort-Aufwand"],
  ["afa", "AfA Sachanlagen"],
  ["afaGwg", "AfA GWG"],
  ["afaSammelposten", "AfA Sammelposten"],
  ["wartung", "Wartung und Prüfung"],
  ["reparatur", "Reparatur"],
  ["teile", "Teile und Material"],
  ["lizenz", "Lizenzen und Software"],
  ["miete", "Miete"],
  ["leasing", "Leasing"],
  ["versicherung", "Versicherung"],
  ["sonstiges", "Sonstiges"],
  ["abgangRestbuchwert", "Abgang Restbuchwert"],
  ["abgangErloes", "Erlös Anlagenverkauf"],
];

async function Einrichtung() {
  const [e, { kategorien, standorte, vorlagen }] = await Promise.all([einstellungen(), einrichtung()]);
  return (
    <>
      {/* Kategorien über die volle Breite: ihre Zeilen haben fünf Spalten und brauchen den Platz. Die übrigen
          Abschnitte stehen paarweise direkt im Raster und werden so gleich hoch. */}
      <div className="grid gap-x-8 xl:grid-cols-2">
        <Abschnitt titel="Erinnerungen und Unterweisung">
          <Formular aktion={geraeteEinstellungenSpeichern} className="grid gap-4">
            <Feld label="Erinnern so viele Tage vorher" name="vorlaufTage" wert={e.geraete.vorlaufTage} inputMode="numeric" hilfe="Für Prüfungen, Wartung, Kündigungsfristen, Garantie- und Vertragsende. Push an die zuständige Person und das Büro, ohne Zuständigen an Inhaber und Büro." />
            <Schalter label="Unterweisungen an Geräten" name="unterweisung" an={e.geraete.unterweisung} hilfe="Mitarbeiter bestätigen in der Team-App, dass sie die Betriebsanweisung kennen. Je Gerät mit Intervall einschalten." />
            <div>
              <Senden vorab="Gespeichert">Speichern</Senden>
            </div>
          </Formular>
        </Abschnitt>
        <Abschnitt titel="Standorte">
          <div className={ORT}>
            {standorte.map((s) => (
              <div key={s.id} className="contents">
                <Formular aktion={standortSpeichern.bind(null, s.id)} className="contents">
                  <input name="name" defaultValue={s.name} aria-label="Name des Standorts" className="feld" />
                  <Senden art="rahmen" className="w-full" vorab="Gespeichert">
                    Speichern
                  </Senden>
                </Formular>
                <Formular aktion={standortLoeschen.bind(null, s.id)} bestaetigen={`Standort „${s.name}“ löschen?`} className="contents">
                  <Absenden className="min-h-12 text-sm text-grau underline">löschen</Absenden>
                </Formular>
              </div>
            ))}
          </div>
          <div className={`mt-5 border-t border-linie pt-4 ${ORT}`}>
            <Formular aktion={standortSpeichern.bind(null, null)} zuruecksetzen className="contents">
              <input name="name" placeholder="Neuer Standort, z. B. Bühne 3" aria-label="Neuer Standort" className="feld" />
              <Senden art="rahmen" className="w-full" vorab="Angelegt">
                Anlegen
              </Senden>
            </Formular>
          </div>
        </Abschnitt>
      </div>
        <Abschnitt titel="Kategorien" aktion={<span className="text-sm text-grau">Nutzungsdauer und Anlagenkonto sind Vorschläge</span>}>
          {/* Ein Raster für Kopf, Zeilen und neue Zeile: Felder, Knopf und „löschen“ stehen in denselben Spalten.
              Die Formulare sind „contents“, damit ihre Felder direkt im Raster liegen. */}
          <div className={KAT}>
            <span className="label mb-0">Name</span>
            <span className="label mb-0">Jahre</span>
            <span className="label mb-0">Konto</span>
            <span className="hidden sm:block" />
            <span className="hidden sm:block" />
            {kategorien.map((k) => (
              <div key={k.id} className="contents">
                <Formular aktion={kategorieSpeichern.bind(null, k.id)} className="contents">
                  <input name="name" defaultValue={k.name} aria-label="Name" className="feld" />
                  <input name="nutzungsdauer_jahre" defaultValue={k.nutzungsdauer_jahre} aria-label="Nutzungsdauer in Jahren" inputMode="numeric" className="feld zahlen" />
                  <input name="anlagenkonto" defaultValue={k.anlagenkonto} aria-label="Anlagenkonto" inputMode="numeric" className="feld zahlen" />
                  <Senden art="rahmen" className="col-span-2 w-full sm:col-span-1" vorab="Gespeichert">
                    Speichern
                  </Senden>
                </Formular>
                <Formular aktion={kategorieLoeschen.bind(null, k.id)} bestaetigen={`Kategorie „${k.name}“ löschen?`} className="contents">
                  <Absenden className="min-h-12 text-sm text-grau underline">löschen</Absenden>
                </Formular>
              </div>
            ))}
          </div>
          <div className={`mt-5 border-t border-linie pt-4 ${KAT}`}>
            <Formular aktion={kategorieSpeichern.bind(null, null)} zuruecksetzen className="contents">
              <input name="name" placeholder="Neue Kategorie" aria-label="Neue Kategorie" className="feld" />
              <input name="nutzungsdauer_jahre" defaultValue={10} aria-label="Nutzungsdauer in Jahren" inputMode="numeric" className="feld zahlen" />
              <input name="anlagenkonto" placeholder="Konto" aria-label="Anlagenkonto" inputMode="numeric" className="feld zahlen" />
              <Senden art="rahmen" className="col-span-2 w-full sm:col-span-1" vorab="Angelegt">
                Anlegen
              </Senden>
            </Formular>
          </div>
        </Abschnitt>
      <div className="grid gap-x-8 xl:grid-cols-2">
        <Abschnitt titel="Vorlagen für Prüfung, Wartung und Pflege">
          <p className="mb-4 text-sm text-grau">Neue Geräte einer Kategorie bekommen diese Aufgaben von selbst. Übliche Intervalle; die Gefährdungsbeurteilung kann kürzere verlangen.</p>
          <ul className="grid gap-2">
            {vorlagen.map((v) => (
              <li key={v.id} className="rounded-lg border border-linie">
                <details>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{v.name}</span>
                      <span className="block truncate text-sm text-grau">
                        {AUFGABEN_ARTEN[v.art]} · {intervallText(v.intervall_wert, v.intervall_einheit)} · {v.kategorie_ids.map((id) => kategorien.find((k) => k.id === id)?.name).filter(Boolean).join(", ") || "keine Kategorie"}
                      </span>
                    </span>
                    <span className="text-sm text-grau">ändern</span>
                  </summary>
                  <div className="border-t border-linie p-3">
                    <VorlageFormular v={v} kategorien={kategorien} />
                    <Formular aktion={vorlageLoeschen.bind(null, v.id)} bestaetigen={`Vorlage „${v.name}“ löschen?`}>
                      <Absenden className="mt-2 text-sm text-grau underline">Vorlage löschen</Absenden>
                    </Formular>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <details className="mt-4 border-t border-linie pt-4">
            <summary className="knopf knopf-rahmen knopf-klein w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">Neue Vorlage</summary>
            <div className="mt-3">
              <VorlageFormular kategorien={kategorien} />
            </div>
          </details>
        </Abschnitt>
        <Abschnitt titel="Konten für DATEV" aktion={<span className="text-sm text-grau">SKR03-Vorschlag</span>}>
          <Formular aktion={geraeteEinstellungenSpeichern} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            {KONTEN.map(([k, t]) => (
              <Feld key={k} label={t} name={k} wert={e.geraete.konten[k as keyof typeof e.geraete.konten]} inputMode="numeric" />
            ))}
            <p className="col-span-2 text-sm text-grau sm:col-span-3">Kreditorennummern einzelner Partner stehen beim Partner. Kasse und Bank kommen aus Einstellungen → Buchhaltung.</p>
            <div className="col-span-2 sm:col-span-3">
              <Senden vorab="Gespeichert">Speichern</Senden>
            </div>
          </Formular>
        </Abschnitt>
      </div>
    </>
  );
}

function VorlageFormular({ v, kategorien }: { v?: { id: string; art: string; name: string; beschreibung: string; intervall_wert: number; intervall_einheit: string; kategorie_ids: string[] }; kategorien: { id: string; name: string }[] }) {
  return (
    <Formular aktion={vorlageSpeichern.bind(null, v?.id ?? null)} zuruecksetzen={!v} className="grid gap-3 sm:grid-cols-2">
      <Feld label="Bezeichnung" name="name" wert={v?.name} className="sm:col-span-2" />
      <Auswahl label="Art" name="art" wert={v?.art ?? "pruefung"} optionen={Object.entries(AUFGABEN_ARTEN)} />
      <div className="grid grid-cols-2 gap-2">
        <Feld label="Alle" name="intervall_wert" wert={v?.intervall_wert ?? 12} inputMode="numeric" />
        <Auswahl label="Einheit" name="intervall_einheit" wert={v?.intervall_einheit ?? "monat"} optionen={Object.entries(EINHEITEN).map(([k, [, mehr]]) => [k, mehr])} />
      </div>
      <Feld label="Beschreibung" name="beschreibung" wert={v?.beschreibung} className="sm:col-span-2" />
      <fieldset className="sm:col-span-2">
        <legend className="label">Für Kategorien</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {kategorien.map((k) => (
            <label key={k.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="kategorie_ids" value={k.id} defaultChecked={v?.kategorie_ids.includes(k.id)} className="size-4 accent-tinte" />
              {k.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <Senden art="rahmen" klein vorab="Gespeichert">
          {v ? "Speichern" : "Anlegen"}
        </Senden>
      </div>
    </Formular>
  );
}
