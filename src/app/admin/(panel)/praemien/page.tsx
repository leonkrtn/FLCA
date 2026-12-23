import { Klappe } from "@/components/mobil/klappe";
import Link from "@/components/ort-link";
import { OffenePraemie } from "@/components/admin/einloesung-knoepfe";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Auswahl, Feld, Hinweis, Kopf, Leer, Marke, Schalter } from "@/components/admin/ui";
import { praemieLoeschen, praemieSpeichern } from "@/lib/aktionen/praemien";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { db } from "@/lib/supabase/admin";
import { alleOffenenEinloesungen, type Praemie, praemienLaden } from "@/lib/treue/daten";

export const metadata = { title: "Prämien" };

/**
 * Prämien des Treueprogramms: was Kunden im Konto gegen Punkte bekommen. Darunter die eingelösten, noch nicht
 * ausgegebenen Prämien mit ihrem Code.
 */
export default async function PraemienSeite() {
  await benutzerMitRecht("kunden");
  const [e, praemien, offen, { data: leistungen }] = await Promise.all([
    einstellungen(),
    praemienLaden(false),
    alleOffenenEinloesungen(),
    db().from("leistungen").select("id, name").eq("sichtbar", true).order("sortierung"),
  ]);
  const optionen = ((leistungen ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name] as [string, string]);

  const felder = (p?: Praemie) => (
    <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_8rem_minmax(0,2fr)_6rem]">
      <Feld label="Name" name="name" wert={p?.name} required placeholder="z. B. Gratis Scheibenwäsche" />
      <Feld label="Punkte" name="punkte" typ="number" min={1} step={1} wert={p?.punkte} required className="tabular-nums" />
      <Auswahl label="Leistung (optional)" name="leistung_id" wert={p?.leistung_id} optionen={optionen} leer="keine" />
      <Feld label="Reihenfolge" name="sortierung" typ="number" step={1} wert={p?.sortierung ?? 0} />
      <Feld label="Beschreibung" name="beschreibung" wert={p?.beschreibung} className="md:col-span-4" placeholder="Was genau, z. B. Innen und außen, nur bei einem Termin" />
    </div>
  );

  return (
    <>
      <Kopf titel="Prämien">
        <Link href="/admin/einstellungen?bereich=kundenkonto" className="knopf knopf-rahmen">Einstellen</Link>
      </Kopf>

      {e.treue.aktiv ? null : <Hinweis className="mb-6">Das Treueprogramm ist gerade aus.</Hinweis>}
      <Abschnitt titel="Noch auszugeben" anzahl={offen.length || undefined}>
        {offen.length ? (
          <ul className="divide-y divide-linie">
            {offen.map((x) => (
              <OffenePraemie
                key={x.id}
                e={x}
                kunde={
                  x.kunde ? (
                    <Link href={`/admin/kunden/${x.kunde.id}`} className="underline" data-nutzung="Kunde der Prämie">
                      {x.kunde.name || "Kunde"}
                    </Link>
                  ) : (
                    "Kunde gelöscht"
                  )
                }
              />
            ))}
          </ul>
        ) : (
          <Leer>Keine offenen Prämien.</Leer>
        )}
      </Abschnitt>

      <Abschnitt titel="Angebotene Prämien" anzahl={praemien.length || undefined} flach={praemien.length > 0}>
        {praemien.length ? (
          <div className="liste">
            {praemien.map((p) => (
              <Klappe key={p.id} id={`praemie-${p.id}`} titel={p.name} text={`${p.punkte} Punkte`} stand={p.aktiv ? undefined : <Marke ton="hell">nicht im Konto</Marke>}>
                <Formular aktion={praemieSpeichern.bind(null, p.id)} className="grid gap-4">
                  {felder(p)}
                  <Schalter label="Im Konto anbieten" name="aktiv" an={p.aktiv} zeile />
                  <Senden vorab="Gespeichert">Speichern</Senden>
                </Formular>
                <Formular aktion={praemieLoeschen.bind(null, p.id)} bestaetigen={`„${p.name}“ löschen? Schon eingelöste Codes bleiben gültig.`} className="mt-2 grid">
                  <Senden art="gefahr">Löschen</Senden>
                </Formular>
              </Klappe>
            ))}
          </div>
        ) : (
          <Leer>Noch keine Prämien. Legen Sie unten die erste an, z. B. 500 Punkte für eine Innenreinigung.</Leer>
        )}
      </Abschnitt>

      <Abschnitt titel="Neue Prämie">
        <Formular aktion={praemieSpeichern.bind(null, null)} zuruecksetzen className="grid gap-4">
          {felder()}
          <Senden art="rot" className="md:justify-self-start">Anlegen</Senden>
        </Formular>
      </Abschnitt>
    </>
  );
}
