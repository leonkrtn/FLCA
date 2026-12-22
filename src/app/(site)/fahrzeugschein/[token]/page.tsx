import type { Metadata } from "next";
import { ScheinLinkFormular } from "@/components/site/schein-link";
import { vollstaendig } from "@/lib/fahrzeug-daten";
import { db } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fahrzeugschein hochladen", robots: { index: false, follow: false } };

/**
 * Link aus der Mail „Fahrzeugschein anfordern“ (nur per Knopf im Büro verschickt). Ohne Anmeldung,
 * das Kennzeichen steht trotzdem ganz da (Wunsch des Betreibers): Der Link hat einen langen Zufallsschlüssel, geht nur
 * an den Halter und gilt bis zum Hochladen, und die Mail nennt das Kennzeichen ohnehin. Mehr vom Fahrzeug steht hier nicht.
 */
export default async function ScheinLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: f } = /^[0-9a-f]{64}$/.test(token) ? await db().from("fahrzeuge").select("kennzeichen, fin, hsn, tsn, motorcode").eq("schein_token", token).maybeSingle() : { data: null };
  return (
    <div className="rand pb-24 pt-8 *:max-w-2xl md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Ihr Fahrzeug</p>
      <h1 className="schmal mb-4 text-4xl md:text-5xl">Fahrzeugschein hochladen</h1>
      {f && vollstaendig(f) ? (
        <p className="text-lg">
          Für Ihr Fahrzeug <span className="zahlen whitespace-nowrap">{f.kennzeichen}</span> liegen uns inzwischen alle Angaben vor. Sie müssen nichts mehr hochladen, vielen Dank!
        </p>
      ) : f ? (
        <>
          <p className="mb-8 text-lg">
            Für Ihr Fahrzeug <span className="zahlen whitespace-nowrap">{f.kennzeichen}</span> fehlen uns noch Angaben aus dem Fahrzeugschein. Ein Foto der Vorderseite reicht.
          </p>
          <ScheinLinkFormular token={token} />
        </>
      ) : (
        <p className="text-lg">Dieser Link ist nicht mehr gültig. Haben Sie uns den Fahrzeugschein schon geschickt, müssen Sie nichts weiter tun. Bei Fragen rufen Sie uns gern an.</p>
      )}
    </div>
  );
}
