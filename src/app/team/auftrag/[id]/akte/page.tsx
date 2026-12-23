import { notFound } from "next/navigation";
import { Historie, KmVerlauf } from "@/components/admin/fahrzeugakte";
import { Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Gruppe, Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { akteZumAuftrag } from "@/lib/fahrzeugakte/team";
import { datum } from "@/lib/format";

export const metadata = { title: "Fahrzeugakte" };

/** Fahrzeugakte für die Werkstatt: dieselbe Historie wie im Büro, ohne Preise und Belege. */
export default async function TeamFahrzeugakte({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await akteZumAuftrag(id);
  if (!a) notFound();
  return (
    <>
      <MobilKopf titel={a.fahrzeug.kennzeichen} zurueck={`/team/auftrag/${id}`} />
      <Inhalt>
        {a.maengel.length ? (
          <Gruppe titel="Festgestellte Mängel">
            <Karte>
              <ul className="divide-y divide-linie">
                {a.maengel.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      {m.text}
                      <span className="zahlen block text-sm text-grau">{datum(m.tag)}</span>
                    </span>
                    <Marke ton={m.offen ? "warnung" : m.stand === "behoben" ? "ok" : "hell"}>{m.stand}</Marke>
                  </li>
                ))}
              </ul>
            </Karte>
          </Gruppe>
        ) : null}
        <Gruppe titel="Reparaturen und Wartung">
          <Karte>
          <Historie eintraege={a.verlauf} fotos={a.fotos} links={false} />
        </Karte>
        </Gruppe>
        <Gruppe titel="Kilometerstand">
          <Karte>
          <KmVerlauf punkte={a.km} />
        </Karte>
        </Gruppe>
        {a.anstehend.length ? (
          <Gruppe titel="Steht an">
            <Karte>
              <ul className="space-y-1">
                {a.anstehend.map((x) => (
                  <li key={x.text} className={x.faellig ? "font-semibold text-rot" : ""}>{x.text}</li>
                ))}
              </ul>
            </Karte>
          </Gruppe>
        ) : null}
        <DateiKnopf art="datei" href={`/team/auftrag/${id}/akte/pdf`} className="knopf knopf-rahmen">Historie als PDF</DateiKnopf>
      </Inhalt>
    </>
  );
}
