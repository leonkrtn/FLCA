import { Klappe } from "@/components/mobil/klappe";
import { notFound } from "next/navigation";
import { Angaben, Hinweis, Marke } from "@/components/admin/ui";
import { FormulareBereich } from "@/components/admin/formulare-bereich";
import { AuftragKnoepfe, FotoKnopf, MeldungFormular, Uebernehmen } from "@/components/mobil/auftrag";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { arbeitsMinuten, grenzeText } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { weich } from "@/lib/fehler";
import { datum, datumKurzText, datumZeit, telHref, zeit } from "@/lib/format";
import { db } from "@/lib/supabase/admin";
import { terminZusatz } from "@/lib/termin-daten";
import { lektionenZuLeistungen } from "@/lib/schulung/daten";
import { dauerText } from "@/lib/schulung/inhalt";
import { istGeplant, leistungIdsVon, TERMIN_FELDER, type Termin } from "@/lib/termine";
import { FahrzeugHinweis } from "@/components/admin/fahrzeug-hinweis";
import { GETRIEBE, KRAFTSTOFFE } from "@/lib/fahrzeug-daten";
import { auftragZeiten, fahrzeugAkte, MELDUNG_STATUS, MELDUNG_TEXT, meldungenZumTermin } from "@/lib/werkstatt";
import { planZumTermin } from "@/lib/ablauf/daten";
import { stunden } from "@/lib/zeiterfassung";
import { zusatzZumTermin } from "@/lib/zusatz/daten";
import { ZUSATZ_TON } from "@/lib/zusatz/regeln";

export const metadata = { title: "Auftrag" };

/**
 * Ein Auftrag in der Team-App: was zu tun ist (Positionen ohne Preise), Fahrzeug mit früheren Arbeiten, Kunde
 * mit Telefon für Rückfragen, Uhr, Fotos, Befunde und angeforderte Teile. Mitarbeiter sehen nur eigene
 * Aufträge und freie, die sie übernehmen könnten.
 */
const KRAFTSTOFF_TEXT: Record<string, string> = Object.fromEntries(KRAFTSTOFFE.filter(([w]) => w));
const GETRIEBE_TEXT: Record<string, string> = Object.fromEntries(GETRIEBE.filter(([w]) => w));

export default async function TeamAuftrag({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  const { data } = await db().from("termine").select(TERMIN_FELDER).eq("id", id).maybeSingle();
  const t = data as Termin | null;
  // Die Team-App kennt nur eingeplante Aufträge; einer ohne Termin erscheint hier erst mit seiner Zeit.
  if (!t || !["bestaetigt", "erledigt"].includes(t.status) || !istGeplant(t)) notFound();
  const frei = !t.zugewiesen_an;
  if (b.rolle === "mitarbeiter" && t.zugewiesen_an !== b.id && !frei) notFound();
  const eigen = t.zugewiesen_an === b.id || b.rolle !== "mitarbeiter";

  const [akte, zeiten, meldungen, zusatz, anleitungen, ablauf, zusatzRoh] = await Promise.all([
    fahrzeugAkte(t.fahrzeug?.id ?? null, t.id),
    weich(auftragZeiten([t.id]), [], "Auftragszeiten am Auftrag"),
    weich(meldungenZumTermin(t.id), [], "Meldungen am Auftrag"),
    eigen ? terminZusatz(t.id) : Promise.resolve(null),
    // Lektionen der Schulung zu den Leistungen dieses Auftrags
    weich(lektionenZuLeistungen(leistungIdsVon(t)), [], "Anleitungen am Auftrag"),
    eigen ? weich(planZumTermin(t.id), null, "Ablaufplan am Auftrag") : Promise.resolve(null),
    eigen ? weich(zusatzZumTermin(t.id), null, "Zusatzarbeiten am Auftrag") : Promise.resolve(null),
  ]);
  const meine = zeiten.filter((z) => z.profil_id === b.id);
  // Entwürfe und Zurückgezogenes sind Sache des Büros; hier zählt, was der Kunde dazu sagt
  const zusatzarbeiten = (zusatzRoh ?? []).filter((z) => ["offen", "genehmigt", "abgelehnt"].includes(z.status));
  const laufend = meine.find((z) => !z.ende);
  const f = akte.fahrzeug;
  const bilder = (zusatz?.fotos ?? []).filter((x) => x.art !== "vorschaden");
  const kundeSagt = t.auftrag_beschreibung || t.notiz_kunde;
  const positionen = (t.auftrag_positionen ?? []).filter((p) => !p.rabatt);

  return (
    <>
      <MobilKopf titel={t.fahrzeug?.kennzeichen ?? "Auftrag"} zurueck="/team" aktion={t.auftrag_nummer && !t.auftrag_erteilt_am ? <Marke ton="warnung">nicht erteilt</Marke> : undefined} />
      <Inhalt>
        <Karte>
          <p className="zahlen text-sm text-grau">
            {datumKurzText(t.beginn)}, {zeit(t.beginn)}–{zeit(t.ende)} Uhr
          </p>
          <p className="text-lg font-semibold">{t.leistung_name}</p>
          <p>{f?.marke_modell || t.fahrzeug?.marke_modell || "ohne Fahrzeug"}</p>
          {grenzeText(t) ? <p className="mt-2 text-sm font-semibold text-rot">{grenzeText(t)}</p> : null}
          {frei && !eigen ? <Uebernehmen id={t.id} /> : null}
          {eigen && t.status === "bestaetigt" ? <AuftragKnoepfe id={t.id} status={t.auftrag_status} seit={laufend?.beginn ?? null} bisher={arbeitsMinuten(meine.filter((z) => z.ende))} foto={false} /> : null}
        </Karte>

        <Gruppe titel="Zu tun">
          <div className="grid gap-2">
            <ul className="liste">
              {(positionen.length ? positionen.map((p) => [p.text, `${String(p.menge).replace(".", ",")} ${p.einheit}`]) : [[t.leistung_name, ""]]).map(([text, menge], i) => (
                <li key={i} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2">
                  <span className="min-w-0 font-semibold">{text}</span>
                  <span className="zahlen shrink-0 text-grau">{menge}</span>
                </li>
              ))}
              {ablauf ? <Zeile href={`/team/ablauf/${ablauf.id}`} titel="Ablaufplan" unter={ablauf.erledigt_am ? "abgeschlossen" : `${ablauf.gesamt - ablauf.offen} von ${ablauf.gesamt} erledigt`} pfeil /> : null}
            </ul>
            {kundeSagt || t.notiz_intern ? (
              <Hinweis ton="neutral">
                {kundeSagt ? <p>Kunde: „{kundeSagt}“</p> : null}
                {t.notiz_intern ? <p>Hinweis: {t.notiz_intern}</p> : null}
              </Hinweis>
            ) : null}
          </div>
        </Gruppe>

        <Gruppe titel="Auto und Kunde">
          <div className="grid gap-2">
            <FahrzeugHinweis fahrzeugId={t.fahrzeug?.id} />
            <div className="liste">
              {f ? (
                // Für Teilebestellung und Öl: was die Werkstatt am Fahrzeug am häufigsten nachschlägt
                <Klappe id="fahrzeugdaten" titel="Fahrzeugdaten" stand={f.oel_spezifikation ? `Öl ${f.oel_spezifikation}` : undefined}>
                  <Angaben
                    zeilen={[
                      ["FIN", f.fin],
                      ["km-Stand", (t.km_stand ?? f.km_stand)?.toLocaleString("de-DE") ?? "–"],
                      ["Erstzulassung", f.erstzulassung],
                      ["HSN/TSN", [f.hsn, f.tsn].filter(Boolean).join(" / ")],
                      ["Motor", f.motorcode ? [f.motorcode, f.leistung_kw ? `${f.leistung_kw} kW` : "", KRAFTSTOFF_TEXT[f.kraftstoff ?? ""] ?? ""].filter(Boolean).join(", ") : ""],
                      ["Getriebe", f.getriebe ? (GETRIEBE_TEXT[f.getriebe] ?? f.getriebe) : ""],
                      ["Öl", f.oel_spezifikation],
                      ["Reifen", f.reifengroesse],
                    ]}
                  />
                </Klappe>
              ) : null}
              {akte.frueher.length ? (
                <Klappe id="frueher" titel="Frühere Arbeiten" stand={`${akte.frueher.length}`}>
                  <Angaben zeilen={akte.frueher.map((x) => [datum(x.beginn), <span key={x.id}>{x.leistung_name}{x.km_stand ? <span className="block text-sm font-normal text-grau">{x.km_stand.toLocaleString("de-DE")} km</span> : null}</span>])} />
                </Klappe>
              ) : null}
            </div>
            <ul className="liste">
              {eigen && t.fahrzeug ? <Zeile href={`/team/auftrag/${t.id}/akte`} titel="Fahrzeugakte" unter="Reparaturen, Teile, Fotos, km-Stände" pfeil /> : null}
              {t.kunde ? (
                <Zeile
                  titel={t.kunde.firma ? `${t.kunde.name} · ${t.kunde.firma}` : t.kunde.name}
                  unter={t.kunde.telefon || "keine Telefonnummer"}
                  rechts={t.kunde.telefon ? <a href={telHref(t.kunde.telefon)} className="knopf knopf-rahmen knopf-klein">Anrufen</a> : null}
                />
              ) : null}
              {anleitungen.map((a) => (
                <Zeile key={a.id} href={`/team/schulung/${a.id}?von=${encodeURIComponent(`/team/auftrag/${t.id}`)}`} titel={a.titel} unter={["Anleitung", a.video_url ? "Video" : "", dauerText(a.dauer_min)].filter(Boolean).join(" · ")} pfeil />
              ))}
            </ul>
          </div>
        </Gruppe>

        {eigen ? (
          <Gruppe titel="Festhalten">
            <div className="grid gap-2">
              <Klappe id="meldung" titel="Befund oder Teil ans Büro">
                <MeldungFormular id={t.id} />
              </Klappe>
              <Klappe id="fotos" titel="Fotos" stand={bilder.length ? `${bilder.length}` : undefined}>
              <div className="knopfreihe">
                <FotoKnopf id={t.id} art="vorher" text="Vorher" />
                <FotoKnopf id={t.id} art="nachher" text="Nachher" />
              </div>
              <div className="mt-2 grid">
                <FotoKnopf id={t.id} text="Anderes Foto" />
              </div>
              {bilder.length ? (
                <div className="mt-3 grid grid-cols-3 gap-1">
                  {bilder.map((x) => (
                    <a key={x.id} href={x.url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden bg-boden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.url} alt={x.notiz || "Foto vom Fahrzeug"} className="size-full object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              ) : null}
              </Klappe>
              <Klappe id="formulare" titel="Formulare">
                <FormulareBereich terminId={t.id} />
              </Klappe>
              {zeiten.length ? (
                <Klappe id="arbeitszeit" titel="Arbeitszeit" stand={stunden(arbeitsMinuten(zeiten))}>
                  <Angaben zeilen={zeiten.map((z) => [`${zeit(z.beginn)}–${z.ende ? zeit(z.ende) : "läuft"}`, <span key={z.id}>{z.profil?.name ?? "?"} · {stunden(arbeitsMinuten([z]))}</span>])} />
                </Klappe>
              ) : null}
            </div>
          </Gruppe>
        ) : null}

        {zusatzarbeiten.length || meldungen.length ? (
          <Gruppe titel="Gemeldet" anzahl={zusatzarbeiten.length + meldungen.length}>
            <ul className="liste">
              {zusatzarbeiten.map((z) => (
                <Zeile key={z.id} titel={z.titel} unter="Zusatzarbeit beim Kunden" rechts={<Marke ton={ZUSATZ_TON[z.status]}>{z.status === "genehmigt" ? "machen" : z.status === "abgelehnt" ? "nicht machen" : "wartet"}</Marke>} />
              ))}
              {eigen
                ? meldungen.map((m) => (
                    <li key={m.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                      <span className="min-w-0">
                        {/* Nicht gekürzt: Der Befund ist das, was der Nächste am Auto wissen muss */}
                        <span className="block font-semibold">{m.text}</span>
                        <span className="zahlen block text-sm text-grau">
                          {[`${MELDUNG_TEXT[m.art]}${m.art === "teil" ? ` ${String(m.menge).replace(".", ",")} ×` : ""}`, m.dringend ? "dringend" : "", m.profil?.name, datumZeit(m.erstellt_am)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Marke ton={m.status === "erledigt" ? "ok" : m.status === "bestellt" ? "hell" : "warnung"}>{MELDUNG_STATUS[m.status]}</Marke>
                    </li>
                  ))
                : null}
            </ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
