import Link from "@/components/ort-link";
import { Leer } from "@/components/admin/ui";
import { Inhalt, Karte, MobilKopf, Vorgang } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, euro, telHref } from "@/lib/format";
import { auftraegeOhneTermin } from "@/lib/termine";

export const metadata = { title: "Ohne Termin" };

/**
 * Werkstattaufträge, die auf ihren Termin warten (angenommene Kostenvoranschläge ohne Termin), die ältesten
 * zuerst. Eingeplant wird auf der Seite des Auftrags.
 */
export default async function OhneTermin() {
  await benutzerMitRecht("termine");
  const liste = await auftraegeOhneTermin();
  return (
    <>
      <MobilKopf titel="Ohne Termin" zurueck="/app" />
      <Inhalt>
        {liste.length ? (
          <div className="gleich-hoch gap-2">
            {liste.map((t) => (
              <Vorgang
                key={t.id}
                href={`/app/termine/${t.id}`}
                oben={`${t.auftrag_nummer ?? "Auftrag"}${t.auftrag_angelegt_am ? ` · seit ${datumKurzText(t.auftrag_angelegt_am)}` : ""}`}
                titel={t.leistung_name}
                unter={[t.kunde?.name, t.fahrzeug?.kennzeichen, t.fahrzeug?.marke_modell].filter(Boolean).join(" · ")}
                rechts={t.auftrag_summe_brutto_cent ? <span className="zahlen shrink-0 font-semibold">{euro(t.auftrag_summe_brutto_cent)}</span> : null}
              >
                <div className="aktionszeile">
                  <Link href={`/app/termine/${t.id}`} className="knopf knopf-rot">Einplanen</Link>
                  {t.kunde?.telefon ? <a href={telHref(t.kunde.telefon)} className="knopf knopf-rahmen">Anrufen</a> : null}
                </div>
              </Vorgang>
            ))}
          </div>
        ) : (
          <Karte>
            <Leer>Kein Auftrag wartet auf einen Termin.</Leer>
          </Karte>
        )}
      </Inhalt>
    </>
  );
}
