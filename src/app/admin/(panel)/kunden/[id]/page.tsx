import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { FahrzeugFormular } from "@/components/admin/fahrzeug-formular";
import { OffenePraemie } from "@/components/admin/einloesung-knoepfe";
import { NotizenAbschnitt } from "@/components/admin/notizen";
import { Kurzliste } from "@/components/admin/kurzliste";
import { Abschnitt, Angaben, Feld, Kacheln, Kopf, Marke, Textfeld, type Kachel } from "@/components/admin/ui";
import { Klappe } from "@/components/mobil/klappe";
import { Betrag, Zeile } from "@/components/mobil/teile";
import { einwilligungAendern, kundeInKartei, kundeSpeichern } from "@/lib/aktionen/kunden";
import { belegAnlegen } from "@/lib/aktionen/belege";
import { FruehereRechnungen, fruehereSumme } from "@/components/admin/fruehere-rechnungen";
import { KundeLoeschen, type LoeschFolgen } from "@/components/admin/kunde-loeschen";
import { fruehereRechnungen } from "@/lib/altbestand/daten";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, datumZeit, euro, telHref, datumKurzText, zeit } from "@/lib/format";
import { offenerBetrag } from "@/lib/rechnung/korrektur";
import { jetztMs } from "@/lib/zeit";
import { kvStatusText, type Kostenvoranschlag, kvTon } from "@/lib/rechnung/kostenvoranschlaege";
import { RECHNUNG_STATUS } from "@/lib/rechnung/rechnungen";
import { darf } from "@/lib/rollen";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { STATUS_TEXT, type Termin } from "@/lib/termine";
import { fahrzeugTypen } from "@/lib/kunden";
import { fehlendeAngaben } from "@/lib/fahrzeug-daten";
import { mailsZuKunde } from "@/lib/mail/kunde";
import { zugang } from "@/lib/mail/postfach";
import { offeneEinloesungen, treueStand } from "@/lib/treue/daten";

export default async function KundeDetail({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("kunden");
  const { id } = await params;
  const { data: k } = await db().from("kunden").select("*").eq("id", id).maybeSingle();
  if (!k) notFound();
  // Mails mit diesem Kunden (nur aus Postfächern, die man sieht), über seine E-Mail-Adresse
  const mails = k.email ? await mailsZuKunde(await zugang(b), k.email as string) : [];
  const [fz, tm, re, ei, kv, typen, alt, laufend, wartend, notizen] = await Promise.all([
    db().from("fahrzeuge").select("*").eq("kunde_id", id).order("erstellt_am"),
    db().from("termine").select("id, beginn, leistung_name, status, km_stand, fahrzeug:fahrzeuge(kennzeichen)").eq("kunde_id", id).order("beginn", { ascending: false }).limit(50),
    // „*“: korrektur_zu und korrektur_grund gibt es erst nach der Migration „rechnung_korrigieren“.
    db().from("rechnungen").select("*").eq("kunde_id", id).order("erstellt_am", { ascending: false }),
    db().from("einlagerungen").select("id, lagerplatz, saison, reifengroesse, eingelagert_am, ausgelagert_am, fahrzeug:fahrzeuge(kennzeichen)").eq("kunde_id", id).order("eingelagert_am", { ascending: false }),
    db().from("kostenvoranschlaege").select("id, nummer, status, gueltig_bis, summe_brutto_cent, datum, archiviert_am").eq("kunde_id", id).order("erstellt_am", { ascending: false }),
    fahrzeugTypen(),
    fruehereRechnungen(id),
    // Was das Löschen verhindert, genau wie in kunde_loeschen geprüft
    db().from("termine").select("id, beginn, leistung_name").eq("kunde_id", id).in("status", ["angefragt", "bestaetigt"]).or(`belegt_bis.gte.${new Date().toISOString()},auftrag_status.eq.in_arbeit`),
    // Aufträge ohne Termin (nach der leeren Zeit gefragt, das geht auch vor der Migration „auftrag_ohne_termin“)
    db().from("termine").select("id, auftrag_nummer, leistung_name").eq("kunde_id", id).is("beginn", null).neq("status", "storniert"),
    db().from("notizen").select("id", { count: "exact", head: true }).eq("kunde_id", id),
  ]);
  const [treue, praemien] = k.konto_id ? await Promise.all([treueStand(id), offeneEinloesungen(id)]) : [null, []];
  const eingelagert = (ei.data ?? []).filter((e) => !e.ausgelagert_am);
  const loeschFolgen: LoeschFolgen = {
    fahrzeuge: fz.data?.length ?? 0,
    fruehere: alt.reduce((n, r) => n + 1 + r.aeltere.length, 0),
    rechnungen: (re.data?.length ?? 0) + (kv.data?.length ?? 0),
    termine: (tm.data?.length ?? 0) - (laufend.data?.length ?? 0) - (wartend.data?.length ?? 0),
    notizen: notizen.count ?? 0,
    hindernisse: [
      ...(laufend.data ?? []).map((t) => `Termin ${datumZeit(t.beginn)} (${t.leistung_name}) läuft noch: erst absagen oder abschließen.`),
      ...(wartend.data ?? []).map((t) => `${t.auftrag_nummer ? `Auftrag ${t.auftrag_nummer}` : "Auftrag"} (${t.leistung_name}) wartet noch auf seinen Termin: erst absagen oder abschließen.`),
      ...(eingelagert.length ? [`${eingelagert.length === 1 ? "Ein Satz Räder ist" : `${eingelagert.length} Sätze Räder sind`} noch eingelagert: erst auslagern.`] : []),
    ],
  };
  // Bei genau einem Fahrzeug kommt es gleich mit auf den neuen Beleg.
  const einziges = fz.data?.length === 1 ? (fz.data[0].id as string) : null;
  const termine = (tm.data ?? []) as unknown as (Pick<Termin, "id" | "beginn" | "leistung_name" | "status" | "km_stand"> & { fahrzeug: { kennzeichen: string } | null })[];

  // Kennzahlen oben: was beim Öffnen der Akte zuerst interessiert, ohne durch die Listen zu scrollen.
  const jetzt = jetztMs();
  const naechster = [...termine]
    .reverse()
    .find((t): t is typeof t & { beginn: string } => (t.status === "angefragt" || t.status === "bestaetigt") && t.beginn !== null && new Date(t.beginn).getTime() >= jetzt);
  // Offen nur aus gestellten Rechnungen und über offenerBetrag (Fehlerbuch: Zahlungsfrage positiv aus dem Status).
  const offen = (re.data ?? []).filter((r) => r.status === "gestellt").reduce((s, r) => s + offenerBetrag(r), 0);
  const anschrift = [k.strasse, [k.plz, k.ort].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const kontakt: [string, React.ReactNode][] = [
    ["Telefon", k.telefon ? <a href={telHref(k.telefon)} className="hover:underline">{k.telefon}</a> : null],
    ["E-Mail", k.email ? <a href={`mailto:${k.email}`} className="break-all hover:underline">{k.email}</a> : null],
    ["Anschrift", anschrift || null],
    ["Firma", k.firma || null],
    ["USt-IdNr.", k.ust_id || null],
    ["Leitweg-ID", k.leitweg_id || null],
  ];
  const sichtbar = kontakt.filter(([, v]) => v);
  const kacheln: Kachel[] = [
    { titel: "Nächster Termin", wert: naechster ? `${datumKurzText(naechster.beginn)} ${zeit(naechster.beginn)}` : "keiner", href: naechster ? `/admin/termine/${naechster.id}` : undefined },
    { titel: "Offener Betrag", wert: euro(offen), rot: offen > 0 },
    { titel: "Fahrzeuge", wert: String(fz.data?.length ?? 0) },
    { titel: "Kunde seit", wert: datum(k.erstellt_am), unter: `Nr. ${k.nummer}` },
  ];

  return (
    <>
      <Kopf
        titel={k.name}
        zurueck={{ href: "/admin/kunden", text: "Kunden" }}
        mehr={
          <>
            {k.email ? <a href={`mailto:${k.email}`} className="knopf hidden app:inline-flex">E-Mail</a> : null}
            {darf(b.rolle, "notizen") ? <Link href={`/app/notizen/neu?kunde=${k.id}`} className="knopf hidden app:inline-flex">Notiz</Link> : null}
            <form action={belegAnlegen.bind(null, "kostenvoranschlag", "admin", k.id, einziges)}>
              <Senden art="rahmen">Kostenvoranschlag</Senden>
            </form>
            <form action={belegAnlegen.bind(null, "rechnung", "admin", k.id, einziges)}>
              <Senden art="rahmen">Rechnung ohne Termin</Senden>
            </form>
            <KundeLoeschen kundeId={k.id} name={k.name} folgen={loeschFolgen} />
          </>
        }
      >
        {/* Nur in der App; am Rechner stehen Telefon und E-Mail unter „Kontakt“ */}
        {k.telefon ? <a href={telHref(k.telefon)} className="knopf knopf-rahmen hidden app:inline-flex">Anrufen</a> : null}
        <Link href={`/admin/termine/neu?kunde=${k.id}`} className="knopf knopf-rot">Termin eintragen</Link>
      </Kopf>

      {k.in_kartei === false ? (
        <Formular aktion={kundeInKartei.bind(null, k.id)} className="hinweis mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0">Nur für einen Auftrag gespeichert, nicht in der Kundenkartei: erscheint nicht unter Kunden und nicht in der Suche.</p>
          <Senden art="rahmen" klein vorab="Übernommen">In die Kartei übernehmen</Senden>
        </Formular>
      ) : null}

      <Kacheln eintraege={kacheln} />

      {/* Zwei Spalten, die jede für sich wachsen: Ein langer Kasten links reißt rechts keine Lücke auf. */}
      <div className="spalten spalten-links">
        <div>
          <Abschnitt titel="Kontakt" flach>
            <div className="grid gap-2">
              <Angaben zeilen={sichtbar} />
              {k.notiz ? <p className="karte whitespace-pre-line bg-weiss px-4 py-3">{k.notiz}</p> : null}
              {/* Bearbeiten aufklappbar: Die Akte liest man öfter, als man sie ändert. Ohne Kontaktdaten gleich offen. */}
              <Klappe id="stammdaten" titel="Stammdaten bearbeiten" offen={!sichtbar.length}>
                <Formular aktion={kundeSpeichern.bind(null, k.id)} className="grid grid-cols-2 gap-3">
                  <Feld label="Name" name="name" wert={k.name} required className="col-span-2" />
                  <Feld label="Firma" name="firma" wert={k.firma} className="col-span-2" />
                  <Feld label="Telefon" name="telefon" wert={k.telefon} typ="tel" className="col-span-2" />
                  <Feld label="E-Mail" name="email" wert={k.email} typ="email" className="col-span-2" />
                  <Feld label="Straße" name="strasse" wert={k.strasse} className="col-span-2" />
                  <Feld label="PLZ" name="plz" wert={k.plz} />
                  <Feld label="Ort" name="ort" wert={k.ort} />
                  <Feld label="USt-IdNr. (Firma)" name="ust_id" wert={k.ust_id} />
                  <Feld label="Leitweg-ID (Amt)" name="leitweg_id" wert={k.leitweg_id} />
                  <Textfeld label="Notiz" name="notiz" wert={k.notiz} zeilen={3} className="col-span-2" />
                  <Senden className="col-span-2" vorab="Gespeichert">Speichern</Senden>
                </Formular>
              </Klappe>
              {/* Einwilligungen: vom Kundenbildschirm, über den Abmeldelink oder hier eingetragen (Nachweis im Verlauf).
                  Ohne Einwilligung keine Bewertungs- und Reifenmails, WhatsApp nur mit Hinweis. */}
              <Klappe id="einwilligungen" titel="Einwilligungen" stand={[k.whatsapp_ok_am ? "WhatsApp" : "", k.erinnerung_mail_ok_am ? "Erinnerungen" : ""].filter(Boolean).join(", ") || "keine"}>
                <ul className="gleich-hoch divide-y divide-linie">
                  {(
                    [
                      ["whatsapp", k.whatsapp_ok_am, "WhatsApp"],
                      ["erinnerung", k.erinnerung_mail_ok_am, "Erinnerungen und Bitte um Bewertung"],
                    ] as const
                  ).map(([art, seit, name]) => (
                    <li key={art} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block font-semibold">{name}</span>
                        <span className="zahlen block text-sm text-grau">{seit ? `erlaubt seit ${datumZeit(seit)}` : "nicht erlaubt"}</span>
                      </span>
                      <Formular aktion={einwilligungAendern.bind(null, k.id, art, !seit)} bestaetigen={seit ? `Einwilligung „${name}“ widerrufen?` : `Hat der Kunde „${name}“ erlaubt (z. B. am Telefon)? Das wird mit Datum und deinem Namen festgehalten.`}>
                        <Senden art="rahmen" klein vorab={seit ? "Widerrufen" : "Eingetragen"}>{seit ? "Widerrufen" : "Eintragen"}</Senden>
                      </Formular>
                    </li>
                  ))}
                  {k.datenschutz_am ? <li className="flex items-center py-2 text-sm text-grau">Datenschutzhinweis bestätigt {datumZeit(k.datenschutz_am)}</li> : null}
                </ul>
              </Klappe>
            </div>
          </Abschnitt>
          {k.konto_id ? (
            <Abschnitt titel="Kundenkonto" flach>
              <div className="grid gap-2">
                <Angaben
                  zeilen={[
                    ["Angemeldet seit", datum(k.konto_seit as string)],
                    ["Stufe", treue ? (treue.stufe?.name ?? "Neukunde") : null],
                    ["Besuche", treue ? String(treue.besuche) : null],
                    ["Rabatt auf Arbeitslohn", treue?.stufe?.rabattProzent ? `${treue.stufe.rabattProzent} %` : null],
                    ["Punkte", treue ? treue.punkte.stand.toLocaleString("de-DE") : null],
                  ]}
                />
                {praemien.length ? (
                  <ul className="karte divide-y divide-linie bg-weiss px-4">
                    {praemien.map((x) => (
                      <OffenePraemie key={x.id} e={x} />
                    ))}
                  </ul>
                ) : null}
              </div>
            </Abschnitt>
          ) : null}
          {darf(b.rolle, "notizen") ? <NotizenAbschnitt b={b} kundeId={k.id} /> : null}
          {ei.data?.length ? (
            <Abschnitt titel="Einlagerung" flach>
              <ul className="liste">
                {(ei.data as unknown as { id: string; lagerplatz: string; saison: string; eingelagert_am: string; ausgelagert_am: string | null; fahrzeug: { kennzeichen: string } | null }[]).map((e) => (
                  <Zeile
                    key={e.id}
                    href={`/admin/einlagerung/${e.id}`}
                    titel={`${e.saison === "winter" ? "Winterräder" : e.saison === "sommer" ? "Sommerräder" : "Ganzjahresräder"} ${e.fahrzeug?.kennzeichen ?? ""}`}
                    unter={`Platz ${e.lagerplatz || "–"} · ${e.ausgelagert_am ? `ausgelagert ${datum(e.ausgelagert_am)}` : `seit ${datum(e.eingelagert_am)}`}`}
                    pfeil
                  />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>

        <div>
          <Abschnitt titel="Fahrzeuge" flach>
            <div className="liste">
              {(fz.data ?? []).map((f) => (
                <Klappe
                  key={f.id}
                  id={`fz-${f.id}`}
                  titel={f.kennzeichen}
                  text={[f.marke_modell, f.km_stand ? `${new Intl.NumberFormat("de-DE").format(f.km_stand)} km` : ""].filter(Boolean).join(" · ")}
                  stand={fehlendeAngaben(f).length ? <Marke ton="warnung">Daten fehlen</Marke> : null}
                >
                  <div className="knopfreihe knopfreihe-frei mb-4">
                    <Link href={`/admin/fahrzeuge/${f.id}`} data-nutzung="Fahrzeugakte" className="knopf knopf-rahmen">Fahrzeugakte</Link>
                    <Link href={`/admin/termine/neu?kunde=${k.id}&fz=${f.id}`} data-nutzung="Termin für Fahrzeug" className="knopf knopf-rahmen">Termin eintragen</Link>
                    {/* Bei mehreren Fahrzeugen weiß der Knopf oben nicht, welches gemeint ist */}
                    {!einziges ? (
                      <>
                        <form action={belegAnlegen.bind(null, "kostenvoranschlag", "admin", k.id, f.id)}>
                          <Senden art="rahmen">Kostenvoranschlag</Senden>
                        </form>
                        <form action={belegAnlegen.bind(null, "rechnung", "admin", k.id, f.id)}>
                          <Senden art="rahmen">Rechnung</Senden>
                        </form>
                      </>
                    ) : null}
                  </div>
                  <FahrzeugFormular kundeId={k.id} f={f} typen={typen} kundeEmail={k.email} />
                </Klappe>
              ))}
              <Klappe id="fz-neu" titel="Fahrzeug hinzufügen" offen={!fz.data?.length}>
                <FahrzeugFormular kundeId={k.id} typen={typen} />
              </Klappe>
            </div>
          </Abschnitt>
          <Abschnitt titel="Termine" anzahl={termine.length} flach={termine.length > 0}>
            <Kurzliste leer="Noch keine Termine.">
              {termine.map((t) => (
                <Zeile
                  key={t.id}
                  href={`/admin/termine/${t.id}`}
                  titel={t.leistung_name}
                  unter={[t.beginn ? datumZeit(t.beginn) : "ohne Termin", t.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")}
                  rechts={<Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>}
                />
              ))}
            </Kurzliste>
          </Abschnitt>
          <Abschnitt titel="Rechnungen" anzahl={re.data?.length} flach={Boolean(re.data?.length)}>
            <Kurzliste leer="Noch keine Rechnungen.">
              {(re.data ?? []).map((r) => {
                // Fassungen einer Korrektur und Stornos zeigen, worauf sie sich beziehen, damit die Kette lesbar bleibt.
                const nummerVon = (bezug: string | null | undefined) => (re.data ?? []).find((x) => x.id === bezug)?.nummer ?? "Rechnung";
                const ersetzt = (re.data ?? []).find((x) => x.korrektur_zu === r.id && x.nummer);
                const bezug = r.korrektur_zu
                  ? `${r.nummer ? "berichtigt" : "Korrektur zu"} ${nummerVon(r.korrektur_zu)}${r.korrektur_grund ? `: ${r.korrektur_grund}` : ""}`
                  : r.storno_zu
                    ? `Storno zu ${nummerVon(r.storno_zu)}`
                    : ersetzt
                      ? `ersetzt durch ${ersetzt.nummer}`
                      : "";
                return (
                  <Zeile
                    key={r.id}
                    href={`/admin/rechnungen/${r.id}`}
                    titel={r.nummer ?? "Entwurf"}
                    unter={[datum(r.rechnungsdatum), bezug].filter(Boolean).join(" · ")}
                    rechts={
                      <Betrag betrag={r.summe_brutto_cent}>
                        <Marke ton={r.status === "bezahlt" ? "ok" : r.status === "gestellt" ? "warnung" : "hell"}>{RECHNUNG_STATUS[r.status as keyof typeof RECHNUNG_STATUS]}</Marke>
                      </Betrag>
                    }
                  />
                );
              })}
            </Kurzliste>
          </Abschnitt>
          {alt.length ? (
            <Abschnitt titel="Frühere Rechnungen" flach aktion={<span className="zahlen">{euro(fruehereSumme(alt))} gesamt</span>}>
              <FruehereRechnungen liste={alt} />
            </Abschnitt>
          ) : null}
          {kv.data?.length ? (
            <Abschnitt titel="Kostenvoranschläge" anzahl={kv.data.length} flach>
              <Kurzliste>
                {(kv.data as Pick<Kostenvoranschlag, "id" | "nummer" | "status" | "gueltig_bis" | "summe_brutto_cent" | "datum" | "archiviert_am">[]).map((v) => (
                  <Zeile
                    key={v.id}
                    href={`/admin/kostenvoranschlaege/${v.id}`}
                    titel={v.nummer ?? "Entwurf"}
                    unter={`${datum(v.datum)}${v.archiviert_am ? " · im Archiv" : ""}`}
                    rechts={
                      <Betrag betrag={v.summe_brutto_cent}>
                        <Marke ton={kvTon(v)}>{kvStatusText(v)}</Marke>
                      </Betrag>
                    }
                  />
                ))}
              </Kurzliste>
            </Abschnitt>
          ) : null}
          {k.email ? (
            <Abschnitt titel="Mails" flach={mails.length > 0} aktion={<Link href={`/admin/mail/neu?an=${encodeURIComponent(k.email)}`} className="hover:underline">Mail schreiben</Link>}>
              <Kurzliste leer="Noch keine Mails mit dieser Adresse.">
                {mails.map((m) => (
                  <Zeile
                    key={m.id}
                    href={`/admin/mail?${m.postfach ? "p=ich&" : ""}${m.ordner === "eingang" ? "" : `o=${m.ordner}&`}g=${m.gespraech}`}
                    titel={m.betreff || "(ohne Betreff)"}
                    unter={m.richtung === "eingang" ? `von ${m.von_name || m.von}` : `an ${m.an.join(", ")}`}
                    rechts={<span className="zahlen whitespace-nowrap text-sm text-grau">{datumZeit(m.erstellt_am)}</span>}
                  />
                ))}
              </Kurzliste>
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
