import { notFound } from "next/navigation";
import { Historie, KmVerlauf } from "@/components/admin/fahrzeugakte";
import { Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Karte, MobilKopf } from "@/components/mobil/teile";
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
      <MobilKopf titel={a.fahrzeug.kennzeichen} unter={a.fahrzeug.marke_modell || "Fahrzeugakte"} zurueck={`/team/auftrag/${id}`} />
      <div className="grid gap-2 p-2">
        {a.maengel.length ? (
          <>
            <h2 className="px-2 pt-2 font-semibold">Festgestellte Mängel</h2>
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
          </>
        ) : null}
        <h2 className="px-2 pt-2 font-semibold">Reparaturen und Wartung</h2>
        <Karte>
          <Historie eintraege={a.verlauf} fotos={a.fotos} links={false} />
        </Karte>
        <h2 className="px-2 pt-2 font-semibold">Kilometerstand</h2>
        <Karte>
          <KmVerlauf punkte={a.km} />
        </Karte>
        {a.anstehend.length ? (
          <>
            <h2 className="px-2 pt-2 font-semibold">Steht an</h2>
            <Karte>
              <ul className="space-y-1">
                {a.anstehend.map((x) => (
                  <li key={x.text} className={x.faellig ? "font-semibold text-rot" : ""}>{x.text}</li>
                ))}
              </ul>
            </Karte>
          </>
        ) : null}
        <DateiKnopf art="datei" href={`/team/auftrag/${id}/akte/pdf`} className="knopf knopf-rahmen mt-2">Historie als PDF</DateiKnopf>
      </div>
    </>
  );
}
