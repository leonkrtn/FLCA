import { notFound, redirect } from "next/navigation";
import { BelegEditor } from "@/components/admin/beleg-editor";
import { Feld, Textfeld } from "@/components/admin/ui";
import type { Ort } from "@/lib/aktionen/belege";
import { auftragLaden } from "@/lib/auftrag";
import { benutzerMitRecht } from "@/lib/auth";
import { markeUndModell } from "@/lib/kunden";
import { editorDaten } from "@/lib/rechnung/editor-daten";
import { zusatzFotos, zusatzLaden } from "@/lib/zusatz/daten";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Daten der Seite „Zusatzarbeit bearbeiten“, für Verwaltung und Handy-App gleich. Nur Entwürfe lassen sich ändern. */
export async function zusatzSeite(terminId: string, zusatzId: string, ort: Ort) {
  await benutzerMitRecht("termine");
  if (!UUID.test(terminId) || !UUID.test(zusatzId)) notFound();
  const [t, z] = await Promise.all([auftragLaden(terminId), zusatzLaden(zusatzId)]);
  if (!t || !z || z.termin_id !== t.id) notFound();
  if (z.status !== "entwurf") redirect(`/${ort}/termine/${t.id}#zusatz`);
  const fahrzeug = { kennzeichen: t.fahrzeug?.kennzeichen, ...(t.fahrzeugVoll ? markeUndModell(t.fahrzeugVoll) : {}), km: t.km_stand };
  const [fotos, daten] = await Promise.all([zusatzFotos(t.id), editorDaten(fahrzeug)]);
  return {
    t,
    unter: [t.auftrag_nummer, t.kunde?.name, t.fahrzeug?.kennzeichen].filter(Boolean).join(" · "),
    editor: (
      <BelegEditor art="zusatz" id={z.id} kompakt={ort === "app"} daten={daten} zuletzt={[]} start={{ kunde_id: t.kunde?.id ?? null, empfaenger: {}, fahrzeug, positionen: z.positionen, hinweis: "" }}>
        <section className="grid gap-4">
          <Feld label="Was soll gemacht werden?" name="titel" wert={z.titel} required maxLength={120} hilfe="Das liest der Kunde als Überschrift, z. B. „Bremsscheiben hinten erneuern“" />
          <Textfeld label="Warum ist das nötig? (für den Kunden)" name="beschreibung" wert={z.beschreibung} zeilen={3} />
          {fotos.length ? (
            <fieldset>
              <legend className="label">Fotos für den Kunden</legend>
              <div className="flex flex-wrap gap-2">
                {fotos.map((f, i) => (
                  <label key={f.id} className="relative block size-24 cursor-pointer overflow-hidden rounded-md bg-boden has-checked:outline-3 has-checked:outline-tinte has-focus-visible:outline-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signierter Link aus dem privaten Speicher */}
                    <img src={f.url} alt={`Foto ${i + 1}`} className="size-full object-cover" />
                    <input type="checkbox" name="foto" value={f.id} defaultChecked={f.zusatz_id === z.id} className="absolute left-1.5 top-1.5 size-5 accent-tinte" />
                  </label>
                ))}
              </div>
              <p className="mt-1 text-sm text-grau">Der Kunde sieht nur, was hier angehakt ist.</p>
            </fieldset>
          ) : (
            <p className="text-sm text-grau">Zu diesem Auftrag gibt es noch keine Fotos. Sie kommen aus der Team-App oder der Werkstatt-App.</p>
          )}
        </section>
      </BelegEditor>
    ),
  };
}
