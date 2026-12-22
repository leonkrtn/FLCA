import Link from "next/link";
import { Abschnitt, Kopf, Leer, Marke } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { offeneFehlerAnzahl } from "@/lib/fehlerprotokoll";
import { datum, datumKurzText, datumLangText, datumZeit, euro, monatText, zeit } from "@/lib/format";
import { faelligLaden, ueberbuchteTermine } from "@/lib/geraete/daten";
import { darf } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";
import { auftraegeOhneTerminAnzahl, type GeplanterTermin, TERMIN_FELDER } from "@/lib/termine";
import { abholbereit, geldLaden, heuteLaden, offeneKvs, zusatzOffen } from "@/lib/uebersicht/daten";
import { aufgaben, standHeute } from "@/lib/uebersicht/regeln";
import { offeneMeldungen } from "@/lib/werkstatt";
import { berlinDatum, jetztMs } from "@/lib/zeit";
import { ZUSATZ_TEXT, ZUSATZ_TON } from "@/lib/zusatz/regeln";

export const metadata = { title: "Übersicht" };

/** So viele Zeilen zeigt jeder Kasten; der Rest steht hinter „alle“. */
const ZEILEN = 6;

/**
 * Dashboard: oben die Zahlen des Tages, darunter was zu tun ist, dann der Tag in der Werkstatt und alles, was auf
 * jemanden wartet. Umsatz sehen Inhaber und Büro (Recht „rechnungen“).
 */
export default async function Uebersicht() {
  const b = await benutzerMitRecht("termine");
  const heute = berlinDatum();
  const mitGeld = darf(b.rolle, "rechnungen");
  const { module } = await einstellungen();
  const [tag, fertig, geld, kvs, zusatz, anfragenRes, abwRes, meldungen, fehler, wartend, geraete] = await Promise.all([
    heuteLaden(),
    weich(abholbereit(), [], "Übersicht: abholbereite Fahrzeuge"),
    mitGeld ? weich(geldLaden(), null, "Übersicht: Umsatz und offene Rechnungen") : null,
    mitGeld ? weich(offeneKvs(), [], "Übersicht: offene Kostenvoranschläge") : [],
    weich(zusatzOffen(), [], "Übersicht: Zusatzarbeiten"),
    db().from("termine").select(TERMIN_FELDER, { count: "exact" }).eq("status", "angefragt").order("erstellt_am").limit(ZEILEN),
    db().from("abwesenheiten").select("id, art, von, bis, status, profil:profile!abwesenheiten_profil_id_fkey(name)").lte("von", heute).gte("bis", heute).neq("status", "abgelehnt"),
    weich(offeneMeldungen(), [], "Übersicht: Meldungen aus der Werkstatt"),
    darf(b.rolle, "einstellungen") ? offeneFehlerAnzahl() : 0,
    weich(auftraegeOhneTerminAnzahl(), 0, "Übersicht: Aufträge ohne Termin zählen"),
    // Geräte: Defekte, überbuchte Termine und was in den nächsten Tagen ansteht
    darf(b.rolle, "geraete") && module.geraete
      ? weich(
          Promise.all([faelligLaden(false), ueberbuchteTermine()]).then(([f, u]) => ({ f, u })),
          null,
          "Übersicht: Geräte",
        )
      : null,
  ]);
  const anfragen = (anfragenRes.data ?? []) as GeplanterTermin[];
  const abwesend = (abwRes.data ?? []) as unknown as { id: string; art: string; profil: { name: string } | null }[];
  const tageSeit = (wert: string | null | undefined) => (wert ? Math.max(0, Math.floor((jetztMs() - Date.parse(wert)) / 86400000)) : 0);
  const geraeteFaellig = geraete && !geraete.f.unmigriert ? geraete.f.liste.filter((x) => x.stufe !== "spaeter") : [];
  const stoerungen = geraete && !geraete.f.unmigriert ? geraete.f.stoerungen : [];
  const offeneMeldung = meldungen.filter((m) => m.status === "offen");
  const inArbeit = tag.termine.filter((t) => t.status === "bestaetigt" && t.auftrag_status === "in_arbeit").length;

  const zuTun = aufgaben({
    fehler,
    ueberbucht: geraete?.u.length ?? 0,
    defekte: stoerungen.length,
    anfragen: anfragenRes.count ?? anfragen.length,
    anfrageTage: tageSeit(anfragen[0]?.erstellt_am),
    meldungen: offeneMeldung.length,
    meldungenDringend: offeneMeldung.filter((m) => m.dringend).length,
    zusatzEntwurf: zusatz.filter((z) => z.status === "entwurf").length,
    zusatzOffen: zusatz.filter((z) => z.status === "offen").length,
    ueberfaellig: geld?.ueberfaellig.length ?? 0,
    kvs: kvs.length,
    ohneTermin: wartend,
    ohneAbholzeit: fertig.filter((t) => !t.abholung_am).length,
  });

  const zahlen: { titel: string; wert: string; unter: string; href: string }[] = [
    ...(geld
      ? [
          { titel: "Umsatz heute", wert: euro(geld.heuteCent), unter: "netto, gestellte Rechnungen", href: "/admin/rechnungen" },
          { titel: `Umsatz ${monatText(heute)}`, wert: euro(geld.monatCent), unter: "netto, bis heute", href: "/admin/kennzahlen" },
        ]
      : []),
    { titel: "Auslastung heute", wert: tag.quote === null ? "geschlossen" : `${tag.quote} %`, unter: tag.quote === null ? "keine Öffnungszeit" : `${Math.round(tag.belegtMin / 60)} von ${Math.round(tag.moeglichMin / 60)} Std. verplant${inArbeit ? `, ${inArbeit} in Arbeit` : ""}`, href: "/admin/kalender" },
    { titel: "Abholbereit", wert: String(fertig.length), unter: fertig.length === 1 ? "Fahrzeug" : "Fahrzeuge", href: "#abholbereit" },
    ...(geld ? [{ titel: "Offene Rechnungen", wert: euro(geld.offenCent), unter: `${geld.offen} offen${geld.ueberfaellig.length ? `, ${geld.ueberfaellig.length} überfällig` : ""}`, href: "/admin/rechnungen?status=gestellt" }] : []),
  ];

  return (
    <>
      <Kopf titel={`Hallo${b.name ? ` ${b.name.split(" ")[0]}` : ""}.`} unter={datumLangText(heute)}>
        <Link href="/admin/termine/neu" className="knopf knopf-rot knopf-klein">Termin eintragen</Link>
        <Link href="/admin/kalender" className="knopf knopf-rahmen knopf-klein">Kalender</Link>
      </Kopf>

      <dl className={`mb-8 grid grid-cols-2 gap-px bg-linie ${geld ? "lg:grid-cols-5" : ""}`}>
        {zahlen.map((z) => (
          <div key={z.titel} className="relative bg-weiss px-4 py-3 hover:bg-papier max-lg:last:odd:col-span-2 md:px-5">
            <dt className="truncate text-sm text-grau">
              <Link href={z.href} className="after:absolute after:inset-0">{z.titel}</Link>
            </dt>
            <dd className="zahlen mt-0.5 truncate text-2xl font-semibold">{z.wert}</dd>
            <dd className="text-sm text-grau">{z.unter}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Abschnitt titel="Zu erledigen">
            {zuTun.length ? (
              <ul className="divide-y divide-linie">
                {zuTun.map((a) => (
                  <li key={a.schluessel}>
                    <Link href={a.href} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2.5 hover:bg-papier">
                      <span className={`zahlen text-lg font-semibold ${a.dringend ? "text-rot" : ""}`}>{a.anzahl}</span>
                      <span>{a.text}</span>
                      {a.dringend ? <Marke ton="rot">dringend</Marke> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Leer>Nichts offen.</Leer>
            )}
          </Abschnitt>

          <Abschnitt titel={`Heute in der Werkstatt (${tag.termine.length})`} aktion={<Link href="/admin/kalender" className="text-sm underline">Woche ansehen</Link>}>
            {tag.termine.length ? (
              <ul className="divide-y divide-linie">
                {tag.termine.map((t) => {
                  const stand = standHeute(t);
                  return (
                    <li key={t.id}>
                      <Link href={`/admin/termine/${t.id}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-4 py-3 hover:bg-papier">
                        <span className="zahlen text-lg">{zeit(t.beginn)}</span>
                        <span className="min-w-0">
                          <span className="font-semibold">{t.leistung_name}</span>
                          <span className="block text-sm text-grau">{[t.kunde?.name, t.fahrzeug?.kennzeichen, t.mitarbeiter?.name].filter(Boolean).join(" · ")}</span>
                        </span>
                        <Marke ton={stand.ton}>{stand.text}</Marke>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Leer>Heute stehen keine Termine an.</Leer>
            )}
          </Abschnitt>

          <Abschnitt titel="Offene Anfragen" aktion={<Link href="/admin/termine?ansicht=anfragen" className="text-sm underline">alle</Link>}>
            {anfragen.length ? (
              <ul className="divide-y divide-linie">
                {anfragen.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/termine/${t.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="font-semibold">{t.kunde?.name}</span> <span className="text-grau">· {t.leistung_name}</span>
                      </span>
                      <span className="zahlen whitespace-nowrap text-sm">
                        {datumKurzText(t.beginn)} {zeit(t.beginn)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Leer>Alles beantwortet.</Leer>
            )}
          </Abschnitt>

          {kvs.length ? (
            <Abschnitt id="kostenvoranschlaege" titel={`Kostenvoranschläge ohne Antwort (${kvs.length})`} aktion={<Link href="/admin/kostenvoranschlaege?status=offen" className="text-sm underline">alle</Link>}>
              <ul className="divide-y divide-linie">
                {kvs.slice(0, ZEILEN).map((k) => (
                  <li key={k.id}>
                    <Link href={`/admin/kostenvoranschlaege/${k.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="font-semibold">{k.name || k.nummer}</span> <span className="text-grau">{k.kennzeichen ? `· ${k.kennzeichen}` : ""}</span>
                        {k.seit ? <span className="block text-sm text-grau">{tageSeit(k.seit) ? `seit ${tageSeit(k.seit)} ${tageSeit(k.seit) === 1 ? "Tag" : "Tagen"} beim Kunden` : "heute verschickt"}</span> : null}
                      </span>
                      <span className="zahlen whitespace-nowrap">{euro(k.cent)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>

        <div className="min-w-0">
          <Abschnitt id="abholbereit" titel="Abholbereit">
            {fertig.length ? (
              <ul className="divide-y divide-linie">
                {fertig.slice(0, ZEILEN * 2).map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/termine/${t.id}`} className="block py-2.5 hover:bg-papier">
                      <span className="zahlen font-semibold">{t.fahrzeug?.kennzeichen ?? t.leistung_name}</span> <span className="text-grau">· {t.kunde?.name}</span>
                      <span className={`block text-sm ${t.abholung_am ? "zahlen text-grau" : "text-rot"}`}>{t.abholung_am ? `Abholung ab ${datumZeit(t.abholung_am)}` : "Kunde hat noch keine Abholzeit"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Kein fertiges Auto auf dem Hof.</p>
            )}
          </Abschnitt>
          {zusatz.length ? (
            <Abschnitt id="zusatz" titel="Zusatzarbeiten">
              <ul className="divide-y divide-linie text-sm">
                {zusatz.slice(0, ZEILEN * 2).map((z) => (
                  <li key={z.id}>
                    <Link href={`/admin/termine/${z.termin?.id}#zusatz`} className="flex items-start justify-between gap-3 py-2.5 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="font-semibold">{z.titel}</span>
                        <span className="block text-grau">{[z.termin?.fahrzeug?.kennzeichen, z.termin?.kunde?.name].filter(Boolean).join(" · ")}</span>
                      </span>
                      <Marke ton={ZUSATZ_TON[z.status]}>{ZUSATZ_TEXT[z.status]}</Marke>
                    </Link>
                  </li>
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          {geld?.ueberfaellig.length ? (
            <Abschnitt titel="Überfällige Rechnungen" aktion={<Link href="/admin/rechnungen?status=gestellt" className="text-sm underline">alle</Link>}>
              <ul className="divide-y divide-linie text-sm">
                {geld.ueberfaellig.slice(0, ZEILEN).map((r) => (
                  <li key={r.id}>
                    <Link href={`/admin/rechnungen/${r.id}`} className="flex items-start justify-between gap-3 py-2.5 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{r.name || r.nummer}</span>
                        <span className="zahlen text-rot">fällig {datum(r.faellig_am)}</span>
                      </span>
                      <span className="zahlen shrink-0">{euro(r.cent)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          {geraeteFaellig.length || stoerungen.length ? (
            <Abschnitt titel="Geräte" aktion={<Link href="/admin/geraete?ansicht=faellig" className="text-sm underline">alle</Link>}>
              <ul className="grid gap-2 text-sm">
                {stoerungen.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/geraete/${s.geraet.id}`} className="hover:underline">
                      <span className="font-semibold">{s.art === "defekt" ? "Defekt" : "Schaden"}:</span> {s.geraet.name}
                    </Link>
                  </li>
                ))}
                {geraeteFaellig.slice(0, 5).map((x) => (
                  <li key={x.schluessel}>
                    <Link href={x.geraetId ? `/admin/geraete/${x.geraetId}` : "/admin/geraete?ansicht=faellig"} className="hover:underline">
                      <span className={`zahlen ${x.stufe === "ueberfaellig" ? "font-semibold text-rot" : ""}`}>{datumKurzText(x.datum)}</span> {x.titel}
                      <span className="block truncate text-grau">{x.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Abschnitt>
          ) : null}
          <Abschnitt titel="Heute nicht da">
            {abwesend.length ? (
              <ul className="space-y-1">
                {abwesend.map((a) => (
                  <li key={a.id}>
                    {a.profil?.name} <span className="text-grau">· {a.art === "krank" ? "krank" : a.art === "urlaub" ? "Urlaub" : "abwesend"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-grau">Alle da.</p>
            )}
          </Abschnitt>
        </div>
      </div>
    </>
  );
}
