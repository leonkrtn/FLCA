import { Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Feld, Kopf, Textfeld } from "@/components/admin/ui";
import { ablaufAnlegen } from "@/lib/aktionen/ablauf";
import { benutzerMitRecht } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Neuer Ablaufplan" };

/**
 * Ablaufplan ohne Termin, z. B. für Werkstattpflege oder interne Arbeiten. Pläne für einen Termin entstehen am
 * Termin selbst (Punkte aus den Leistungen des Termins).
 */
export default async function AblaufNeu() {
  await benutzerMitRecht("termine");
  const [{ data: team }, { data: leistungen }] = await Promise.all([
    db().from("profile").select("id, name").eq("aktiv", true).not("rolle", "is", null).order("name"),
    db().from("leistungen").select("id, name").eq("aktiv", true).eq("art", "leistung").order("name"),
  ]);
  return (
    <>
      <Kopf titel="Neuer Ablaufplan" zurueck={{ href: "/admin/ablaufplaene", text: "Ablaufpläne" }} unter="Ohne Termin. Für einen Auftrag den Plan am Termin anlegen, dort kommen die Punkte aus seinen Leistungen." />
      <Formular aktion={ablaufAnlegen} className="grid max-w-2xl gap-4 bg-weiss p-4 md:p-6">
        <Feld label="Titel" name="titel" required maxLength={160} placeholder="z. B. Hebebühnen prüfen, Lager aufräumen" />
        <Auswahl label="Mitarbeiter" name="zugewiesen_an" leer="noch niemand" optionen={((team ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name || "ohne Namen"])} />
        <Auswahl
          label="Punkte aus einer Leistung übernehmen"
          name="leistung"
          leer="keine Vorlage"
          optionen={((leistungen ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name])}
        />
        <Textfeld label="Weitere Punkte (eine Zeile je Punkt)" name="punkte" zeilen={6} />
        <Textfeld label="Hinweis für die Werkstatt" name="hinweis" zeilen={2} />
        <div>
          <Senden vorab="Angelegt">Anlegen</Senden>
        </div>
      </Formular>
    </>
  );
}
