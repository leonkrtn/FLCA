import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { Leer, Marke } from "@/components/admin/ui";
import { SuchKnopf } from "@/components/mobil/app-suche";
import { Gruppe, Inhalt, Karte, MobilKopf, Vorgang, Zeile } from "@/components/mobil/teile";
import { bestaetigenAktion } from "@/lib/aktionen/termine";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, telHref, zeit } from "@/lib/format";
import { db } from "@/lib/supabase/admin";
import { auftraegeOhneTermin, type GeplanterTermin, TERMIN_FELDER } from "@/lib/termine";
import Link from "@/components/ort-link";

export const metadata = { title: "Anfragen" };

/**
 * Was auf einen Termin wartet: Anfragen von Kunden, mit einem Tipp angenommen (ablehnen mit Nachricht geht auf der
 * Seite des Termins), und Aufträge, die noch keinen Termin haben.
 */
export default async function Anfragen() {
  await benutzerMitRecht("termine");
  const [{ data }, ohneTermin] = await Promise.all([db().from("termine").select(TERMIN_FELDER).eq("status", "angefragt").order("beginn"), auftraegeOhneTermin()]);
  // Anfragen haben immer eine Zeit.
  const liste = (data ?? []) as GeplanterTermin[];
  return (
    <>
      <MobilKopf titel="Anfragen" aktion={<SuchKnopf />} />
      <Inhalt>
        {liste.length ? (
          <div className="gleich-hoch gap-2">
            {/* Annehmen blendet die Anfrage sofort aus; bei einem Fehler (Zeit inzwischen belegt) steht sie mit Grund wieder da. */}
            {liste.map((t) => (
              <Ausblenden key={t.id}>
                <Vorgang
                  href={`/app/termine/${t.id}`}
                  oben={`${datumKurzText(t.beginn)} · ${zeit(t.beginn)} Uhr`}
                  titel={t.leistung_name}
                  unter={[t.kunde?.name, t.fahrzeug?.kennzeichen, t.fahrzeug?.marke_modell].filter(Boolean).join(" · ")}
                  text={t.notiz_kunde ? `„${t.notiz_kunde}“` : null}
                >
                  <div className="aktionszeile">
                    <Formular aktion={bestaetigenAktion.bind(null, t.id)} ausblenden>
                      <Senden art="rot" vorab="Angenommen">Annehmen</Senden>
                    </Formular>
                    {t.kunde?.telefon ? <a href={telHref(t.kunde.telefon)} className="knopf knopf-rahmen">Anrufen</a> : null}
                    <Link href={`/app/termine/${t.id}`} className="knopf knopf-rahmen">Öffnen</Link>
                  </div>
                </Vorgang>
              </Ausblenden>
            ))}
          </div>
        ) : (
          <Karte>
            <Leer>Keine offenen Anfragen.</Leer>
          </Karte>
        )}
        {ohneTermin.length ? (
          <Gruppe titel="Ohne Termin" anzahl={ohneTermin.length}>
            <ul className="liste">
              {ohneTermin.map((t) => (
                <Zeile key={t.id} href={`/app/termine/${t.id}`} titel={t.leistung_name} unter={[t.fahrzeug?.kennzeichen, t.kunde?.name].filter(Boolean).join(" · ")} rechts={<Marke ton="warnung">einplanen</Marke>} pfeil />
              ))}
            </ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
