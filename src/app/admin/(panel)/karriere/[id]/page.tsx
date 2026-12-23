import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Angaben, Auswahl, Kopf, Textfeld } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { bewerbungSpeichern } from "@/lib/aktionen/karriere";
import { benutzerMitRecht } from "@/lib/auth";
import { datumZeit, telHref } from "@/lib/format";
import { db } from "@/lib/supabase/admin";

export default async function Bewerbung({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("karriere");
  const { id } = await params;
  const { data: b } = await db().from("bewerbungen").select("*").eq("id", id).maybeSingle();
  if (!b) notFound();
  return (
    <>
      <Kopf titel={b.name} zurueck={{ href: "/admin/karriere", text: "Karriere" }}>
        <a href={telHref(b.telefon)} className="knopf knopf-rot">Anrufen</a>
      </Kopf>
      <div className="grid gap-x-6 lg:grid-cols-2">
        <div>
          <Abschnitt titel="Angaben" flach>
            <Angaben
              zeilen={[
                ["Stelle", b.stelle],
                ["Eingegangen", datumZeit(b.erstellt_am)],
                ["Telefon", b.telefon],
                ["E-Mail", b.email || "–"],
                ["Lebenslauf", b.lebenslauf_pfad ? <DateiKnopf key="l" art="datei" href={`/admin/karriere/${b.id}/lebenslauf`} className="underline">{b.lebenslauf_name}</DateiKnopf> : "keiner"],
              ]}
            />
          </Abschnitt>
          <Abschnitt titel="Nachricht">
            <p className="whitespace-pre-line">{b.nachricht || "Keine Nachricht."}</p>
          </Abschnitt>
        </div>
        <Abschnitt titel="Bearbeitung">
          <Formular aktion={bewerbungSpeichern.bind(null, b.id)} className="grid gap-4">
            <Auswahl label="Status" name="status" wert={b.status} optionen={[["neu", "Neu"], ["in_pruefung", "In Prüfung"], ["gespraech", "Gespräch vereinbart"], ["zusage", "Zusage"], ["absage", "Absage"]]} />
            <Textfeld label="Notiz" name="notiz" wert={b.notiz} zeilen={5} />
            <div><Senden vorab="Gespeichert">Speichern</Senden></div>
          </Formular>
        </Abschnitt>
      </div>
    </>
  );
}
