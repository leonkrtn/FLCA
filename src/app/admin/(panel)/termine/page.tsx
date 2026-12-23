import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { Kopf, Leer, Marke, Reiter, Tabelle } from "@/components/admin/ui";
import { AUFTRAG_STAND_TEXT, AUFTRAG_STAND_TON, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, zeit } from "@/lib/format";
import { TERMIN_TON } from "@/lib/status";
import { db } from "@/lib/supabase/admin";
import { STATUS_TEXT, TERMIN_FELDER, type Termin } from "@/lib/termine";

export const metadata = { title: "Termine" };

/** Am Tablet im Hochformat passen nicht beide Spalten: gezeigt wird die, um die es in der Ansicht geht */
const SCHMAL_WEG = "md:max-lg:hidden";
const ANSICHTEN = {
  anfragen: "Anfragen",
  kommend: "Kommend",
  auftraege: "Aufträge",
  vergangen: "Vergangen",
  alle: "Alle",
} as const;

export default async function TerminListe({ searchParams }: { searchParams: Promise<{ ansicht?: string; q?: string }> }) {
  await benutzerMitRecht("termine");
  const { ansicht: a = "anfragen", q = "" } = await searchParams;
  const ansicht = (a in ANSICHTEN ? a : "anfragen") as keyof typeof ANSICHTEN;
  const jetzt = new Date().toISOString();

  const suche = q.trim();
  // Gesucht wird in der Datenbank über alle Termine, nicht auf den ersten 200 (Fehlerbuch)
  let abfrage = (suche ? db().rpc("termine_suchen", { suche }) : db().from("termine")).select(TERMIN_FELDER).limit(200);
  if (ansicht === "anfragen") abfrage = abfrage.eq("status", "angefragt").order("beginn");
  if (ansicht === "kommend") abfrage = abfrage.eq("status", "bestaetigt").gte("ende", jetzt).order("beginn");
  // Offene Werkstattaufträge: angelegt, Termin noch nicht abgeschlossen oder noch gar nicht eingeplant (am Ende)
  if (ansicht === "auftraege") abfrage = abfrage.not("auftrag_nummer", "is", null).or("status.in.(angefragt,bestaetigt),and(beginn.is.null,status.neq.storniert)").order("beginn");
  if (ansicht === "vergangen") abfrage = abfrage.lt("beginn", jetzt).order("beginn", { ascending: false });
  if (ansicht === "alle") abfrage = abfrage.order("beginn", { ascending: false });
  const { data } = await abfrage;
  const termine = (data ?? []) as unknown as Termin[];
  const { count: anfragen } = await db().from("termine").select("id", { count: "exact", head: true }).eq("status", "angefragt");

  return (
    <>
      <Kopf titel="Termine">
        <Link href="/admin/auftraege/neu" className="knopf knopf-rahmen">Neuer Auftrag</Link>
        <Link href="/admin/termine/neu" className="knopf knopf-rot">Termin eintragen</Link>
      </Kopf>
      <Reiter
        aktiv={`/admin/termine?ansicht=${ansicht}`}
        eintraege={Object.entries(ANSICHTEN).map(([k, t]) => ({ href: `/admin/termine?ansicht=${k}`, text: t, anzahl: k === "anfragen" ? (anfragen ?? 0) : undefined }))} rechts={<Suchfeld wert={q} text="Name, Kennzeichen, Telefon, Nr." versteckt={{ ansicht }} />} />
      {termine.length ? (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Tabelle liste breiten={[17, 16, 16, 12, 13, 13, 13]} kopf={["Wann", "Leistung", "Kunde", "Kennzeichen", "Status", { text: "Auftrag", klasse: ansicht === "auftraege" ? "" : SCHMAL_WEG }, { text: "Mitarbeiter", klasse: ansicht === "auftraege" ? SCHMAL_WEG : "" }]}>
            {termine.map((t) => (
              <tr key={t.id} className="hover:bg-papier">
                <td className="zahlen whitespace-nowrap">
                  <Link href={`/admin/termine/${t.id}`} className="font-semibold hover:underline">
                    {t.beginn ? `${datumKurzText(t.beginn)} ${zeit(t.beginn)}` : <span className="font-sans">ohne Termin</span>}
                  </Link>
                </td>
                <td className="max-w-44 truncate app:max-w-none">{t.leistung_name}</td>
                <td className="max-w-44 truncate app:max-w-none">{t.kunde?.name}</td>
                <td className="zahlen whitespace-nowrap">{t.fahrzeug?.kennzeichen}</td>
                <td>
                  <Marke ton={TERMIN_TON[t.status]}>{STATUS_TEXT[t.status]}</Marke>
                  {t.status === "angefragt" && t.vorschlag_am ? <span className="block text-xs text-grau">Vorschlag beim Kunden</span> : t.status === "angefragt" && t.wunschzeit_frei === false ? <span className="block text-xs text-grau">Wunschzeit belegt</span> : null}
                </td>
                <td className={ansicht === "auftraege" ? "" : SCHMAL_WEG}>
                  {auftragStand(t) === "kein" ? (
                    <span className="text-grau app:max-md:hidden">–</span>
                  ) : (
                    <>
                      <Marke ton={AUFTRAG_STAND_TON[auftragStand(t)]}>{AUFTRAG_STAND_TEXT[auftragStand(t)]}</Marke>
                      <span className="zahlen block text-xs text-grau">{t.auftrag_nummer}</span>
                    </>
                  )}
                </td>
                <td className={`max-w-40 truncate app:max-w-none ${ansicht === "auftraege" ? SCHMAL_WEG : ""}`}>{t.mitarbeiter?.name ?? <span className="text-grau app:max-md:hidden">–</span>}</td>
              </tr>
            ))}
          </Tabelle>
        </div>
      ) : (
        <Leer>{suche ? "Nichts passt zur Suche." : ansicht === "anfragen" ? "Keine offenen Anfragen." : ansicht === "auftraege" ? "Keine offenen Werkstattaufträge." : "Keine Termine."}</Leer>
      )}
    </>
  );
}
