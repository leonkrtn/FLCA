import { Suchfeld } from "@/components/admin/suchfeld";
import Link from "@/components/ort-link";
import { RechnungsAuswahl } from "@/components/admin/rechnungs-auswahl";
import { Kopf, Leer, Reiter } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { benutzerMitRecht } from "@/lib/auth";
import { datum } from "@/lib/format";
import { rechnungStand } from "@/lib/rechnung/korrektur";
import type { Rechnung } from "@/lib/rechnung/rechnungen";
import { db } from "@/lib/supabase/admin";
import { alle } from "@/lib/supabase/seiten";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Rechnungen" };

/** So viele Zeilen zeigt die Liste, die neuesten zuerst; Älteres findet die Suche. */
const ANZEIGEN = 300;

export default async function RechnungsListe({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { status: wahl = "", q = "" } = await searchParams;
  // Ein unbekannter Stand in der Adresse zeigt alle; die Datenbank nähme ihn nicht an
  const status = ["entwurf", "gestellt", "bezahlt", "storniert"].includes(wahl) ? wahl : "alle";
  const suche = q.trim();
  const abfrage = (felder: string) => {
    const a = (suche ? db().rpc("rechnungen_suchen", { suche }) : db().from("rechnungen")).select(felder);
    return status === "alle" ? a : a.eq("status", status);
  };
  const [{ data }, betraege] = await Promise.all([
    abfrage("*").order("erstellt_am", { ascending: false }).limit(ANZEIGEN),
    // Die Summe zählt alle Rechnungen der Ansicht, auch wenn die Liste nur die neuesten zeigt.
    alle<{ summe_brutto_cent: number }>((von, bis) => abfrage("id, status, summe_brutto_cent").neq("status", "entwurf").order("id").range(von, bis) as unknown as PromiseLike<{ data: unknown[] | null }>),
  ]);
  const liste = (data ?? []) as unknown as Rechnung[];
  const heute = berlinDatum();
  const monat = heute.slice(0, 7);
  const vormonat = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const summe = betraege.reduce((s, r) => s + Number(r.summe_brutto_cent), 0);
  return (
    <>
      <Kopf titel="Rechnungen">
        <DateiKnopf art="datei" href={`/admin/rechnungen/export?monat=${vormonat}`} className="knopf knopf-rahmen">DATEV-Export {vormonat.slice(5)}/{vormonat.slice(0, 4)}</DateiKnopf>
        <Link href="/admin/rechnungen/neu" className="knopf knopf-rot">Neue Rechnung</Link>
      </Kopf>
      <Reiter
        aktiv={`/admin/rechnungen?status=${status}`}
        eintraege={[["alle", "Alle"], ["entwurf", "Entwürfe"], ["gestellt", "Offen"], ["bezahlt", "Bezahlt"], ["storniert", "Storniert"]].map(([k, t]) => ({ href: `/admin/rechnungen?status=${k}`, text: t }))} rechts={<Suchfeld wert={q} text="Nr., Name, Kennzeichen" versteckt={{ status }} />} />
      {liste.length === ANZEIGEN ? <p className="mb-4 text-sm text-grau">Gezeigt werden die neuesten {ANZEIGEN}. Ältere findet die Suche.</p> : null}
      {liste.length ? (
        <RechnungsAuswahl
          summe={summe}
          zeilen={liste.map((r) => {
            const stand = rechnungStand(r, heute);
            return {
              id: r.id,
              nummer: r.nummer,
              datum: datum(r.rechnungsdatum ?? r.erstellt_am),
              empfaenger: r.empfaenger?.firma || r.empfaenger?.name || "",
              kennzeichen: r.fahrzeug?.kennzeichen ?? "",
              status: r.status,
              statusText: r.storno_zu ? "Storno" : stand.text,
              ton: stand.ton,
              betrag: Number(r.summe_brutto_cent),
              email: Boolean(r.empfaenger?.email),
            };
          })}
        />
      ) : (
        <div className="kasten karte bg-weiss p-4 md:p-5">
          <Leer>{suche ? "Nichts passt zur Suche." : "Keine Rechnungen."}</Leer>
        </div>
      )}
    </>
  );
}
