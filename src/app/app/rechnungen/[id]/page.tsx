import { notFound } from "next/navigation";
import { KorrekturHinweis, RechnungAnsicht } from "@/components/admin/rechnung-ansicht";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KostengrenzeHinweis } from "@/components/admin/kostengrenze-hinweis";
import { Absenden } from "@/components/admin/formular";
import { Verlauf } from "@/components/admin/verlauf";
import { Klappe } from "@/components/mobil/klappe";
import { MobilKopf } from "@/components/mobil/teile";
import { HerkunftFeld } from "@/components/mobil/zurueck";
import { benutzerMitRecht } from "@/lib/auth";
import { entwurfLoeschen } from "@/lib/aktionen/rechnungen";
import { kundenSuchen } from "@/lib/kunden";
import { db } from "@/lib/supabase/admin";
import { editorDaten } from "@/lib/rechnung/editor-daten";
import { stornoStand } from "@/lib/rechnung/korrektur";
import { WhatsappKnopf } from "@/components/mobil/whatsapp-knopf";
import { whatsappVermerken } from "@/lib/aktionen/whatsapp";
import { rechnungWhatsapp } from "@/lib/whatsapp-daten";
import { bezuegeLaden, erinnerungStand, korrekturStand, RECHNUNG_STATUS, rechnungLaden } from "@/lib/rechnung/rechnungen";

export default async function AppRechnung({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  const r = await rechnungLaden(id);
  if (!r) notFound();
  const [daten, zuletzt, bezuege, korrektur, wa, erinnerung, { data: verlauf }] = await Promise.all([
    r.status === "entwurf" ? editorDaten(r.fahrzeug) : null,
    r.status === "entwurf" ? kundenSuchen("", 6) : [],
    bezuegeLaden(r),
    r.status === "entwurf" ? korrekturStand(r) : null,
    rechnungWhatsapp(r),
    erinnerungStand(r),
    db().from("verlauf").select("text, erstellt_am").eq("bezug_typ", "rechnung").eq("bezug_id", id).order("erstellt_am", { ascending: false }),
  ]);
  return (
    <>
      <MobilKopf titel={r.storno_zu ? `Stornorechnung ${r.nummer}` : r.nummer ? `Rechnung ${r.nummer}` : korrektur ? `Korrektur zu ${korrektur.original}` : "Rechnungsentwurf"} unter={r.storno_zu ? stornoStand(r) : RECHNUNG_STATUS[r.status]} zurueck={r.termin_id ? `/app/termine/${r.termin_id}` : "/app/rechnungen"} />
      <div className="bg-weiss p-4">
        {korrektur ? <KorrekturHinweis k={korrektur} basis="/app/rechnungen" /> : null}
        {r.status === "entwurf" && r.termin_id ? <KostengrenzeHinweis terminId={r.termin_id} summe={r.summe_brutto_cent} basis="/app" /> : null}
        {r.status === "entwurf" ? (
          <BelegEditor
            art="rechnung"
            kompakt
            korrektur={korrektur ?? undefined}
            id={r.id}
            daten={daten!}
            zuletzt={zuletzt}
            start={{ kunde_id: r.kunde_id, empfaenger: r.empfaenger as Record<string, string>, fahrzeug: r.fahrzeug ?? {}, positionen: r.positionen, leistungsdatum: r.leistungsdatum, hinweis: r.hinweis }}
          />
        ) : (
          <RechnungAnsicht r={r} basis="/app/rechnungen" pdfHref={`/admin/rechnungen/${r.id}/pdf`} bezuege={bezuege} erinnerung={erinnerung} />
        )}
        {wa ? <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "rechnung", r.id, wa.vorlage)} className="knopf knopf-rahmen mt-4 w-full">{wa.vorlage === "rechnung_erinnerung" ? "Per WhatsApp erinnern" : "Per WhatsApp schicken"}</WhatsappKnopf> : null}
      </div>
      <div className="grid gap-2 p-2">
        {verlauf?.length ? (
          <Klappe id="verlauf" titel="Verlauf">
            <Verlauf eintraege={verlauf} />
          </Klappe>
        ) : null}
        {r.status === "entwurf" ? (
          <form action={entwurfLoeschen.bind(null, r.id, "/app/rechnungen")} className="px-2">
            <HerkunftFeld />
            <Absenden className="min-h-11 text-sm text-grau underline">Entwurf löschen</Absenden>
          </form>
        ) : null}
      </div>
    </>
  );
}
