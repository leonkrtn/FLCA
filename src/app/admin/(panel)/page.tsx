import Link from "@/components/ort-link";
import { Abschnitt, Kacheln, Kopf, Leer, Marke, Menge, type Kachel } from "@/components/admin/ui";
import { Betrag, Zeile } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, datumKurzText, datumZeit, euro, monatText, zeit } from "@/lib/format";
import { tageSeit, uebersichtLaden } from "@/lib/uebersicht/daten";
import { aufgaben, standHeute } from "@/lib/uebersicht/regeln";
import { berlinDatum } from "@/lib/zeit";
import { ZUSATZ_TEXT, ZUSATZ_TON } from "@/lib/zusatz/regeln";

export const metadata = { title: "Übersicht" };

/** So viele Zeilen zeigt jede Liste; der Rest steht hinter „alle“. */
const ZEILEN = 6;

/**
 * Dashboard: oben die Zahlen des Tages, darunter links der Tag in der Werkstatt, rechts was zu tun ist und auf jemanden
 * wartet. Umsatz sehen Inhaber und Büro (Recht „rechnungen“).
 */
export default async function Uebersicht() {
  const b = await benutzerMitRecht("termine");
  const heute = berlinDatum();
  const { stand: offen, tag, fertig, geld, kvs, zusatz, anfragen, abwesend, stoerungen, geraeteFaellig, inArbeit } = await uebersichtLaden(b.rolle, ZEILEN);
  const zuTun = aufgaben(offen);

  const kacheln: Kachel[] = [
    ...(geld ? [{ titel: "Umsatz heute", wert: euro(geld.heuteCent), unter: "netto", href: "/admin/rechnungen" }] : []),
    ...(geld ? [{ titel: `Umsatz ${monatText(heute)}`, wert: euro(geld.monatCent), unter: "netto, bis heute", href: "/admin/kennzahlen" }] : []),
    ...(geld ? [{ titel: "Offene Rechnungen", wert: euro(geld.offenCent), unter: `${geld.offen} offen${geld.ueberfaellig.length ? `, ${geld.ueberfaellig.length} überfällig` : ""}`, href: "/admin/rechnungen?status=gestellt" }] : []),
    { titel: "Auslastung heute", wert: tag.quote === null ? "geschlossen" : `${tag.quote} %`, unter: tag.quote === null ? "keine Öffnungszeit" : `${Math.round(tag.belegtMin / 60)} von ${Math.round(tag.moeglichMin / 60)} Std. verplant`, href: "/admin/kalender" },
    { titel: "In Arbeit", wert: String(inArbeit), unter: `${fertig.length} abholbereit`, href: "#heute" },
  ];

  return (
    <>
      <Kopf titel={`Hallo${b.name ? ` ${b.name.split(" ")[0]}` : ""}`}>
        <Link href="/admin/kalender" className="knopf knopf-rahmen">Kalender</Link>
        <Link href="/admin/termine/neu" className="knopf knopf-rot">Termin eintragen</Link>
      </Kopf>

      <Kacheln eintraege={kacheln} />

      {/* Links der Tag in der Werkstatt, rechts was auf jemanden wartet */}
      <div className="spalten">
        <div>
          <Abschnitt id="heute" titel="Heute in der Werkstatt" anzahl={tag.termine.length} flach={tag.termine.length > 0} aktion={<Link href="/admin/kalender" className="hover:underline">Woche ansehen</Link>}>
            {tag.termine.length ? (
              <ul className="liste">
                {tag.termine.map((t) => {
                  const stand = standHeute(t);
                  return (
                    <Zeile
                      key={t.id}
                      href={`/admin/termine/${t.id}`}
                      links={zeit(t.beginn)}
                      titel={t.fahrzeug?.kennzeichen ? `${t.leistung_name} · ${t.fahrzeug.kennzeichen}` : t.leistung_name}
                      unter={[t.kunde?.name, t.mitarbeiter?.name ?? "niemand eingeteilt"].filter(Boolean).join(" · ")}
                      rechts={<Marke ton={stand.ton}>{stand.text}</Marke>}
                    />
                  );
                })}
              </ul>
            ) : (
              <Leer>Heute stehen keine Termine an.</Leer>
            )}
          </Abschnitt>

          {anfragen.length ? (
            <Abschnitt titel="Offene Anfragen" flach aktion={<Link href="/admin/termine?ansicht=anfragen" className="hover:underline">alle</Link>}>
              <ul className="liste">
                {anfragen.map((t) => (
                  <Zeile key={t.id} href={`/admin/termine/${t.id}`} titel={t.kunde?.name} unter={t.leistung_name} rechts={<span className="zahlen whitespace-nowrap">{datumKurzText(t.beginn)} {zeit(t.beginn)}</span>} pfeil />
                ))}
              </ul>
            </Abschnitt>
          ) : null}

          {kvs.length ? (
            <Abschnitt id="kostenvoranschlaege" titel="Kostenvoranschläge ohne Antwort" anzahl={kvs.length} flach aktion={<Link href="/admin/kostenvoranschlaege?status=offen" className="hover:underline">alle</Link>}>
              <ul className="liste">
                {kvs.slice(0, ZEILEN).map((k) => (
                  <Zeile
                    key={k.id}
                    href={`/admin/kostenvoranschlaege/${k.id}`}
                    titel={[k.name || k.nummer, k.kennzeichen].filter(Boolean).join(" · ")}
                    unter={k.seit ? (tageSeit(k.seit) ? `seit ${tageSeit(k.seit)} ${tageSeit(k.seit) === 1 ? "Tag" : "Tagen"} beim Kunden` : "heute verschickt") : "beim Kunden"}
                    rechts={<Betrag betrag={k.cent} />}
                    pfeil
                  />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>

        <div>
          <Abschnitt titel="Zu erledigen" flach={zuTun.length > 0}>
            {zuTun.length ? (
              <ul className="liste">
                {zuTun.map((a) => (
                  <Zeile key={a.schluessel} href={a.href} titel={<span className="line-clamp-2 whitespace-normal font-normal leading-5">{a.text}</span>} rechts={<Menge anzahl={a.anzahl} rot={a.dringend} />} pfeil />
                ))}
              </ul>
            ) : (
              <Leer>Nichts offen.</Leer>
            )}
          </Abschnitt>

          <Abschnitt id="abholbereit" titel="Abholbereit" anzahl={fertig.length} flach={fertig.length > 0}>
            {fertig.length ? (
              <ul className="liste">
                {fertig.slice(0, ZEILEN * 2).map((t) => (
                  <Zeile
                    key={t.id}
                    href={`/admin/termine/${t.id}`}
                    titel={[t.fahrzeug?.kennzeichen ?? t.leistung_name, t.kunde?.name].filter(Boolean).join(" · ")}
                    unter={t.abholung_am ? `ab ${datumZeit(t.abholung_am)}` : <span className="text-rot">Kunde hat noch keine Abholzeit</span>}
                    pfeil
                  />
                ))}
              </ul>
            ) : (
              <Leer>Kein fertiges Auto auf dem Hof.</Leer>
            )}
          </Abschnitt>

          {zusatz.length ? (
            <Abschnitt id="zusatz" titel="Zusatzarbeiten" flach>
              <ul className="liste">
                {zusatz.slice(0, ZEILEN * 2).map((z) => (
                  <Zeile
                    key={z.id}
                    href={`/admin/termine/${z.termin?.id}#zusatz`}
                    titel={z.titel}
                    unter={[z.termin?.fahrzeug?.kennzeichen, z.termin?.kunde?.name].filter(Boolean).join(" · ")}
                    rechts={<Marke ton={ZUSATZ_TON[z.status]}>{ZUSATZ_TEXT[z.status]}</Marke>}
                  />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          {geld?.ueberfaellig.length ? (
            <Abschnitt titel="Überfällige Rechnungen" flach aktion={<Link href="/admin/rechnungen?status=gestellt" className="hover:underline">alle</Link>}>
              <ul className="liste">
                {geld.ueberfaellig.slice(0, ZEILEN).map((r) => (
                  <Zeile key={r.id} href={`/admin/rechnungen/${r.id}`} titel={r.name || r.nummer} unter={<span className="text-rot">fällig {datum(r.faellig_am)}</span>} rechts={<Betrag betrag={r.cent} />} />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          {geraeteFaellig.length || stoerungen.length ? (
            <Abschnitt titel="Geräte" flach aktion={<Link href="/admin/geraete?ansicht=faellig" className="hover:underline">alle</Link>}>
              <ul className="liste">
                {stoerungen.map((s) => (
                  <Zeile key={s.id} href={`/admin/geraete/${s.geraet.id}`} titel={s.geraet.name} rechts={<Marke ton="rot">{s.art === "defekt" ? "defekt" : "Schaden"}</Marke>} />
                ))}
                {geraeteFaellig.slice(0, 5).map((x) => (
                  <Zeile
                    key={x.schluessel}
                    href={x.geraetId ? `/admin/geraete/${x.geraetId}` : "/admin/geraete?ansicht=faellig"}
                    titel={x.titel}
                    unter={x.detail}
                    rechts={<span className={`zahlen whitespace-nowrap ${x.stufe === "ueberfaellig" ? "font-semibold text-rot" : "text-grau"}`}>{datumKurzText(x.datum)}</span>}
                  />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          {abwesend.length ? (
            <Abschnitt titel="Heute nicht da" flach>
              <ul className="liste">
                {abwesend.map((a) => (
                  <Zeile key={a.id} titel={a.profil?.name ?? "?"} rechts={<Marke ton="hell">{a.art === "krank" ? "krank" : a.art === "urlaub" ? "Urlaub" : "abwesend"}</Marke>} />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
