import type { Metadata } from "next";
import { ScheinLinkFormular } from "@/components/site/schein-link";
import { db } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fahrzeugschein hochladen", robots: { index: false, follow: false } };

/**
 * Link aus der Mail „Fahrzeugschein anfordern“ (nur per Knopf im Büro verschickt). Ohne Anmeldung, deshalb
 * zeigt die Seite vom Fahrzeug nur das Kennzeichen verdeckt (Fehlerbuch: ohne Anmeldung nur verdeckt).
 */
export default async function ScheinLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: f } = /^[0-9a-f]{64}$/.test(token) ? await db().from("fahrzeuge").select("kennzeichen").eq("schein_token", token).maybeSingle() : { data: null };
  const kz = String(f?.kennzeichen ?? "");
  const verdeckt = kz ? `${kz.slice(0, 3)}${kz.slice(3).replace(/[A-Z0-9ÄÖÜ]/gi, "•")}` : "";
  return (
    <div className="rand pb-24 pt-8 *:max-w-2xl md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Ihr Fahrzeug</p>
      <h1 className="schmal mb-4 text-4xl md:text-5xl">Fahrzeugschein hochladen</h1>
      {f ? (
        <>
          <p className="mb-8 text-lg">
            Für Ihr Fahrzeug <span className="zahlen">{verdeckt}</span> fehlen uns noch Angaben aus dem Fahrzeugschein. Ein Foto der Vorderseite reicht.
          </p>
          <ScheinLinkFormular token={token} />
        </>
      ) : (
        <p className="text-lg">Dieser Link ist nicht mehr gültig. Vielleicht haben wir die Angaben schon übernommen. Bei Fragen rufen Sie uns gern an.</p>
      )}
    </div>
  );
}
