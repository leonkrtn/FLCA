import Link from "@/components/ort-link";
import { fehlendeAngaben } from "@/lib/fahrzeug-daten";
import { zurueckgestelltAm } from "@/lib/fahrzeugakte/daten";
import { weich } from "@/lib/fehler";
import { db } from "@/lib/supabase/admin";

/**
 * Hinweis am Termin, wenn am Fahrzeug Angaben aus dem Fahrzeugschein fehlen (Wunsch des Betreibers: beim nächsten
 * Termin abschreiben, nichts sperren). Lädt selbst, weil die Termindaten nur Kennzeichen und Modell enthalten.
 * Ohne Migration (Spalte motorcode fehlt) erscheint nichts.
 */
export async function FahrzeugHinweis({ fahrzeugId, kundeId, className = "" }: { fahrzeugId: string | null | undefined; kundeId?: string | null; className?: string }) {
  if (!fahrzeugId) return null;
  const f = await weich(
    async () => (await db().from("fahrzeuge").select("fin, hsn, tsn, motorcode, schein_pfad").eq("id", fahrzeugId).maybeSingle()).data,
    null,
    "Fahrzeughinweis am Termin",
  );
  if (!f) return null;
  const fehlt = fehlendeAngaben(f);
  if (!fehlt.length) return null;
  return (
    <p className={`bg-kreide px-3 py-2 text-sm ${className}`}>
      Fahrzeugdaten fehlen: {fehlt.join(", ")}. Bitte bei der Annahme vom Fahrzeugschein abschreiben
      {f.schein_pfad ? " (der Kunde hat ihn schon hochgeladen)" : ""}.
      {kundeId ? (
        <>
          {" "}
          <Link href={`/admin/fahrzeuge/${fahrzeugId}?${f.schein_pfad ? "schein=1" : "bearbeiten=1#fahrzeugdaten"}`} className="underline">
            {f.schein_pfad ? "Vom Schein nachtragen" : "Eintragen"}
          </Link>
        </>
      ) : null}
    </p>
  );
}

/** Arbeiten, die der Kunde beim letzten Mal zurückgestellt hat: am neuen Termin gleich mit ansprechen. */
export async function ZurueckgestelltHinweis({ fahrzeugId, terminId, akte = false, className = "" }: { fahrzeugId: string | null | undefined; terminId: string; akte?: boolean; className?: string }) {
  if (!fahrzeugId) return null;
  const liste = await weich(zurueckgestelltAm(fahrzeugId, terminId), [], "Zurückgestellte Arbeiten am Termin");
  if (!liste.length) return null;
  return (
    <p className={`bg-kreide px-3 py-2 text-sm ${className}`}>
      Beim letzten Besuch zurückgestellt: {liste.map((z) => z.titel).join(", ")}.
      {akte ? (
        <>
          {" "}
          <Link href={`/admin/fahrzeuge/${fahrzeugId}`} className="underline">
            Zur Fahrzeugakte
          </Link>
        </>
      ) : null}
    </p>
  );
}
