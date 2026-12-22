import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { FaehigkeitenMatrix } from "@/components/admin/faehigkeiten";
import { Abschnitt, Aufklappen, Auswahl, Feld, Kopf, Leer, Marke, Reiter, Schalter, Seitenleiste, Tabelle } from "@/components/admin/ui";
import { ZeitkontoKacheln } from "@/components/zeitkonto";
import {
  abwesenheitLoeschen,
  abwesenheitMelden,
  arbeitszeitenSpeichern,
  ausnahmeLoeschen,
  ausnahmeSpeichern,
  einplanenSpeichern,
  personAktivieren,
  personDeaktivieren,
  personLoeschen,
  profilSpeichern,
  telefonSpeichern,
  startpasswortVergeben,
  zeitLoeschen,
  zeitNachtragen,
} from "@/lib/aktionen/team";
import { LohnFelder } from "@/components/admin/lohn-felder";
import { personalkostenSpeichern } from "@/lib/aktionen/personalkosten";
import { benutzerMitRecht } from "@/lib/auth";
import { type Fenster, WOCHENTAGE } from "@/lib/einstellungen";
import { datum, datumKurzText, datumZeit, euro, zeit } from "@/lib/format";
import { KATEGORIEN } from "@/lib/inhalte";
import { istPlanbar, loeschHindernisse, planPersonen, urlaubKonten, zeitkonto, zugangVon } from "@/lib/mitarbeiter";
import { weich } from "@/lib/fehler";
import { ausgegebenAn } from "@/lib/geraete/daten";
import { startNachricht } from "@/lib/mitarbeiter-nachricht";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import { personalkostenVon } from "@/lib/personalkosten/daten";
import { KOSTEN_STANDARD, kostenRechnen } from "@/lib/personalkosten/regeln";
import { abwesenheitAm, abwesenheitText, arbeitsfenster, kalenderwoche } from "@/lib/planung";
import { darf, darfPersonalVon, ROLLEN, rollenName, type Rolle } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";
import { mailNameAus } from "@/lib/mail/adressen";
import { personenAdresse } from "@/lib/mail/postfach";
import { istTerminLeistung, type Leistung } from "@/lib/termine";
import { berlin, berlinDatum, istDatum, plusTage } from "@/lib/zeit";
import { monatszeiten, nettoMinuten, saldo, stunden } from "@/lib/zeiterfassung";

type Zeile = { wochentag: number; beginn: string; ende: string; woche: "jede" | "gerade" | "ungerade" };
type Profil = { id: string; name: string; email: string; telefon: string | null; mail_name: string | null; urlaubstage: number | null; zeiterfassung: boolean; aktiv: boolean };
type Abwesenheit = { id: string; art: "urlaub" | "krank" | "sonstiges"; von: string; bis: string; von_zeit: string | null; bis_zeit: string | null; status: string; notiz: string | null };

/** Bereiche der Seitenleiste; der gewählte steht in der Adresse (`?bereich=`). */
type Bereich = "uebersicht" | "arbeitszeit" | "abwesenheiten" | "faehigkeiten" | "zeiterfassung" | "kosten" | "konto";

export default async function Person({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bereich?: string; monat?: string; datum?: string }> }) {
  const b = await benutzerMitRecht("team");
  const { id } = await params;
  const sp = await searchParams;
  const vorgabeDatum = istDatum(sp.datum) ? sp.datum : "";
  const monat = sp.monat && /^\d{4}-\d{2}$/.test(sp.monat) ? sp.monat : berlinDatum().slice(0, 7);
  const heute = berlinDatum();
  const jahr = heute.slice(0, 4);
  // Keine ID (z. B. „/admin/mitarbeiter/antrag“ ohne Antrag): Seite fehlt, statt die Datenbank mit Unsinn zu fragen.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { data: p } = await db().from("profile").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const rolle = (p.rolle as Rolle | null) ?? null;
  // Personalsachen (Stammdaten, Zugang, Zeiterfassung): Inhaber bei allen, das Büro bei Mitarbeitern genauso
  const personal = darfPersonalVon(b.rolle, { rolle, eigen: id === b.id });
  const zeiterfassung = Boolean(p.zeiterfassung) && personal;
  const base = `/admin/mitarbeiter/${id}`;

  const [{ data: abwRoh }, konten, konto] = await Promise.all([
    db().from("abwesenheiten").select("*").eq("profil_id", id).order("von", { ascending: false }).limit(60),
    urlaubKonten(jahr, [id]),
    zeiterfassung ? zeitkonto(id, monat) : Promise.resolve(null),
  ]);
  const abw = (abwRoh ?? []) as Abwesenheit[];
  const offeneAntraege = abw.filter((a) => a.status === "beantragt");
  const urlaub = konten.get(id);
  const planbar = istPlanbar(rolle, p.nimmt_auftraege);

  const eintraege: { schluessel: Bereich; text: string; anzahl?: number }[] = [
    { schluessel: "uebersicht", text: "Übersicht" },
    { schluessel: "arbeitszeit", text: "Arbeitszeit" },
    { schluessel: "abwesenheiten", text: "Abwesenheiten", anzahl: offeneAntraege.length },
    { schluessel: "faehigkeiten", text: "Fähigkeiten" },
    ...(zeiterfassung ? [{ schluessel: "zeiterfassung" as const, text: "Zeiterfassung" }] : []),
    // Gehalt und Stundenkosten sieht nur der Inhaber, auch nicht das Büro bei Mitarbeitern
    ...(darf(b.rolle, "personal") ? [{ schluessel: "kosten" as const, text: "Personalkosten" }] : []),
    { schluessel: "konto", text: "Konto" },
  ];
  // Alte Links mit ?datum= (Kalender: „Arbeitszeit an diesem Tag ändern“) landen in der Arbeitszeit
  const gewuenscht = (sp.bereich ?? (vorgabeDatum ? "arbeitszeit" : "uebersicht")) as Bereich;
  const bereich: Bereich = eintraege.some((e) => e.schluessel === gewuenscht) ? gewuenscht : "uebersicht";
  const link = (x: Bereich, extra = "") => `${base}${x === "uebersicht" && !extra ? "" : `?bereich=${x}${extra}`}`;

  return (
    <>
      <Kopf
        titel={p.name || p.email}
        unter={
          <>
            <span className="flex flex-wrap items-center gap-2">
              <span>{p.email} · {rollenName(rolle)}{personenAdresse(p) ? ` · Postfach ${personenAdresse(p)}` : ""}</span>
              {planbar ? <Marke ton="ok">eingeplant</Marke> : <Marke ton="hell">nicht eingeplant</Marke>}
              {!p.aktiv ? <Marke ton="hell">deaktiviert</Marke> : null}
            </span>
            {urlaub?.anspruch || konto?.saldoGesamt != null ? (
              <span className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
                {urlaub?.anspruch ? (
                  <span>
                    <span className="zahlen block text-2xl leading-tight text-tinte">{String(urlaub.rest).replace(".", ",")}</span>
                    <span className="text-xs">Tage Resturlaub {jahr}</span>
                  </span>
                ) : null}
                {konto?.saldoGesamt != null ? (
                  <span>
                    <span className={`zahlen block text-2xl leading-tight ${konto.saldoGesamt < 0 ? "text-rot" : "text-tinte"}`}>{saldo(konto.saldoGesamt)}</span>
                    <span className="text-xs">Zeitkonto</span>
                  </span>
                ) : null}
              </span>
            ) : null}
          </>
        }
        zurueck={p.aktiv ? { href: "/admin/mitarbeiter", text: "Mitarbeiter" } : { href: "/admin/einstellungen?bereich=konten", text: "Deaktivierte Konten" }}
      />

      <div className="xl:grid xl:grid-cols-[11rem_minmax(0,1fr)] xl:gap-8">
        <Seitenleiste label="Bereiche" aktiv={bereich} eintraege={eintraege.map((e) => ({ ...e, href: link(e.schluessel) }))} />
        <div className="min-w-0">
          {bereich === "uebersicht" ? <Uebersicht id={id} aktiv={p.aktiv} planbar={planbar} abw={abw} heute={heute} link={link} /> : null}
          {bereich === "arbeitszeit" ? <Arbeitszeit id={id} heute={heute} vorgabeDatum={vorgabeDatum} /> : null}
          {bereich === "abwesenheiten" ? <Abwesenheiten id={id} abw={abw} heute={heute} jahr={jahr} urlaub={urlaub} base={base} /> : null}
          {bereich === "faehigkeiten" ? <Faehigkeiten id={id} name={p.name || p.email} planbar={planbar} mitarbeiter={rolle === "mitarbeiter"} link={link} /> : null}
          {bereich === "zeiterfassung" && konto ? <Zeiterfassung id={id} monat={monat} konto={konto} link={link} /> : null}
          {bereich === "kosten" ? <Kosten id={id} urlaubstage={Number(p.urlaubstage ?? 0)} link={link} /> : null}
          {bereich === "konto" ? <Konto b={b} p={p} rolle={rolle} personal={personal} planbar={planbar} urlaub={urlaub} jahr={jahr} /> : null}
        </div>
      </div>
    </>
  );
}

/** Lage auf einen Blick: Wann arbeitet die Person die nächsten Tage, was ist beantragt, welche Termine hat sie. */
async function Uebersicht({ id, aktiv, planbar, abw, heute, link }: { id: string; aktiv: boolean; planbar: boolean; abw: Abwesenheit[]; heute: string; link: (x: Bereich, extra?: string) => string }) {
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(heute, i));
  const [personen, { data: termine }] = await Promise.all([
    aktiv ? planPersonen(heute, tage[6], false, [id]) : Promise.resolve([]),
    planbar
      ? db()
          .from("termine")
          .select("id, beginn, leistung_name, status, fahrzeug:fahrzeuge(kennzeichen)")
          .eq("zugewiesen_an", id)
          .in("status", ["angefragt", "bestaetigt"])
          .gte("beginn", berlin(heute).toISOString())
          .order("beginn")
          .limit(6)
      : Promise.resolve({ data: [] }),
  ]);
  const person = personen[0];
  const geraete = await weich(ausgegebenAn(id), [], "Personenseite: ausgegebene Geräte");
  const antraege = abw.filter((a) => a.status === "beantragt").sort((x, y) => x.von.localeCompare(y.von));
  const kommend = abw.filter((a) => a.status === "genehmigt" && a.bis >= heute).sort((x, y) => x.von.localeCompare(y.von)).slice(0, 3);
  type T = { id: string; beginn: string; leistung_name: string; status: string; fahrzeug: { kennzeichen: string } | null };

  return (
    <>
      <Abschnitt titel="Die nächsten 7 Tage" aktion={<Link href={link("arbeitszeit")} className="text-sm text-grau underline hover:text-tinte">Arbeitszeit ändern</Link>}>
        {person ? (
          <ul className="divide-y divide-linie text-sm">
            {tage.map((d) => {
              const f = arbeitsfenster(person, d);
              const a = abwesenheitAm(person, d);
              return (
                <li key={d} className={`flex items-baseline gap-4 py-2 ${d === heute ? "font-semibold" : ""}`}>
                  <span className="zahlen w-24 shrink-0">{d === heute ? "Heute" : datumKurzText(d)}</span>
                  <span className="zahlen min-w-0 flex-1">{f.length ? f.map(([x, y]) => `${x}–${y}`).join(", ") : <span className="text-grau">frei</span>}</span>
                  {a ? <span className="text-grau">{abwesenheitText(a)}</span> : d in person.ausnahmen ? <span className="text-grau">abweichend</span> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-grau">{aktiv ? "Noch nicht freigeschaltet, deshalb ohne Planung." : "Deaktiviert: wird nicht eingeplant."}</p>
        )}
      </Abschnitt>

      {geraete.length ? (
        <Abschnitt titel="Geräte bei dieser Person">
          <ul className="divide-y divide-linie text-sm">
            {geraete.map((g) => (
              <li key={g.id}>
                <Link href={`/admin/geraete/${g.id}`} className="flex items-baseline justify-between gap-3 py-2 hover:bg-papier">
                  <span className="font-semibold">{g.name}</span>
                  <span className="zahlen text-grau">{g.inventarnummer}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Abschnitt>
      ) : null}

      <div className="grid gap-x-8 2xl:grid-cols-2">
        <Abschnitt titel="Anträge und Abwesenheiten" aktion={<Link href={link("abwesenheiten")} className="text-sm text-grau underline hover:text-tinte">Alle</Link>}>
          {antraege.length || kommend.length ? (
            <ul className="divide-y divide-linie text-sm">
              {antraege.map((a) => (
                <li key={a.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">{abwesenheitText(a)} <AbwZeitraum a={a} /></span>
                  <Link href={`/admin/mitarbeiter/antrag/${a.id}?zurueck=${encodeURIComponent(link("uebersicht"))}`} className="shrink-0 font-semibold underline">
                    Antrag entscheiden
                  </Link>
                </li>
              ))}
              {kommend.map((a) => (
                <li key={a.id} className="py-2">
                  {abwesenheitText(a)} <AbwZeitraum a={a} />
                  {a.von <= heute ? <span className="text-grau"> · läuft</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-grau">Keine offenen Anträge, keine geplante Abwesenheit.</p>
          )}
        </Abschnitt>

        {planbar ? (
          <Abschnitt titel="Nächste Termine">
            {termine?.length ? (
              <ul className="divide-y divide-linie text-sm">
                {(termine as unknown as T[]).map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/termine/${t.id}`} className="flex items-baseline gap-4 py-2 hover:underline">
                      <span className="zahlen w-32 shrink-0">{datumKurzText(t.beginn)}, {zeit(t.beginn)}</span>
                      <span className="min-w-0 flex-1 truncate">{t.leistung_name}</span>
                      {t.fahrzeug?.kennzeichen ? <span className="zahlen shrink-0 text-grau">{t.fahrzeug.kennzeichen}</span> : null}
                      {t.status === "angefragt" ? <Marke ton="warnung">Anfrage</Marke> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Keine Termine eingeplant.</p>
            )}
          </Abschnitt>
        ) : null}
      </div>
    </>
  );
}

/** Was die Person den Betrieb kostet (nur Inhaber): Gehalt samt Nebenkosten und daraus die Kosten je Stunde. */
async function Kosten({ id, urlaubstage, link }: { id: string; urlaubstage: number; link: (x: Bereich, extra?: string) => string }) {
  const [{ kosten: k, unmigriert }, { data: zeiten }] = await Promise.all([personalkostenVon(id), db().from("arbeitszeiten").select("*").eq("profil_id", id)]);
  if (unmigriert) return <Leer>Dafür fehlt in der Datenbank noch die Migration 20261223100000_zusatzarbeiten_akte_suche.sql.</Leer>;
  const plan = (zeiten ?? []) as Zeile[];
  const r = k ? kostenRechnen(k, plan, urlaubstage) : null;
  const eingabe = (cent: number) => (cent / 100).toLocaleString("de-DE", { minimumFractionDigits: cent % 100 ? 2 : 0 });
  return (
    <>
      <Abschnitt titel="Personalkosten">
        <Formular aktion={personalkostenSpeichern.bind(null, id)} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <LohnFelder lohnart={k?.lohnart ?? "monat"} gehalt={k?.lohnart === "monat" ? eingabe(k.gehalt_monat_cent) : ""} stundenlohn={k?.stundenlohn_cent ? eingabe(k.stundenlohn_cent) : ""} />
            <Feld label="Arbeitgeberanteil (%)" name="nebenkosten" wert={String(k?.nebenkosten_prozent ?? KOSTEN_STANDARD.nebenkosten_prozent).replace(".", ",")} inputMode="decimal" hilfe="Sozialversicherung und Umlagen, meist 20 bis 23 %. Minijob rund 30 %." />
            <Feld label="Sonderzahlungen im Jahr (€)" name="sonderzahlung" wert={k?.sonderzahlung_jahr_cent ? eingabe(k.sonderzahlung_jahr_cent) : ""} inputMode="decimal" hilfe="Urlaubs- und Weihnachtsgeld, Prämien, brutto" />
            <Feld label="Feiertage und Krankheit (Tage im Jahr)" name="fehltage" wert={String(k?.fehltage ?? KOSTEN_STANDARD.fehltage)} inputMode="numeric" hilfe={`Bezahlt, aber nicht gearbeitet. Der Urlaub (${urlaubstage} Tage) zählt schon mit.`} />
          </div>
          <div className="knopfreihe"><Senden>Speichern</Senden></div>
        </Formular>
        <p className="mt-4 text-sm text-grau">Sichtbar nur für Inhaber.</p>
      </Abschnitt>
      {r ? (
        <Abschnitt titel="Kosten für den Betrieb">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
            {[
              ["Im Monat", r.monat_cent === null ? "–" : euro(r.monat_cent), "im Durchschnitt, mit Sonderzahlungen"],
              ["Im Jahr", r.jahr_cent === null ? "–" : euro(r.jahr_cent), ""],
              ["Je bezahlte Stunde", r.je_bezahlte_stunde_cent === null ? "–" : euro(r.je_bezahlte_stunde_cent), k!.sonderzahlung_jahr_cent && r.jahr_cent === null ? "ohne Sonderzahlungen" : ""],
              ["Je Arbeitsstunde", r.je_arbeitsstunde_cent === null ? "–" : euro(r.je_arbeitsstunde_cent), r.arbeitsstunden_jahr ? `bei ${r.arbeitsstunden_jahr.toLocaleString("de-DE")} Stunden Anwesenheit im Jahr` : ""],
            ].map(([t, w, h]) => (
              <div key={t}>
                <dt className="text-sm text-grau">{t}</dt>
                <dd className="zahlen text-2xl">{w}</dd>
                {h ? <dd className="text-xs text-grau">{h}</dd> : null}
              </div>
            ))}
          </dl>
          {plan.length ? null : (
            <p className="mt-4 text-sm">
              Für die Kosten {k!.lohnart === "stunde" ? "im Monat, im Jahr und je Arbeitsstunde" : "je Stunde"} fehlt der <Link href={link("arbeitszeit")} className="underline">Wochenplan</Link> dieser Person.
            </p>
          )}
        </Abschnitt>
      ) : null}
    </>
  );
}

function AbwZeitraum({ a }: { a: Abwesenheit }) {
  return (
    <span className="zahlen">
      {datum(a.von)}
      {a.bis !== a.von ? ` bis ${datum(a.bis)}` : ""}
      {a.von_zeit ? `, ${a.von_zeit.slice(0, 5)}–${a.bis_zeit?.slice(0, 5)} Uhr` : ""}
    </span>
  );
}

/** Wochenplan und abweichende Tage: wann die Person regulär arbeitet und wo ein Tag davon abweicht. */
async function Arbeitszeit({ id, heute, vorgabeDatum }: { id: string; heute: string; vorgabeDatum: string }) {
  const [{ data: zeiten }, { data: ausnahmen }] = await Promise.all([
    db().from("arbeitszeiten").select("*").eq("profil_id", id).order("wochentag").order("beginn"),
    db().from("arbeitszeit_ausnahmen").select("*").eq("profil_id", id).gte("datum", plusTage(heute, -90)).order("datum").limit(120),
  ]);
  const plan = (zeiten ?? []) as Zeile[];
  const wechsel = plan.some((z) => z.woche !== "jede");
  // Plan A: jede Woche bzw. gerade Kalenderwochen; Plan B: ungerade Kalenderwochen
  const fenster = (planB: boolean, t: number, n: number) =>
    plan.filter((z) => z.wochentag === t && (planB ? z.woche === "ungerade" : z.woche !== "ungerade"))[n - 1];
  const kw = kalenderwoche(heute);
  type Ausnahme = { id: string; datum: string; fenster: Fenster[]; notiz: string | null };
  const alle = (ausnahmen ?? []) as Ausnahme[];
  const kommend = alle.filter((a) => a.datum >= heute);
  const frueher = alle.filter((a) => a.datum < heute).reverse();
  const zeile = (a: Ausnahme) => (
    <li key={a.id} className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="zahlen font-semibold">{datumKurzText(a.datum)}</span>{" "}
        {a.fenster.length ? <span className="zahlen">{a.fenster.map(([x, y]) => `${x}–${y}`).join(", ")}</span> : "frei"}
        {a.notiz ? <span className="text-grau"> · {a.notiz}</span> : null}
      </span>
      <Formular aktion={ausnahmeLoeschen.bind(null, a.id)}>
        <button className="text-grau underline">löschen</button>
      </Formular>
    </li>
  );

  return (
    <>
      <Abschnitt titel="Wochenplan" aktion={<span className="text-sm text-grau">Diese Woche: KW {kw} ({kw % 2 === 0 ? "gerade" : "ungerade"})</span>}>
        <Formular aktion={arbeitszeitenSpeichern.bind(null, id)}>
          <Schalter label="Wechselnde Wochen" name="wechsel" an={wechsel} hilfe="Der obere Plan gilt dann in geraden, der untere in ungeraden Kalenderwochen (z. B. jeder zweite Samstag)" />
          <div className="mt-4 grid gap-6">
            {[false, true].map((planB) => (
              <div key={String(planB)}>
                <p className="mb-2 text-sm font-semibold">{planB ? "Ungerade Kalenderwochen" : "Jede Woche / gerade Kalenderwochen"}</p>
                <div className="grid grid-cols-[5.5rem_repeat(4,minmax(0,1fr))] items-center gap-x-2 gap-y-2 quer-scrollen">
                  <span />
                  {["Beginn", "Ende", "Beginn 2", "Ende 2"].map((k) => (
                    <span key={k} className="label mb-0 text-grau">{k}</span>
                  ))}
                  {WOCHENTAGE.map((tag, i) => (
                    <div key={tag} className="contents">
                      <span className="text-sm font-semibold">{tag}</span>
                      {[1, 2].flatMap((n) => [
                        <input key={`${n}v`} type="time" name={`${planB ? "b" : "a"}_t${i + 1}_${n}_von`} defaultValue={fenster(planB, i + 1, n)?.beginn?.slice(0, 5)} className="feld min-w-[5.5rem] tabular-nums" aria-label={`${tag} ${n === 1 ? "Beginn" : "Beginn 2"}`} />,
                        <input key={`${n}b`} type="time" name={`${planB ? "b" : "a"}_t${i + 1}_${n}_bis`} defaultValue={fenster(planB, i + 1, n)?.ende?.slice(0, 5)} className="feld min-w-[5.5rem] tabular-nums" aria-label={`${tag} ${n === 1 ? "Ende" : "Ende 2"}`} />,
                      ])}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-grau">Zweites Zeitfenster für geteilte Schichten (z. B. mit Mittagspause). Leer lassen = frei. Ohne „wechselnde Wochen“ zählt nur der obere Plan.</p>
          <div className="mt-4"><Senden vorab="Gespeichert">Wochenplan speichern</Senden></div>
        </Formular>
      </Abschnitt>

      <Abschnitt titel="Abweichende Tage">
        <span id="ausnahmen" className="block -translate-y-24" aria-hidden />
        <Aufklappen text="Abweichenden Tag eintragen" offen={Boolean(vorgabeDatum) || !kommend.length}>
          <Formular aktion={ausnahmeSpeichern.bind(null, id)} zuruecksetzen className="grid gap-3 sm:grid-cols-2">
            <Feld label="Datum" name="datum" typ="date" wert={vorgabeDatum} required />
            <Feld label="Bis (optional)" name="datum_bis" typ="date" hilfe="Für mehrere Tage am Stück" />
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-4">
              <Feld label="Beginn" name="von_1" typ="time" />
              <Feld label="Ende" name="bis_1" typ="time" />
              <Feld label="Beginn 2" name="von_2" typ="time" />
              <Feld label="Ende 2" name="bis_2" typ="time" />
            </div>
            <Feld label="Notiz" name="notiz" className="sm:col-span-2" placeholder="z. B. Berufsschule, Messe" />
            <p className="text-sm text-grau sm:col-span-2">Ohne Uhrzeit = an dem Tag frei. Gilt statt des Wochenplans.</p>
            <div className="sm:col-span-2"><Senden vorab="Gespeichert">Speichern</Senden></div>
          </Formular>
        </Aufklappen>
        {kommend.length ? <ul className="divide-y divide-linie text-sm">{kommend.map(zeile)}</ul> : <p className="text-sm text-grau">Keine abweichenden Tage geplant.</p>}
        {frueher.length ? (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold">Frühere anzeigen ({frueher.length})</summary>
            <ul className="mt-2 divide-y divide-linie text-sm text-grau">{frueher.map(zeile)}</ul>
          </details>
        ) : null}
      </Abschnitt>
    </>
  );
}

/** Urlaub, krank, sonstiges: offene Anträge zuerst, dann was läuft und kommt, Vergangenes aufklappbar. */
function Abwesenheiten({ id, abw, heute, jahr, urlaub, base }: { id: string; abw: Abwesenheit[]; heute: string; jahr: string; urlaub?: { anspruch: number; genehmigt: number; beantragt: number; rest: number; krank: number }; base: string }) {
  const offen = abw.filter((a) => a.status === "beantragt").sort((x, y) => x.von.localeCompare(y.von));
  const kommend = abw.filter((a) => a.status !== "beantragt" && a.bis >= heute).sort((x, y) => x.von.localeCompare(y.von));
  const frueher = abw.filter((a) => a.status !== "beantragt" && a.bis < heute);
  const zurueck = encodeURIComponent(`${base}?bereich=abwesenheiten`);
  const zeile = (a: Abwesenheit) => (
    <li key={a.id} className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        {abwesenheitText(a)} <AbwZeitraum a={a} />
        {a.notiz ? <span className="text-grau"> · {a.notiz}</span> : null}{" "}
        {a.status === "beantragt" ? (
          <Link href={`/admin/mitarbeiter/antrag/${a.id}?zurueck=${zurueck}`} className="font-semibold underline">
            beantragt, entscheiden
          </Link>
        ) : a.status !== "genehmigt" ? (
          <span className="text-grau">· {a.status}</span>
        ) : null}
      </span>
      <Formular aktion={abwesenheitLoeschen.bind(null, a.id)} bestaetigen="Abwesenheit löschen?">
        <button className="text-grau underline">löschen</button>
      </Formular>
    </li>
  );

  return (
    <Abschnitt
      titel="Abwesenheiten"
      aktion={
        urlaub?.anspruch ? (
          <span className="zahlen text-sm text-grau">
            {jahr}: {String(urlaub.genehmigt).replace(".", ",")} von {urlaub.anspruch} Urlaubstagen genehmigt
            {urlaub.beantragt ? `, ${String(urlaub.beantragt).replace(".", ",")} beantragt` : ""}
            {urlaub.krank ? `, ${String(urlaub.krank).replace(".", ",")} krank` : ""}
          </span>
        ) : null
      }
    >
      <span id="abwesenheiten" className="block -translate-y-24" aria-hidden />
      <Aufklappen text="Abwesenheit eintragen" offen={!abw.length}>
        <Formular aktion={abwesenheitMelden.bind(null, id)} zuruecksetzen className="grid items-end gap-3 sm:grid-cols-2">
          <Auswahl label="Art" name="art" optionen={[["urlaub", "Urlaub"], ["krank", "Krank"], ["sonstiges", "Sonstiges"]]} />
          <Feld label="Notiz" name="notiz" />
          <Feld label="Von" name="von" typ="date" required />
          <Feld label="Bis" name="bis" typ="date" />
          <Feld label="Ab Uhrzeit (halber Tag)" name="von_zeit" typ="time" />
          <Feld label="Bis Uhrzeit" name="bis_zeit" typ="time" />
          <p className="text-sm text-grau sm:col-span-2">Mit Uhrzeit nur für einen Tag. Termine der Person in der Zeit gehen automatisch an Kollegen, die frei sind.</p>
          <div className="sm:col-span-2"><Senden vorab="Eingetragen">Eintragen</Senden></div>
        </Formular>
      </Aufklappen>
      {offen.length ? (
        <>
          <h3 className="mb-1 text-sm font-semibold">Offene Anträge</h3>
          <ul className="mb-6 divide-y divide-linie text-sm">{offen.map(zeile)}</ul>
        </>
      ) : null}
      <h3 className="mb-1 text-sm font-semibold">Aktuell und geplant</h3>
      {kommend.length ? <ul className="divide-y divide-linie text-sm">{kommend.map(zeile)}</ul> : <p className="text-sm text-grau">Nichts geplant.</p>}
      {frueher.length ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold">Frühere anzeigen ({frueher.length})</summary>
          <ul className="mt-2 divide-y divide-linie text-sm text-grau">{frueher.map(zeile)}</ul>
        </details>
      ) : null}
    </Abschnitt>
  );
}

async function Faehigkeiten({ id, name, planbar, mitarbeiter, link }: { id: string; name: string; planbar: boolean; mitarbeiter: boolean; link: (x: Bereich) => string }) {
  if (!planbar) {
    return (
      <Abschnitt titel="Darf diese Leistungen">
        <p className="text-grau">
          Wird nicht in der Werkstatt eingeplant.{" "}
          {mitarbeiter ? null : (
            <>
              Unter <Link href={link("konto")} className="underline">Konto</Link> zuschalten, dann lässt sich hier eintragen, was die Person machen darf.
            </>
          )}
        </p>
      </Abschnitt>
    );
  }
  const [{ data: l }, { data: sperren }] = await Promise.all([
    db().from("leistungen").select("id, name, kategorie, art, aktiv, sortierung").order("sortierung"),
    db().from("leistung_sperren").select("leistung_id").eq("profil_id", id),
  ]);
  const leistungen = ((l ?? []) as Leistung[]).filter(istTerminLeistung);
  return (
    <Abschnitt titel="Darf diese Leistungen" aktion={<span className="text-sm text-grau">Neue Leistungen gelten wie ihre Kategorie.</span>}>
      <FaehigkeitenMatrix
        profil={id}
        leistungen={leistungen.map((x) => ({ id: x.id, name: x.name, kategorie: x.kategorie }))}
        personen={[{ id, name }]}
        gesperrt={(sperren ?? []).map((x) => `${id}_${x.leistung_id}`)}
        kategorien={KATEGORIEN}
      />
    </Abschnitt>
  );
}

async function Zeiterfassung({ id, monat, konto, link }: { id: string; monat: string; konto: Awaited<ReturnType<typeof zeitkonto>>; link: (x: Bereich, extra?: string) => string }) {
  const mz = await monatszeiten(id, monat);
  const vor = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)) - 2, 1)).toISOString().slice(0, 7);
  const nach = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)), 1)).toISOString().slice(0, 7);
  return (
    <Abschnitt titel={`Zeiterfassung ${monat.slice(5)}/${monat.slice(0, 4)}: ${stunden(mz.minuten)}`}>
      <div className="mb-6">
        <ZeitkontoKacheln k={konto} />
      </div>
      <Reiter aktiv="" eintraege={[{ href: link("zeiterfassung", `&monat=${vor}`), text: "← Vormonat" }, { href: link("zeiterfassung", `&monat=${nach}`), text: "Nächster →" }]} />
      <Aufklappen text="Zeit nachtragen">
        <Formular aktion={zeitNachtragen.bind(null, id)} zuruecksetzen className="grid items-end gap-3 sm:grid-cols-2 2xl:grid-cols-[11rem_8rem_8rem_7rem_minmax(0,1fr)_auto]">
          <Feld label="Datum" name="datum" typ="date" required />
          <Feld label="Kommt" name="von" typ="time" required />
          <Feld label="Geht" name="bis" typ="time" required />
          <Feld label="Pause (min)" name="pause" inputMode="numeric" />
          <Feld label="Notiz" name="notiz" placeholder="nachgetragen" />
          <Senden vorab="Nachgetragen">Nachtragen</Senden>
        </Formular>
      </Aufklappen>
      {mz.eintraege.length ? (
        <Tabelle kopf={["Tag", "Kommt", "Geht", { text: "Pause", zahl: true }, { text: "Dauer", zahl: true }, "Notiz", ""]}>
          {mz.eintraege.map((z) => {
            const min = nettoMinuten(z);
            return (
              <tr key={z.id}>
                <td className="zahlen">{datumKurzText(z.beginn)}</td>
                <td className="zahlen">{zeit(z.beginn)}</td>
                <td className="zahlen">{z.ende ? zeit(z.ende) : "läuft"}</td>
                <td className="zahl">{z.pause_seit ? "läuft" : z.pause_minuten ? `${z.pause_minuten} min` : "–"}</td>
                <td className="zahl">{stunden(min)}</td>
                <td className="text-grau">{z.notiz}</td>
                <td className="text-right">
                  <Formular aktion={zeitLoeschen.bind(null, z.id)} bestaetigen="Eintrag löschen?">
                    <button className="text-sm text-grau underline">löschen</button>
                  </Formular>
                </td>
              </tr>
            );
          })}
        </Tabelle>
      ) : (
        <Leer>In diesem Monat nichts erfasst.</Leer>
      )}
    </Abschnitt>
  );
}

/** Stammdaten, Anmeldung und „Start im Team“, ganz unten getrennt Deaktivieren und Löschen. */
async function Konto({
  b,
  p,
  rolle,
  personal,
  planbar,
  urlaub,
  jahr,
}: {
  b: { id: string; rolle: Rolle | null };
  p: Profil;
  rolle: Rolle | null;
  personal: boolean;
  planbar: boolean;
  urlaub?: { genehmigt: number; beantragt: number };
  jahr: string;
}) {
  const id = p.id;
  const inhaber = darf(b.rolle, "personal");
  // Zugang (Startpasswort, Einladung) wer Personalsachen darf, nicht für sich selbst; fällt der Auth-Server aus, fehlt nur dieser Teil
  const zugang = personal && id !== b.id ? await weich(zugangVon(id), null, "Mitarbeiter: Zugang laden") : null;
  // Deaktivieren und Löschen: Inhaber bei allen außer sich selbst, das Büro nur bei Mitarbeitern (wie in verwaltbarePerson)
  const verwaltbar = id !== b.id && (b.rolle === "inhaber" || !rolle || rolle === "mitarbeiter");
  const hindernisse = verwaltbar ? await loeschHindernisse(id) : [];
  // „Start im Team“: mit dem noch gültigen Startpasswort, das nur der Auth-Server kennt
  const zugangFuerNachricht = verwaltbar && p.aktiv ? (zugang ?? (await weich(zugangVon(id), null, "Mitarbeiter: Startpasswort laden"))) : null;
  const nachricht = verwaltbar && p.aktiv ? await startNachricht(p, zugangFuerNachricht?.startpasswort ?? null) : null;

  return (
    <>
      {personal ? (
        <Abschnitt titel="Stammdaten">
          <Formular aktion={profilSpeichern.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
            <Feld label="Name" name="name" wert={p.name} />
            <Feld
              label="Mailadresse (vor dem @)"
              name="mail_name"
              wert={p.mail_name}
              placeholder={mailNameAus(p.name) || "vorname.nachname"}
              autoCapitalize="none"
              hilfe="Leer lassen für vorname.nachname aus dem Namen"
            />
            {inhaber ? (
              <Auswahl label="Rolle" name="rolle" wert={rolle} optionen={ROLLEN.map((r) => [r.wert, r.name])} />
            ) : (
              <div>
                <span className="label">Rolle</span>
                <p className="flex min-h-12 items-center">{rollenName(rolle)}</p>
                <p className="text-sm text-grau">Die Rolle ändert nur der Inhaber.</p>
              </div>
            )}
            <Feld
              label="Urlaubstage pro Jahr"
              name="urlaubstage"
              wert={p.urlaubstage}
              inputMode="numeric"
              hilfe={urlaub ? `${String(urlaub.genehmigt).replace(".", ",")} Arbeitstage in ${jahr} genehmigt, ${String(urlaub.beantragt).replace(".", ",")} beantragt` : undefined}
            />
            <Schalter
              label="In der Werkstatt einplanen"
              name="nimmt_auftraege"
              an={planbar}
              hilfe={rolle === "mitarbeiter" ? "Mitarbeiter werden immer eingeplant" : "Für Inhaber und Büro: Zählt für freie Termine auf der Website und wird zugeteilt"}
            />
            <Schalter label="Zeiterfassung" name="zeiterfassung" an={p.zeiterfassung} hilfe="Ein- und Ausstempeln in der Team-App" />
            <div className="sm:col-span-2"><Senden vorab="Gespeichert">Speichern</Senden></div>
          </Formular>
        </Abschnitt>
      ) : rolle !== "mitarbeiter" ? (
        <Abschnitt titel="Einplanen">
          <Formular aktion={einplanenSpeichern.bind(null, id)} className="grid gap-4">
            <Schalter label="In der Werkstatt einplanen" name="nimmt_auftraege" an={planbar} hilfe="Zählt für freie Termine auf der Website und wird zugeteilt" />
            <div><Senden vorab="Gespeichert">Speichern</Senden></div>
          </Formular>
        </Abschnitt>
      ) : null}

      {zugang || verwaltbar ? (
        <Abschnitt titel="Anmeldung und Start im Team">
          {zugang ? (
            <p className="mb-4">
              {zugang.stand === "startpasswort"
                ? "Hat ein Startpasswort und muss beim nächsten Anmelden ein eigenes festlegen."
                : zugang.stand === "eingeladen"
                  ? "Einladung noch nicht angenommen. Ist sie abgelaufen oder nie angekommen, ein Startpasswort vergeben."
                  : "Hat ein eigenes Passwort."}
              {zugang.letzteAnmeldung ? ` Zuletzt angemeldet ${datumZeit(zugang.letzteAnmeldung)}.` : " Noch nie angemeldet."}
            </p>
          ) : null}
          {verwaltbar ? (
            <Formular aktion={telefonSpeichern.bind(null, id)} className="mb-6 flex flex-wrap items-end gap-4">
              <Feld label="Handynummer" name="telefon" id="telefon" wert={p.telefon} typ="tel" autoComplete="off" className="min-w-56" />
              <div><Senden art="rahmen" vorab="Gespeichert">Speichern</Senden></div>
            </Formular>
          ) : null}
          {nachricht ? (
            <>
              <p className="mb-2 text-sm text-grau">
                „Start im Team“ schickt Anmeldung (samt Startpasswort, solange es gilt), Einrichtung der Team-App und was erfasst wird. Den Text ändern Sie unter Einstellungen → WhatsApp-Texte.
              </p>
              <div className="knopfreihe knopfreihe-frei mb-6">
                {nachricht.whatsapp ? (
                  <WhatsappKnopf href={nachricht.whatsapp} className="knopf knopf-rahmen knopf-klein">WhatsApp: Start im Team</WhatsappKnopf>
                ) : (
                  <a href="#telefon" className="knopf knopf-rahmen knopf-klein">WhatsApp: erst Handynummer eintragen</a>
                )}
                {nachricht.mail ? <a href={nachricht.mail} className="knopf knopf-rahmen knopf-klein">Mail: Start im Team</a> : null}
              </div>
            </>
          ) : null}
          {zugang ? (
            <Aufklappen text="Neues Startpasswort vergeben" offen={zugang.stand === "eingeladen"}>
              <p className="mb-4 text-sm text-grau">Mindestens 8 Zeichen. Sie geben es selbst weiter (oder per „Start im Team“), es geht keine Mail raus.</p>
              <Formular aktion={startpasswortVergeben.bind(null, id)} zuruecksetzen className="flex flex-wrap items-end gap-4">
                <Feld label="Neues Startpasswort" name="startpasswort" autoComplete="off" autoCapitalize="none" minLength={8} required />
                <div><Senden vorab="Gesetzt">Startpasswort vergeben</Senden></div>
              </Formular>
            </Aufklappen>
          ) : null}
        </Abschnitt>
      ) : null}

      {verwaltbar ? (
        <Abschnitt titel="Deaktivieren und löschen">
          <p className="mb-4">
            {p.aktiv
              ? "Deaktivieren sperrt die Anmeldung. Künftige Termine gehen an passende Kollegen, eine laufende Stempeluhr endet. Zeiterfassung, Urlaub und Mails bleiben erhalten, die Person lässt sich jederzeit wieder aktivieren."
              : "Deaktiviert: kann sich nicht anmelden und wird nicht eingeplant."}{" "}
            {hindernisse.length
              ? `Löschen geht nicht, weil ${hindernisse.join(", ")} aufbewahrt werden ${hindernisse.length === 1 ? "muss" : "müssen"}.`
              : "Löschen entfernt das Konto ganz, mit Wochenplan und Fähigkeiten."}
          </p>
          <div className="knopfreihe knopfreihe-frei">
            {p.aktiv ? (
              <Formular aktion={personDeaktivieren.bind(null, id)} bestaetigen={`${p.name || p.email} deaktivieren? Anmelden geht dann nicht mehr, künftige Termine gehen an Kollegen.`}>
                <Senden art="rahmen" vorab="Deaktiviert">Deaktivieren</Senden>
              </Formular>
            ) : (
              <Formular aktion={personAktivieren.bind(null, id)}>
                <Senden art="rahmen" vorab="Aktiviert">Wieder aktivieren</Senden>
              </Formular>
            )}
            {hindernisse.length ? null : (
              <Formular aktion={personLoeschen.bind(null, id)} bestaetigen={`${p.name || p.email} endgültig löschen? Das lässt sich nicht rückgängig machen.`}>
                <Senden art="rot" vorab="Wird gelöscht">Löschen</Senden>
              </Formular>
            )}
          </div>
        </Abschnitt>
      ) : null}
    </>
  );
}
