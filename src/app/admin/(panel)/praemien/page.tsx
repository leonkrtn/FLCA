import Link from "@/components/ort-link";
import { OffenePraemie } from "@/components/admin/einloesung-knoepfe";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Auswahl, Feld, Kopf, Leer, Schalter } from "@/components/admin/ui";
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
      <Kopf
        titel="Prämien"
        unter={
          <>
            Kunden mit Konto sammeln {e.treue.punkteJeEuro === 1 ? "einen Punkt" : `${e.treue.punkteJeEuro} Punkte`} je bezahltem Euro und lösen sie hier ein.
            {e.treue.aktiv ? null : " Das Treueprogramm ist gerade aus."} Einstellungen unter{" "}
            <Link href="/admin/einstellungen?bereich=kundenkonto" className="underline">
              Kundenkonto und Treue
            </Link>
            .
          </>
        }
      />

      <Abschnitt titel={`Eingelöst, noch nicht ausgegeben${offen.length ? ` (${offen.length})` : ""}`} className="mb-8">
        {offen.length ? (
          <ul className="-mx-4 divide-y divide-linie md:-mx-6">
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

      <Abschnitt titel="Angebotene Prämien" className="mb-8">
        {praemien.length ? (
          <ul className="grid gap-6">
            {praemien.map((p) => (
              <li key={p.id} className="border-b border-linie pb-6 last:border-0 last:pb-0">
                <Formular aktion={praemieSpeichern.bind(null, p.id)} className="grid gap-4">
                  {felder(p)}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <Schalter label="Im Konto anbieten" name="aktiv" an={p.aktiv} zeile />
                    <Senden vorab="Gespeichert">Speichern</Senden>
                  </div>
                </Formular>
                <Formular aktion={praemieLoeschen.bind(null, p.id)} bestaetigen={`„${p.name}“ löschen? Schon eingelöste Codes bleiben gültig.`} className="mt-2">
                  <Senden art="rahmen" klein>
                    Löschen
                  </Senden>
                </Formular>
              </li>
            ))}
          </ul>
        ) : (
          <Leer>Noch keine Prämien. Legen Sie unten die erste an, z. B. 500 Punkte für eine Innenreinigung.</Leer>
        )}
      </Abschnitt>

      <Abschnitt titel="Neue Prämie">
        <Formular aktion={praemieSpeichern.bind(null, null)} zuruecksetzen className="grid gap-4">
          {felder()}
          <Senden className="justify-self-start">Anlegen</Senden>
        </Formular>
      </Abschnitt>
    </>
  );
}
