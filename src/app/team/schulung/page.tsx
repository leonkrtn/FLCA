import { Karte, MobilKopf } from "@/components/mobil/teile";
import { einstellungen } from "@/lib/einstellungen";
import { unterweisungenFuer } from "@/lib/geraete/daten";
import { SchulungSuche } from "@/components/mobil/schulung-suche";
import { benutzerMitRecht } from "@/lib/auth";
import { weich } from "@/lib/fehler";
import { schulungLaden, sichtbar } from "@/lib/schulung/daten";

export const metadata = { title: "Schulung" };

/** Schulung in der Team-App: veröffentlichte Lektionen nach Kategorien, mit Suche. Für alle mit Konto. */
export default async function TeamSchulung() {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  // Unterweisungen an Geräten gehören zur Schulung: Betriebsanweisung lesen und bestätigen
  const unterweisungen = module.geraete ? await weich(unterweisungenFuer(b.id), [], "Unterweisungen in der Schulung") : [];
  // Fehlt die Migration oder klemmt die Datenbank, steht eine leere Schulung da statt einer Fehlerseite
  const { kategorien, lektionen } = await weich(schulungLaden(), { kategorien: [], lektionen: [], unmigriert: true }, "Schulung in der Team-App");
  const liste = lektionen.filter(sichtbar).map((l) => ({
    id: l.id,
    kategorie_id: l.kategorie_id,
    titel: l.titel,
    kurz: l.kurz,
    inhalt: l.inhalt,
    schlagwoerter: l.schlagwoerter,
    werkzeug: l.werkzeug,
    dauer_min: l.dauer_min,
    video: Boolean(l.video_url),
  }));
  return (
    <>
      <MobilKopf titel="Schulung" unter="Anleitungen und Videos" zurueck="/team/mehr" />
      {unterweisungen.length ? (
        <div className="grid gap-2 p-2">
          <h2 className="px-2 pt-2 font-semibold">Unterweisungen an Geräten</h2>
          {unterweisungen.map((u) => (
            <Karte key={u.geraet.id} href={`/team/geraete/${u.geraet.id}#unterweisung`} className="border-l-4 border-kreide">
              <span className="block font-semibold">{u.geraet.name}</span>
              <span className="block text-sm text-grau">Betriebsanweisung lesen und bestätigen</span>
            </Karte>
          ))}
        </div>
      ) : null}
      <SchulungSuche kategorien={kategorien.map((k) => ({ id: k.id, name: k.name }))} lektionen={liste} />
    </>
  );
}
