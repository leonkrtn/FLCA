import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { notFound } from "next/navigation";
import { Senden } from "@/components/admin/formular";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KvAnsicht } from "@/components/admin/kv-ansicht";
import { Kopf, Marke } from "@/components/admin/ui";
import { Verlauf } from "@/components/admin/verlauf";
import { kvEntwurfLoeschen } from "@/lib/aktionen/kostenvoranschlaege";
import { benutzerMitRecht } from "@/lib/auth";
import { kundenSuchen } from "@/lib/kunden";
import { kvLaden, kvStatusText, kvTon } from "@/lib/rechnung/kostenvoranschlaege";
import { editorDaten } from "@/lib/rechnung/editor-daten";
import { termineFuerKv } from "@/lib/termin-daten";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Kostenvoranschlag" };

export default async function KostenvoranschlagSeite({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  const k = await kvLaden(id);
  if (!k) notFound();
  const entwurf = k.status === "entwurf";
  const [daten, zuletzt, { data: verlauf }, termine, { data: termin }] = await Promise.all([
    entwurf ? editorDaten(k.fahrzeug) : null,
    entwurf ? kundenSuchen("", 6) : [],
    db().from("verlauf").select("text, erstellt_am").eq("bezug_typ", "kostenvoranschlag").eq("bezug_id", id).order("erstellt_am", { ascending: false }),
    entwurf || k.termin_id || k.archiviert_am ? [] : termineFuerKv(k.kunde_id),
    k.termin_id ? db().from("termine").select("id, nummer, beginn, leistung_name, status, auftrag_nummer").eq("id", k.termin_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return (
    <>
      <Kopf
        titel={k.nummer ? `Kostenvoranschlag ${k.nummer}` : "Kostenvoranschlag (Entwurf)"} marke={<Marke ton={kvTon(k)}>{kvStatusText(k)}</Marke>}
        zurueck={k.archiviert_am ? { href: "/admin/einstellungen?bereich=archiv", text: "Archiv" } : { href: "/admin/kostenvoranschlaege", text: "Kostenvoranschläge" }}
        mehr={
          entwurf ? (
            <form action={kvEntwurfLoeschen.bind(null, k.id, "admin")}>
              <Senden art="gefahr">Entwurf löschen</Senden>
            </form>
          ) : k.archiviert_am ? null : (
            <DateiKnopf art="link" href={`/k/${k.token}`} className="knopf">Kundenansicht öffnen</DateiKnopf>
          )
        }
      >
        {entwurf ? null : <DateiKnopf art="datei" href={`/admin/kostenvoranschlaege/${k.id}/pdf`} className="knopf knopf-rahmen">PDF öffnen</DateiKnopf>}
      </Kopf>
      {entwurf ? (
        <BelegEditor
          art="kostenvoranschlag"
          id={k.id}
          daten={daten!}
          zuletzt={zuletzt}
          start={{
            kunde_id: k.kunde_id,
            empfaenger: k.empfaenger as Record<string, string>,
            fahrzeug: k.fahrzeug ?? {},
            positionen: k.positionen,
            gueltig_bis: k.gueltig_bis,
            hinweis: k.hinweis,
          }}
        />
      ) : (
        <KvAnsicht k={k} ort="admin" termin={termin} termine={termine} verlauf={verlauf?.length ? <Verlauf eintraege={verlauf} /> : null} />
      )}
    </>
  );
}
