import { notFound } from "next/navigation";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KvAnsicht } from "@/components/admin/kv-ansicht";
import { Absenden } from "@/components/admin/formular";
import { Verlauf } from "@/components/admin/verlauf";
import { Klappe } from "@/components/mobil/klappe";
import { MobilKopf } from "@/components/mobil/teile";
import { HerkunftFeld } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { kvEntwurfLoeschen } from "@/lib/aktionen/kostenvoranschlaege";
import { kundenSuchen } from "@/lib/kunden";
import { db } from "@/lib/supabase/admin";
import { kvLaden, kvStatusText } from "@/lib/rechnung/kostenvoranschlaege";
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
      <MobilKopf titel={k.nummer ? `KV ${k.nummer}` : "Kostenvoranschlag"} unter={kvStatusText(k)} zurueck="/app/kostenvoranschlaege" />
      <div className="bg-weiss p-4">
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
          <KvAnsicht k={k} ort="app" termin={termin} termine={termine} />
        )}
        {wa ? <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "kostenvoranschlag", k.id, wa.vorlage)} className="knopf knopf-rahmen mt-4 w-full">Per WhatsApp schicken</WhatsappKnopf> : null}
      </div>
      <div className="grid gap-2 p-2">
        {verlauf?.length ? (
          <Klappe id="verlauf" titel="Verlauf">
            <Verlauf eintraege={verlauf} />
          </Klappe>
        ) : null}
        {k.status === "entwurf" ? (
          <form action={kvEntwurfLoeschen.bind(null, k.id, "app")} className="px-2">
            <HerkunftFeld />
            <Absenden className="min-h-11 text-sm text-grau underline">Entwurf löschen</Absenden>
          </form>
        ) : null}
      </div>
    </>
  );
}
