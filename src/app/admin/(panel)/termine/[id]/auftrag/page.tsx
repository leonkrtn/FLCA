import { notFound, redirect } from "next/navigation";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { Hinweis, Kopf, Marke } from "@/components/admin/ui";
import { auftragLaden } from "@/lib/auftrag";
import { AUFTRAG_STAND_TEXT, AUFTRAG_STAND_TON, auftragStand } from "@/lib/auftrag-regeln";
import { benutzerMitRecht } from "@/lib/auth";
import { kalLesen, mitKal } from "@/lib/kalender-ansicht";
import { markeUndModell } from "@/lib/kunden";
import { editorDaten } from "@/lib/rechnung/editor-daten";

export const metadata = { title: "Werkstattauftrag" };

/** Positionen und Kostengrenze des Werkstattauftrags, mit Preisliste und gemerkten Preisen wie im Beleg. */
export default async function AuftragBearbeiten({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kal?: string }> }) {
  await benutzerMitRecht("termine");
  const { id } = await params;
  const kal = kalLesen((await searchParams).kal);
  const t = await auftragLaden(id);
  if (!t) notFound();
  if (!t.auftrag_nummer) redirect(mitKal(`/admin/termine/${id}`, kal));
  const fahrzeug = { kennzeichen: t.fahrzeug?.kennzeichen, ...(t.fahrzeugVoll ? markeUndModell(t.fahrzeugVoll) : {}), km: t.km_stand };
  const stand = auftragStand(t);
  return (
    <>
      <Kopf
        titel={`Werkstattauftrag ${t.auftrag_nummer}`} marke={<Marke ton={AUFTRAG_STAND_TON[stand]}>{AUFTRAG_STAND_TEXT[stand]}</Marke>}
        zurueck={{ href: mitKal(`/admin/termine/${id}`, kal), text: "Termin" }}
      />
      {stand === "erteilt" ? <Hinweis className="mb-6">Der Auftrag ist erteilt. Ergänzungen sind möglich; liegt die Summe über der Kostengrenze, bitte vorher mit dem Kunden sprechen.</Hinweis> : null}
        <BelegEditor
          art="auftrag"
          id={id}
          daten={await editorDaten(fahrzeug)}
          zuletzt={[]}
          zusatzStand={t.auftrag_zusatz_anzahl}
          start={{ kunde_id: t.kunde?.id ?? null, empfaenger: {}, fahrzeug, positionen: t.auftrag_positionen ?? [], kostengrenze_cent: t.auftrag_kostengrenze_cent ?? null, hinweis: "" }}
        />
    </>
  );
}
