import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Feld, Kopf, Leer, Marke, Schalter } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { DateiHochladen } from "@/components/geraete/hochladen";
import { PartnerFelder } from "@/components/geraete/partner-felder";
import { dokumentHinzufuegen, dokumentLoeschen } from "@/lib/aktionen/geraete";
import { kontaktLoeschen, kontaktSpeichern, partnerLoeschen, partnerSpeichern } from "@/lib/aktionen/partner";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, datumZeit, euro, telHref } from "@/lib/format";
import { type Eingangsrechnung, erNummer, type Geraet, type Kontakt, type Partner, type Vertrag } from "@/lib/geraete/daten";
import { erStand, PARTNER_ROLLEN, type PartnerRolle, VERTRAGS_TYPEN, vertragStand } from "@/lib/geraete/regeln";
import { mailsZuPartner } from "@/lib/mail/kunde";
import { zugang } from "@/lib/mail/postfach";
import { darf } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Partner" };

export default async function PartnerSeite({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("geraete");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { data: p } = await db().from("partner").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const partner = p as Partner;
  const heute = berlinDatum();
  const [{ data: k }, { data: g }, { data: a }, { data: v }, { data: er }, { data: d }] = await Promise.all([
    db().from("partner_kontakte").select("*").eq("partner_id", id).order("sortierung").order("name"),
    db().from("geraete").select("id, name, inventarnummer, abgang_am, lieferant_id, finanz_partner_id").or(`lieferant_id.eq.${id},finanz_partner_id.eq.${id}`).order("name"),
    db().from("geraet_aufgaben").select("geraet_id, name, naechste_am, geraet:geraete(id, name, inventarnummer, abgang_am)").eq("partner_id", id).eq("aktiv", true).order("naechste_am"),
    db().from("geraet_vertraege").select("*").eq("partner_id", id).order("ende", { nullsFirst: false }),
    darf(b.rolle, "rechnungen") ? db().from("eingangsrechnungen").select("*").eq("partner_id", id).order("rechnungsdatum", { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
    db().from("geraet_dokumente").select("*").eq("partner_id", id).order("erstellt_am", { ascending: false }),
  ]);
  const kontakte = (k ?? []) as Kontakt[];
  const geraete = (g ?? []) as (Pick<Geraet, "id" | "name" | "inventarnummer" | "abgang_am" | "lieferant_id" | "finanz_partner_id">)[];
  const aufgaben = (a ?? []) as unknown as { geraet_id: string; name: string; naechste_am: string; geraet: Pick<Geraet, "id" | "name" | "inventarnummer" | "abgang_am"> | null }[];
  const vertraege = (v ?? []) as Vertrag[];
  const rechnungen = (er ?? []) as Eingangsrechnung[];
  const offen = rechnungen.filter((r) => erStand(r, heute) !== "bezahlt");
  // Erst nach den Ansprechpartnern: deren Adressen gehören dazu
  const alleMails = await zugang(b).then((z) => mailsZuPartner(z, [partner.email, ...kontakte.map((x) => x.email)], partner.mail_domain));
  return (
    <>
      <Kopf
        titel={partner.name}
        zurueck={{ href: "/admin/partner", text: "Partner" }}
        unter={
          <span className="flex flex-wrap items-center gap-2">
            <span className="zahlen">Nr. {partner.nummer}</span>
            {partner.rollen.map((r) => (
              <Marke key={r}>{PARTNER_ROLLEN[r as PartnerRolle]}</Marke>
            ))}
            {!partner.aktiv ? <Marke ton="hell">nicht mehr aktiv</Marke> : null}
          </span>
        }
      >
        {partner.hotline ? (
          <a href={telHref(partner.hotline)} className="knopf knopf-dunkel">
            Hotline anrufen
          </a>
        ) : partner.telefon ? (
          <a href={telHref(partner.telefon)} className="knopf knopf-dunkel">
            Anrufen
          </a>
        ) : null}
        {partner.email ? (
          <a href={`mailto:${partner.email}`} className="knopf knopf-rahmen">
            E-Mail
          </a>
        ) : null}
      </Kopf>
      <div className="grid gap-x-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <Abschnitt titel="Geräte">
            {geraete.length || aufgaben.length || vertraege.length ? (
              <ul className="divide-y divide-linie">
                {geraete.map((x) => (
                  <li key={x.id}>
                    <Link href={`/admin/geraete/${x.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-papier">
                      <span className="min-w-0 truncate font-semibold">{x.name}</span>
                      <span className="shrink-0 text-sm text-grau">
                        {x.lieferant_id === id ? "geliefert" : "finanziert, geleast oder gemietet"}
                        {x.abgang_am ? " · ausgemustert" : ""}
                      </span>
                    </Link>
                  </li>
                ))}
                {aufgaben
                  .filter((x) => x.geraet && !x.geraet.abgang_am)
                  .map((x, i) => (
                    <li key={`a${i}`}>
                      <Link href={`/admin/geraete/${x.geraet_id}?bereich=instandhaltung`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-papier">
                        <span className="min-w-0 truncate">
                          <span className="font-semibold">{x.geraet!.name}</span> <span className="text-grau">· {x.name}</span>
                        </span>
                        <span className={`zahlen shrink-0 text-sm ${x.naechste_am < heute ? "font-semibold text-rot" : "text-grau"}`}>{datum(x.naechste_am)}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            ) : (
              <Leer>Noch keinem Gerät zugeordnet.</Leer>
            )}
          </Abschnitt>
          {vertraege.length ? (
            <Abschnitt titel="Verträge">
              <ul className="divide-y divide-linie">
                {vertraege.map((x) => {
                  const st = vertragStand(x, heute);
                  return (
                    <li key={x.id} className="py-2.5">
                      {x.geraet_ids[0] ? (
                        <Link href={`/admin/geraete/${x.geraet_ids[0]}?bereich=vertraege`} className="font-semibold hover:underline">
                          {x.bezeichnung}
                        </Link>
                      ) : (
                        <span className="font-semibold">{x.bezeichnung}</span>
                      )}
                      <span className="block text-sm text-grau">
                        {VERTRAGS_TYPEN[x.typ]}
                        {st.ende ? ` · bis ${datum(st.ende)}` : ""}
                        {st.kuendigenBis ? ` · kündigen bis ${datum(st.kuendigenBis)}` : ""}
                        {x.kosten_cent ? ` · ${euro(x.kosten_cent)}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Abschnitt>
          ) : null}
          {darf(b.rolle, "rechnungen") ? (
            <Abschnitt
              titel="Eingangsrechnungen"
              aktion={
                <Link href={`/admin/eingangsrechnungen/neu?partner=${id}`} className="knopf knopf-rahmen knopf-klein">
                  Rechnung erfassen
                </Link>
              }
            >
              {rechnungen.length ? (
                <>
                  <ul className="divide-y divide-linie">
                    {rechnungen.map((r) => {
                      const st = erStand(r, heute);
                      return (
                        <li key={r.id}>
                          <Link href={`/admin/eingangsrechnungen/${r.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-papier">
                            <span className="min-w-0 truncate">
                              <span className="zahlen font-semibold">{erNummer(r.nummer)}</span>
                              <span className="text-grau">
                                {" "}
                                · {datum(r.rechnungsdatum)}
                                {r.rechnungsnummer ? ` · ${r.rechnungsnummer}` : ""}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className="zahlen">{euro(r.summe_brutto_cent)}</span>
                              <Marke ton={st === "bezahlt" ? "ok" : st === "ueberfaellig" ? "rot" : "warnung"}>{st === "bezahlt" ? "bezahlt" : st === "ueberfaellig" ? "überfällig" : "offen"}</Marke>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  {offen.length ? <p className="zahlen mt-3 text-sm font-semibold">Offen: {euro(offen.reduce((s, r) => s + r.summe_brutto_cent, 0))}</p> : null}
                </>
              ) : (
                <Leer>Noch keine Eingangsrechnung.</Leer>
              )}
            </Abschnitt>
          ) : null}
          <Abschnitt titel="Mails">
            {alleMails.length ? (
              <ul className="divide-y divide-linie">
                {alleMails.map((m) => (
                  <li key={m.id}>
                    <Link href={`/admin/mail?g=${m.gespraech}&o=${m.ordner}&p=${m.postfach ? "ich" : "firma"}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{m.betreff || "(ohne Betreff)"}</span>
                        <span className="block truncate text-sm text-grau">{m.richtung === "eingang" ? `von ${m.von_name || m.von}` : `an ${m.an.join(", ")}`}</span>
                      </span>
                      <span className="zahlen shrink-0 text-sm text-grau">{datumZeit(m.erstellt_am)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Leer>{partner.email || partner.mail_domain || kontakte.some((x) => x.email) ? "Keine Mails mit diesem Partner im Postfach." : "Ohne E-Mail-Adresse oder Domain findet das Postfach keine Mails."}</Leer>
            )}
          </Abschnitt>
          <Abschnitt titel="Stammdaten">
            <Formular aktion={partnerSpeichern.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
              <PartnerFelder p={partner} />
              <div className="sm:col-span-2">
                <Schalter label="Aktiv" name="aktiv" an={partner.aktiv} hilfe="Nicht mehr aktive Partner stehen nicht in den Auswahllisten, bleiben aber an Geräten und Belegen." />
              </div>
              <div className="sm:col-span-2">
                <Senden vorab="Gespeichert">Speichern</Senden>
              </div>
            </Formular>
          </Abschnitt>
        </div>
        <div>
          <Abschnitt titel="Ansprechpartner">
            {kontakte.length ? (
              <ul className="grid gap-3">
                {kontakte.map((x) => (
                  <li key={x.id} className="rounded-lg border border-linie p-3">
                    <p className="font-semibold">{x.name || "–"}</p>
                    {x.funktion ? <p className="text-sm text-grau">{x.funktion}</p> : null}
                    <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                      {x.telefon ? (
                        <a href={telHref(x.telefon)} className="inline-flex min-h-10 items-center underline">
                          {x.telefon}
                        </a>
                      ) : null}
                      {x.email ? (
                        <a href={`mailto:${x.email}`} className="inline-flex min-h-10 items-center underline">
                          {x.email}
                        </a>
                      ) : null}
                    </p>
                    {x.notiz ? <p className="text-sm">{x.notiz}</p> : null}
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm text-grau">ändern</summary>
                      <Formular aktion={kontaktSpeichern.bind(null, id, x.id)} className="mt-2 grid gap-2">
                        <Feld label="Name" name="name" wert={x.name} />
                        <Feld label="Funktion" name="funktion" wert={x.funktion} />
                        <Feld label="Telefon" name="telefon" wert={x.telefon} typ="tel" />
                        <Feld label="E-Mail" name="email" wert={x.email} typ="email" />
                        <Feld label="Notiz" name="notiz" wert={x.notiz} />
                        <Senden art="rahmen" klein vorab="Gespeichert">
                          Speichern
                        </Senden>
                      </Formular>
                      <Formular aktion={kontaktLoeschen.bind(null, x.id)} bestaetigen="Ansprechpartner entfernen?">
                        <Absenden className="mt-2 text-sm text-grau underline">entfernen</Absenden>
                      </Formular>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <Leer>Noch kein Ansprechpartner.</Leer>
            )}
            <details className="mt-4 border-t border-linie pt-4">
              <summary className="knopf knopf-rahmen knopf-klein w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">Ansprechpartner hinzufügen</summary>
              <Formular aktion={kontaktSpeichern.bind(null, id, null)} zuruecksetzen className="mt-3 grid gap-2">
                <Feld label="Name" name="name" />
                <Feld label="Funktion" name="funktion" placeholder="z. B. Außendienst, Techniker" />
                <Feld label="Telefon" name="telefon" typ="tel" />
                <Feld label="E-Mail" name="email" typ="email" />
                <Feld label="Notiz" name="notiz" />
                <Senden art="rahmen" klein vorab="Hinzugefügt">
                  Hinzufügen
                </Senden>
              </Formular>
            </details>
          </Abschnitt>
          <Abschnitt titel="Dokumente">
            {(d ?? []).length ? (
              <ul className="divide-y divide-linie">
                {(d ?? []).map((x) => (
                  <li key={x.id as string} className="flex items-center justify-between gap-3 py-2.5">
                    <DateiKnopf art="datei" href={`/admin/geraete/datei/${x.id}`} className="min-w-0 truncate font-semibold underline">
                      {(x.name as string) || "Dokument"}
                    </DateiKnopf>
                    <Formular aktion={dokumentLoeschen.bind(null, x.id as string)} bestaetigen="Dokument entfernen?">
                      <Absenden className="text-sm text-grau underline">entfernen</Absenden>
                    </Formular>
                  </li>
                ))}
              </ul>
            ) : (
              <Leer>Rahmenvertrag, Preisliste, Konditionen hier ablegen.</Leer>
            )}
            <Formular aktion={dokumentHinzufuegen.bind(null, "partner", id)} zuruecksetzen className="mt-4 grid gap-3 border-t border-linie pt-4">
              <input type="hidden" name="art" value="vertrag" />
              <DateiHochladen ordner="partner" label="Datei" pflicht />
              <Feld label="Name (freiwillig)" name="name" />
              <Senden art="rahmen" klein vorab="Hinzugefügt">
                Hinzufügen
              </Senden>
            </Formular>
          </Abschnitt>
          <Abschnitt titel="Löschen">
            <p className="mb-3 text-sm text-grau">Mit Eingangsrechnungen nur „nicht mehr aktiv“ (unter Stammdaten).</p>
            <Formular aktion={partnerLoeschen.bind(null, id)} bestaetigen={`„${partner.name}“ löschen? Geräte und Verträge verlieren die Zuordnung.`}>
              <Senden art="rahmen" klein>
                Partner löschen
              </Senden>
            </Formular>
          </Abschnitt>
        </div>
      </div>
    </>
  );
}
