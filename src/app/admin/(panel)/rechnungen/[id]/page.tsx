import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { notFound } from "next/navigation";
import { Senden } from "@/components/admin/formular";
import { KorrekturHinweis, RechnungAnsicht } from "@/components/admin/rechnung-ansicht";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { KostengrenzeHinweis } from "@/components/admin/kostengrenze-hinweis";
import { Kopf, Marke } from "@/components/admin/ui";
import { Verlauf } from "@/components/admin/verlauf";
import { entwurfLoeschen } from "@/lib/aktionen/rechnungen";
import { benutzerMitRecht } from "@/lib/auth";
import { editorDaten } from "@/lib/rechnung/editor-daten";
import { stornoStand } from "@/lib/rechnung/korrektur";
import { bezuegeLaden, erinnerungStand, korrekturStand, RECHNUNG_STATUS, rechnungLaden } from "@/lib/rechnung/rechnungen";
import { kundenSuchen } from "@/lib/kunden";
import { db } from "@/lib/supabase/admin";

export default async function RechnungSeite({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  const r = await rechnungLaden(id);
  if (!r) notFound();
  const [daten, zuletzt, { data: verlauf }, bezuege, korrektur, erinnerung] = await Promise.all([
    r.status === "entwurf" ? editorDaten(r.fahrzeug) : null,
    r.status === "entwurf" ? kundenSuchen("", 6) : [],
    db().from("verlauf").select("text, erstellt_am").eq("bezug_typ", "rechnung").eq("bezug_id", id).order("erstellt_am", { ascending: false }),
    bezuegeLaden(r),
    r.status === "entwurf" ? korrekturStand(r) : null,
    erinnerungStand(r),
  ]);
  return (
    <>
      <Kopf
        titel={r.storno_zu ? `Stornorechnung ${r.nummer}` : r.nummer ? `Rechnung ${r.nummer}` : korrektur ? `Korrektur zu ${korrektur.original}` : "Rechnungsentwurf"} marke={<Marke ton={r.status === "bezahlt" ? "ok" : r.status === "gestellt" ? "warnung" : "hell"}>{r.storno_zu ? stornoStand(r) : RECHNUNG_STATUS[r.status]}</Marke>}
        zurueck={{ href: "/admin/rechnungen", text: "Rechnungen" }}
        mehr={
          r.status === "entwurf" ? (
            <form action={entwurfLoeschen.bind(null, r.id, "/admin/rechnungen")}>
              <Senden art="gefahr">Entwurf löschen</Senden>
            </form>
          ) : (
            <DateiKnopf art="datei" href={`/admin/rechnungen/${r.id}/xml`} className="knopf">E-Rechnung (XML)</DateiKnopf>
          )
        }
      >
        {r.status === "entwurf" ? null : <DateiKnopf art="datei" href={`/admin/rechnungen/${r.id}/pdf`} className="knopf knopf-rahmen">PDF öffnen</DateiKnopf>}
      </Kopf>
      {korrektur ? <KorrekturHinweis k={korrektur} basis="/admin/rechnungen" /> : null}
      {r.status === "entwurf" && r.termin_id ? <KostengrenzeHinweis terminId={r.termin_id} summe={r.summe_brutto_cent} basis="/admin" /> : null}
      {r.status === "entwurf" ? (
        <BelegEditor
          art="rechnung"
          korrektur={korrektur ?? undefined}
          id={r.id}
          daten={daten!}
          zuletzt={zuletzt}
          start={{
            kunde_id: r.kunde_id,
            empfaenger: r.empfaenger as Record<string, string>,
            fahrzeug: r.fahrzeug ?? {},
            positionen: r.positionen,
            leistungsdatum: r.leistungsdatum,
            hinweis: r.hinweis,
          }}
        />
      ) : (
        <RechnungAnsicht r={r} basis="/admin/rechnungen" bezuege={bezuege} erinnerung={erinnerung} verlauf={verlauf?.length ? <Verlauf eintraege={verlauf} /> : null} />
      )}
    </>
  );
}
