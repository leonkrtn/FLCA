import { KATEGORIEN } from "@/lib/inhalte";
import { db } from "@/lib/supabase/admin";
import { istTerminLeistung, type Leistung } from "@/lib/termine";

/** Angaben über die eigene Person unter „Mehr“, in Team-App und Werkstatt-App gleich. */

/** Was die Werkstatt für mich eingetragen hat: nur lesen, ändern geht im Büro. */
export async function WasIchDarf({ profilId }: { profilId: string }) {
  const [{ data: p }, { data: l }, { data: sperren }] = await Promise.all([
    db().from("profile").select("nimmt_auftraege").eq("id", profilId).maybeSingle(),
    db().from("leistungen").select("id, name, kategorie, art, aktiv, sortierung").order("sortierung"),
    db().from("leistung_sperren").select("leistung_id").eq("profil_id", profilId),
  ]);
  const gesperrt = new Set((sperren ?? []).map((s) => s.leistung_id as string));
  const darf = ((l ?? []) as Leistung[]).filter((x) => istTerminLeistung(x) && !gesperrt.has(x.id));
  const kategorien = [...new Set(darf.map((x) => x.kategorie))];
  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">Was ich machen darf</h2>
      {p?.nimmt_auftraege ? (
        <>
          <p className="text-sm text-grau">Trägt die Werkstatt ein. Danach richtet sich, welche Aufträge du bekommst und übernehmen kannst.</p>
          {kategorien.map((k) => (
            <p key={k} className="text-sm">
              <span className="font-semibold">{KATEGORIEN[k] ?? k}:</span> {darf.filter((x) => x.kategorie === k).map((x) => x.name).join(", ")}
            </p>
          ))}
          {!darf.length ? <p className="text-sm text-grau">Noch keine Leistung freigegeben.</p> : null}
        </>
      ) : (
        <p className="text-sm text-grau">Du wirst nicht für Aufträge eingeplant.</p>
      )}
    </section>
  );
}

/** Art. 13 DSGVO, § 26 BDSG: Beschäftigte erfahren, was die App über sie speichert und wer es sieht. */
export function DatenschutzTeam() {
  return (
    <details className="grid gap-2">
      <summary className="cursor-pointer font-semibold">Datenschutz: Was die App über mich speichert</summary>
      <div className="mt-2 grid gap-2 text-sm">
        <p>Verantwortlich ist dein Arbeitgeber. Gespeichert wird nur, was für die Arbeit nötig ist (§ 26 BDSG):</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Name, Rolle, Zugang, Arbeitszeitplan, Urlaub und Abwesenheiten (bei Krankheit nur „krank“, nie ein Grund). Kollegen sehen davon nur, ob du da bist.</li>
          <li>Zeiterfassung (falls eingeschaltet): Beginn, Ende und Pausen. Das Gesetz verlangt die Aufzeichnung der Arbeitszeit.</li>
          <li>Prüft dein Betrieb beim Stempeln den Ort: einmal der Abstand zur Werkstatt, nie dein Standort. Stempelst du von weiter weg, bekommt der Inhaber eine Mitteilung mit Name, Abstand und Uhrzeit. Beim Ausstempeln steht das auch am Zeiteintrag, samt angepasster Uhrzeit.</li>
          <li>Zeit an Aufträgen, Befunde, Fotos und Teileanforderungen: für Rechnung und Nachweis gegenüber dem Kunden.</li>
          <li>Dein Postfach ist privat; das Firmenpostfach sehen alle, die dafür freigeschaltet sind.</li>
          <li>Geräte: wer ein Gerät gerade hat, wer eine Störung gemeldet oder eine Pflege erledigt hat und deine Unterweisungen (Nachweis für die Berufsgenossenschaft).</li>
          <li>Wie die Apps bedient werden (falls eingeschaltet): welche Seiten und Knöpfe, Ladezeiten und Fehlermeldungen, damit die App verbessert werden kann. Ohne Namen, nur unter einer Nummer mit deiner Rolle, ohne deine Eingaben; keine Leistungs- oder Verhaltenskontrolle. Gelöscht nach 90 Tagen.</li>
        </ul>
        <p>Zugriff haben Inhaber und Büro, Personalsachen (Konto, Zeiterfassung) nur der Inhaber. Gelöscht wird, wenn der Zweck entfällt und keine Aufbewahrungspflicht mehr besteht. Fragen, Auskunft oder Berichtigung: beim Inhaber.</p>
      </div>
    </details>
  );
}
