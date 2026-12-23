import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { AUFTRAG_STAND_TEXT, AUFTRAG_STAND_TON, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, euro } from "@/lib/format";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { auftraegeOhneTermin, STATUS_TEXT, TERMIN_FELDER, type Termin } from "@/lib/termine";
import { MeldungZeile } from "@/components/admin/werkstatt-meldungen";
import { weich } from "@/lib/fehler";
import { offeneMeldungen } from "@/lib/werkstatt";

export const metadata = { title: "Werkstattaufträge" };

const ANSICHTEN = { offen: "Offen", ohne: "Ohne Termin", meldungen: "Aus der Werkstatt", fertig: "Abgeschlossen", alle: "Alle" } as const;

/**
 * Alle Werkstattaufträge auf einen Blick. Ein Auftrag hängt immer an einer Terminzeile (Spalten `auftrag_*`),
 * deshalb führt jede Zeile auf die Terminseite, wo er bearbeitet, erteilt, eingeplant und abgerechnet wird.
 * „Ohne Termin“: Aufträge aus angenommenen Kostenvoranschlägen, die noch auf ihre Zeit warten.
 */
export default async function AuftragListe({ searchParams }: { searchParams: Promise<{ ansicht?: string; q?: string }> }) {
  await benutzerMitRecht("termine");
  const { ansicht: a = "offen", q = "" } = await searchParams;
  const ansicht = (a in ANSICHTEN ? a : "offen") as keyof typeof ANSICHTEN;
  const [meldungen, ohne] = await Promise.all([
    weich(offeneMeldungen(), [], "Offene Meldungen aus der Werkstatt"),
    weich(auftraegeOhneTermin(), [], "Werkstattaufträge ohne Termin"),
  ]);

  const suche = q.trim();
  // Gesucht wird in der Datenbank über alle Aufträge, nicht auf den ersten 300 (Fehlerbuch)
  let abfrage = (suche ? db().rpc("termine_suchen", { suche }) : db().from("termine")).select(TERMIN_FELDER).not("auftrag_nummer", "is", null).limit(300);
  if (ansicht === "offen") abfrage = abfrage.in("status", ["angefragt", "bestaetigt"]).order("beginn");
  else abfrage = abfrage.order("auftrag_angelegt_am", { ascending: false });
  if (ansicht === "fertig") abfrage = abfrage.eq("status", "erledigt");
  // „Offen“ zeigt die wartenden Aufträge mit, zuerst: Sie sind genauso offen, nur noch ohne Zeit.
  const auftragOhne = ohne.filter((t) => t.auftrag_nummer);
  const ohneGesucht = suche && (ansicht === "offen" || ansicht === "ohne")
    ? new Set((((await db().rpc("termine_suchen", { suche }).select("id, beginn").is("beginn", null)).data ?? []) as { id: string }[]).map((t) => t.id))
    : null;
  const passend = ohneGesucht ? auftragOhne.filter((t) => ohneGesucht.has(t.id)) : auftragOhne;
  const { data } = ansicht === "ohne" ? { data: passend } : await abfrage;
  const auftraege = [...(ansicht === "offen" ? passend : []), ...((data ?? []) as unknown as Termin[])];

  return (
    <>
      <Kopf titel="Werkstattaufträge">
        <Link href="/admin/auftraege/neu" className="knopf knopf-rot">Neuer Werkstattauftrag</Link>
      </Kopf>
      <Reiter
        aktiv={`/admin/auftraege?ansicht=${ansicht}`}
        eintraege={Object.entries(ANSICHTEN).map(([k, t]) => ({
          href: `/admin/auftraege?ansicht=${k}`,
          text: t,
          anzahl: k === "meldungen" ? meldungen.filter((m) => m.status === "offen").length : k === "ohne" ? auftragOhne.length : undefined,
        }))}
        rechts={ansicht === "meldungen" ? null : <Suchfeld wert={q} text="Nr., Name, Kennzeichen, Telefon" versteckt={{ ansicht }} />}
      />
      {ansicht === "meldungen" ? (
        meldungen.length ? (
          <>
            <p className="mb-3 px-1 text-sm text-grau">Dringende zuerst. Wer ein Teil angefordert hat, bekommt Bescheid, wenn es bestellt oder da ist.</p>
            <ul className="liste">
              {meldungen.map((m) => (
                <MeldungZeile key={m.id} m={m} mitTermin />
              ))}
            </ul>
          </>
        ) : (
          <Leer>Nichts offen. Befunde und Teile aus der Team-App erscheinen hier.</Leer>
        )
      ) : (
        <>
      {auftraege.length ? (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Tabelle liste breiten={[15, 11.5, 14, 11, 14, 12.5, 10, 12]} kopf={["Auftrag", "Termin", "Kunde", "Kennzeichen", "Leistung", "Stand", { text: "Termin-Status", klasse: "md:max-lg:hidden" }, { text: "Summe", zahl: true }]}>
            {auftraege.map((t) => {
              const stand = auftragStand(t);
              return (
                <tr key={t.id} className="hover:bg-papier">
                  <td className="zahlen whitespace-nowrap">
                    <Link href={`/admin/termine/${t.id}`} className="font-semibold hover:underline">{t.auftrag_nummer}</Link>
                  </td>
                  <td className="zahlen whitespace-nowrap">{t.beginn ? datumKurzText(t.beginn) : <span className="font-sans text-grau">ohne Termin</span>}</td>
                  <td className="max-w-[16rem] truncate md:max-lg:max-w-36">{t.kunde?.name}</td>
                  <td className="zahlen whitespace-nowrap">{t.fahrzeug?.kennzeichen}</td>
                  <td className="max-w-[16rem] truncate md:max-lg:max-w-36">{t.leistung_name}</td>
                  <td><Marke ton={AUFTRAG_STAND_TON[stand]}>{AUFTRAG_STAND_TEXT[stand]}</Marke></td>
                  {/* Auf dem iPad hochkant reicht der Platz nicht für beide Stände; der des Termins steht im Auftrag */}
                  <td className="md:max-lg:hidden"><Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke></td>
                  <td className="zahl">{euro(t.auftrag_summe_brutto_cent ?? 0)}</td>
                </tr>
              );
            })}
          </Tabelle>
        </div>
      ) : (
        <Leer>
          {q
            ? "Nichts passt zur Suche."
            : ansicht === "offen"
              ? "Keine offenen Werkstattaufträge."
              : ansicht === "ohne"
                ? "Kein Auftrag wartet auf einen Termin. Hier landen angenommene Kostenvoranschläge, die noch keinen Termin haben."
                : "Keine Werkstattaufträge."}
        </Leer>
      )}
        </>
      )}
    </>
  );
}
