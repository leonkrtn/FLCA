import { Marke } from "@/components/admin/ui";
import { notFound } from "next/navigation";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KvAnsicht } from "@/components/admin/kv-ansicht";
import { Senden } from "@/components/admin/formular";
import { Verlauf } from "@/components/admin/verlauf";
import { Aktionen } from "@/components/mobil/aktionen";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { MobilKopf } from "@/components/mobil/teile";
import { HerkunftFeld } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { kvEntwurfLoeschen } from "@/lib/aktionen/kostenvoranschlaege";
import { kundenSuchen } from "@/lib/kunden";
import { db } from "@/lib/supabase/admin";
import { kvLaden, kvStatusText, kvTon } from "@/lib/rechnung/kostenvoranschlaege";
import { editorDaten } from "@/lib/rechnung/editor-daten";
import { termineFuerKv } from "@/lib/termin-daten";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import { whatsappVermerken } from "@/lib/aktionen/whatsapp";
import { kvWhatsapp } from "@/lib/whatsapp-daten";

export const metadata = { title: "Kostenvoranschlag" };

export default async function AppKostenvoranschlag({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  const k = await kvLaden(id);
  if (!k) notFound();
  const entwurf = k.status === "entwurf";
  const [daten, zuletzt, termine, { data: termin }, wa, { data: verlauf }] = await Promise.all([
    entwurf ? editorDaten(k.fahrzeug) : null,
    entwurf ? kundenSuchen("", 6) : [],
    entwurf || k.termin_id ? [] : termineFuerKv(k.kunde_id),
    k.termin_id ? db().from("termine").select("id, nummer, beginn, leistung_name, status, auftrag_nummer").eq("id", k.termin_id).maybeSingle() : Promise.resolve({ data: null }),
    kvWhatsapp(k),
    db().from("verlauf").select("text, erstellt_am").eq("bezug_typ", "kostenvoranschlag").eq("bezug_id", id).order("erstellt_am", { ascending: false }),
  ]);
  return (
    <>
      <MobilKopf titel={k.nummer ?? "Entwurf"} aktion={entwurf ? <Aktionen mehr={
              <form action={kvEntwurfLoeschen.bind(null, k.id, "app")}>
                <HerkunftFeld />
                <Senden art="gefahr">Entwurf löschen</Senden>
              </form>
        } /> : <Marke ton={kvTon(k)}>{kvStatusText(k)}</Marke>} zurueck="/app/kostenvoranschlaege" />
      <div className="px-4 pb-2 pt-4 md:px-8">
        {entwurf ? null : <Aktionen>
          <DateiKnopf art="datei" href={`/admin/kostenvoranschlaege/${k.id}/pdf`} className="knopf knopf-rahmen">PDF öffnen</DateiKnopf>
          {k.archiviert_am ? null : <DateiKnopf art="link" href={`/k/${k.token}`} className="knopf knopf-rahmen">Kundenlink teilen</DateiKnopf>}
        </Aktionen>}
        {entwurf ? null : <div className="h-4" />}
        {entwurf ? (
          <BelegEditor
            art="kostenvoranschlag"
            kompakt
            id={k.id}
            daten={daten!}
            zuletzt={zuletzt}
            start={{ kunde_id: k.kunde_id, empfaenger: k.empfaenger as Record<string, string>, fahrzeug: k.fahrzeug ?? {}, positionen: k.positionen, gueltig_bis: k.gueltig_bis, hinweis: k.hinweis }}
          />
        ) : (
          <KvAnsicht
            k={k}
            ort="app"
            termin={termin}
            termine={termine}
            whatsapp={wa ? <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "kostenvoranschlag", k.id, wa.vorlage)} className="knopf knopf-rahmen">Per WhatsApp schicken</WhatsappKnopf> : null}
            verlauf={verlauf?.length ? <Verlauf eintraege={verlauf} /> : null}
          />
        )}
      </div>
    </>
  );
}
