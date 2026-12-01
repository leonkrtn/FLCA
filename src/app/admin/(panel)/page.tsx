import { offenerBetrag } from "@/lib/rechnung/korrektur";
import Link from "next/link";
import { Abschnitt, Kopf, Leer, Marke } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";
import { offeneFehlerAnzahl } from "@/lib/fehlerprotokoll";
import { datumKurzText, datumLangText, euro, zeit } from "@/lib/format";
import { darf } from "@/lib/rollen";
import { einstellungen } from "@/lib/einstellungen";
import { faelligLaden, ueberbuchteTermine } from "@/lib/geraete/daten";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { weich } from "@/lib/fehler";
import { auftraegeOhneTerminAnzahl, type GeplanterTermin, STATUS_TEXT, TERMIN_FELDER } from "@/lib/termine";
import { berlin, berlinDatum, plusTage } from "@/lib/zeit";

export const metadata = { title: "Übersicht" };

export default async function Uebersicht() {
  const b = await benutzerMitRecht("termine");
  const heute = berlinDatum();
  const { module } = await einstellungen();
  const [heuteRes, anfragenRes, offenRes, abwRes, fehler, wartend, geraete] = await Promise.all([
    db().from("termine").select(TERMIN_FELDER).in("status", ["bestaetigt", "erledigt", "angefragt"]).gte("beginn", berlin(heute).toISOString()).lt("beginn", berlin(plusTage(heute, 1)).toISOString()).order("beginn"),
    db().from("termine").select(TERMIN_FELDER).eq("status", "angefragt").order("beginn").limit(8),
    // „*“: bereits_bezahlt_cent (Korrektur) gibt es erst nach der Migration „rechnung_korrigieren“.
    db().from("rechnungen").select("*").eq("status", "gestellt"),
    db().from("abwesenheiten").select("id, art, von, bis, status, profil:profile!abwesenheiten_profil_id_fkey(name)").lte("von", heute).gte("bis", heute).neq("status", "abgelehnt"),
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
  // Heute (nach Zeitraum gefragt) und Anfragen haben immer eine Zeit.
  const heuteTermine = (heuteRes.data ?? []) as GeplanterTermin[];
  const anfragen = (anfragenRes.data ?? []) as GeplanterTermin[];
  const offen = offenRes.data ?? [];
  const ueberfaellig = offen.filter((r) => r.faellig_am && r.faellig_am < heute);
  const abwesend = (abwRes.data ?? []) as unknown as { id: string; art: string; profil: { name: string } | null }[];

  return (
    <>
      <Kopf titel={`Hallo${b.name ? ` ${b.name.split(" ")[0]}` : ""}.`} unter={datumLangText(heute)} />
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          <Abschnitt titel={`Heute in der Werkstatt (${heuteTermine.length})`} aktion={<Link href="/admin/kalender" className="text-sm underline">Woche ansehen</Link>}>
            {heuteTermine.length ? (
              <ul className="divide-y divide-linie">
                {heuteTermine.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/termine/${t.id}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-4 py-3 hover:bg-papier">
                      <span className="zahlen text-lg">{zeit(t.beginn)}</span>
                      <span>
                        <span className="font-semibold">{t.leistung_name}</span>
                        <span className="block text-sm text-grau">
                          {[t.kunde?.name, t.fahrzeug?.kennzeichen, t.mitarbeiter?.name].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>
                    </Link>
                  </li>
                ))}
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
        </div>
        <div>
          {fehler ? (
            <Abschnitt titel="Fehler im System" className="border-l-4 border-rot">
              <p className="text-sm">
                {fehler === 1 ? "Ein Fehler ist" : `${fehler} Fehler sind`} aufgetreten und noch nicht erledigt. Im Protokoll steht, wo und warum.
              </p>
              <Link href="/admin/einstellungen?bereich=fehler" className="mt-3 inline-block text-sm underline">Fehlerprotokoll ansehen</Link>
            </Abschnitt>
          ) : null}
          {wartend ? (
            <Abschnitt titel="Warten auf einen Termin" className="border-l-4 border-kreide">
              <p className="text-sm">
                {wartend === 1 ? "Ein Werkstattauftrag ist" : `${wartend} Werkstattaufträge sind`} erteilt, aber noch nicht eingeplant.
              </p>
              <Link href="/admin/auftraege?ansicht=ohne" className="mt-3 inline-block text-sm underline">einplanen</Link>
            </Abschnitt>
          ) : null}
          {geraete && !geraete.f.unmigriert && (geraete.f.liste.some((x) => x.stufe !== "spaeter") || geraete.f.stoerungen.length || geraete.u.length) ? (
            <Abschnitt titel="Geräte" className={geraete.f.stoerungen.some((s) => s.art === "defekt") || geraete.u.length ? "border-l-4 border-rot" : "border-l-4 border-kreide"} aktion={<Link href="/admin/geraete?ansicht=faellig" className="text-sm underline">alle</Link>}>
              <ul className="grid gap-2 text-sm">
                {geraete.f.stoerungen.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/geraete/${s.geraet.id}`} className="hover:underline">
                      <span className="font-semibold">{s.art === "defekt" ? "Defekt" : "Schaden"}:</span> {s.geraet.name}
                    </Link>
                  </li>
                ))}
                {geraete.u.length ? (
                  <li>
                    <Link href="/admin/geraete?ansicht=faellig" className="font-semibold text-rot hover:underline">
                      {geraete.u.length === 1 ? "Ein Termin ist" : `${geraete.u.length} Termine sind`} wegen eines Ausfalls überbucht
                    </Link>
                  </li>
                ) : null}
                {geraete.f.liste
                  .filter((x) => x.stufe !== "spaeter")
                  .slice(0, 5)
                  .map((x) => (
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
          <Abschnitt titel="Offene Rechnungen">
            <p className="zahlen text-3xl">{euro(offen.reduce((s, r) => s + offenerBetrag(r), 0))}</p>
            <p className="text-sm text-grau">
              {offen.length} offen{ueberfaellig.length ? `, davon ${ueberfaellig.length} überfällig` : ""}
            </p>
            <Link href="/admin/rechnungen?status=gestellt" className="mt-3 inline-block text-sm underline">ansehen</Link>
          </Abschnitt>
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
