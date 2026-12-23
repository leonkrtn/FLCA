import { Leer } from "@/components/admin/ui";
import Link from "@/components/ort-link";
import { NotizZeile } from "@/components/admin/notizen";
import { TaktStatus } from "@/components/admin/takt-status";
import { Inhalt, Karte, MobilKopf, MobilReiter } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { type NotizAnsicht, notizenLaden } from "@/lib/notizen";
import { jetztMs } from "@/lib/zeit";

export const metadata = { title: "Notizen" };

const ANSICHTEN: [NotizAnsicht, string][] = [
  ["offen", "Offen"],
  ["erinnerungen", "Erinnerungen"],
  ["erledigt", "Erledigt"],
];

export default async function AppNotizen({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const b = await benutzerMitRecht("notizen");
  const { ansicht: roh } = await searchParams;
  const ansicht = ANSICHTEN.some(([k]) => k === roh) ? (roh as NotizAnsicht) : "offen";
  const liste = await notizenLaden(b, { ansicht, limit: 100 });
  const jetzt = jetztMs();
  return (
    <>
      <MobilKopf
        titel="Notizen"
        zurueck="/app/mehr"
      />
      <Inhalt>
        <div className="grid gap-2">
          <Link href="/app/notizen/neu" className="knopf knopf-rot">Neue Notiz</Link>
          <MobilReiter aktiv={`/app/notizen?ansicht=${ansicht}`} eintraege={ANSICHTEN.map(([k, t]) => ({ href: `/app/notizen?ansicht=${k}`, text: t }))} />
          <TaktStatus knapp />
        </div>
        {liste.length ? (
          <ul className="liste">
            {liste.map((n) => (
              <li key={n.id}>
                <NotizZeile n={n} href={`/app/notizen/${n.id}`} jetzt={jetzt} />
              </li>
            ))}
          </ul>
        ) : (
          <Karte>
            <Leer>{ansicht === "erledigt" ? "Noch nichts erledigt." : "Keine offenen Notizen."}</Leer>
          </Karte>
        )}
      </Inhalt>
    </>
  );
}
