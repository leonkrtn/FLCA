import { Marke } from "@/components/admin/ui";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { KorrekturHinweis, RechnungAnsicht } from "@/components/admin/rechnung-ansicht";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KostengrenzeHinweis } from "@/components/admin/kostengrenze-hinweis";
import { Senden } from "@/components/admin/formular";
import { Verlauf } from "@/components/admin/verlauf";
import { Aktionen } from "@/components/mobil/aktionen";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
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
      <MobilKopf titel={r.storno_zu ? `Stornorechnung ${r.nummer}` : r.nummer ? r.nummer : korrektur ? `Korrektur zu ${korrektur.original}` : "Entwurf"} aktion={r.status === "entwurf" ? <Aktionen mehr={
              <form action={entwurfLoeschen.bind(null, r.id, "/app/rechnungen")}>
                <HerkunftFeld />
                <Senden art="gefahr">Entwurf löschen</Senden>
              </form>
        } /> : <Marke ton={r.status === "bezahlt" ? "ok" : r.status === "gestellt" ? "warnung" : "hell"}>{r.storno_zu ? stornoStand(r) : RECHNUNG_STATUS[r.status]}</Marke>} zurueck={r.termin_id ? `/app/termine/${r.termin_id}` : "/app/rechnungen"} />
      <div className="px-4 pb-2 pt-4 md:px-8">
        {r.status !== "entwurf" || r.termin_id ? <Aktionen
          mehr={r.status === "entwurf" ? null : <DateiKnopf art="datei" href={`/admin/rechnungen/${r.id}/xml`} className="knopf">E-Rechnung (XML)</DateiKnopf>}
        >
          {r.status === "entwurf" ? null : <DateiKnopf art="datei" href={`/admin/rechnungen/${r.id}/pdf`} className="knopf knopf-rahmen">PDF öffnen</DateiKnopf>}
          {r.termin_id ? <Link href={`/app/termine/${r.termin_id}`} className="knopf knopf-rahmen">Zum Termin</Link> : null}
        </Aktionen> : null}
        {r.status !== "entwurf" || r.termin_id ? <div className="h-4" /> : null}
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
          <RechnungAnsicht
            r={r}
            basis="/app/rechnungen"
            bezuege={bezuege}
            erinnerung={erinnerung}
            whatsapp={wa ? <WhatsappKnopf href={wa.href} ohneEinwilligung={wa.ohneEinwilligung} vermerken={whatsappVermerken.bind(null, "rechnung", r.id, wa.vorlage)} className="knopf knopf-rahmen">{wa.vorlage === "rechnung_erinnerung" ? "Per WhatsApp erinnern" : "Per WhatsApp schicken"}</WhatsappKnopf> : null}
            verlauf={verlauf?.length ? <Verlauf eintraege={verlauf} /> : null}
          />
        )}
      </div>
    </>
  );
}
