import "server-only";
import { db } from "../supabase/admin";
import { berlin, berlinDatum } from "../zeit";
import { type KvZeile, monateBis, monatsGrenzen, type RechnungZeile, type TerminZeile } from "./regeln";

/** So viele Monate zeigt die Tabelle (der gewählte und die davor). */
export const MONATE = 12;

const SEITE = 1000;

/** Alle Zeilen einer Abfrage, in Seiten zu 1000 (mehr gibt Supabase je Abfrage nicht heraus). */
async function alle<T>(abfrage: (von: number, bis: number) => PromiseLike<{ data: unknown[] | null }>): Promise<T[]> {
  const zeilen: T[] = [];
  for (let ab = 0; ; ab += SEITE) {
    const { data } = await abfrage(ab, ab + SEITE - 1);
    zeilen.push(...((data ?? []) as T[]));
    if (!data || data.length < SEITE) return zeilen;
  }
}

const RECHNUNG = "status, storno_zu, rechnungsdatum, faellig_am, summe_netto_cent, summe_brutto_cent, bereits_bezahlt_cent";

/** Grundlage der Kennzahlen bis einschließlich `monat`: Rechnungen, offene Posten, Termine, Kostenvoranschläge. */
export async function kennzahlenLaden(monat: string): Promise<{ rechnungen: RechnungZeile[]; offen: RechnungZeile[]; termine: TerminZeile[]; kvs: KvZeile[] }> {
  const start = `${monateBis(monat, MONATE)[0]}-01`;
  const ende = monatsGrenzen(monat).bis;
  const startIso = berlin(start).toISOString();
  const endeIso = berlin(ende).toISOString();
  const [rechnungen, offen, termine, kvs] = await Promise.all([
    alle<RechnungZeile>((von, bis) => db().from("rechnungen").select(RECHNUNG).neq("status", "entwurf").gte("rechnungsdatum", start).lt("rechnungsdatum", ende).order("id").range(von, bis)),
    alle<RechnungZeile>((von, bis) => db().from("rechnungen").select(RECHNUNG).eq("status", "gestellt").order("id").range(von, bis)),
    // Angelegt (für die Anfragen) oder stattgefunden (für Auslastung und Ausfälle) im Zeitraum
    alle<{ status: string; quelle: string; beginn: string | null; ende: string | null; erstellt_am: string; bestaetigt_am: string | null }>((von, bis) =>
      db()
        .from("termine")
        .select("status, quelle, beginn, ende, erstellt_am, bestaetigt_am")
        .or(`and(erstellt_am.gte.${startIso},erstellt_am.lt.${endeIso}),and(beginn.gte.${startIso},beginn.lt.${endeIso})`)
        .order("id")
        .range(von, bis),
    ),
    alle<{ status: string; abgeschlossen_am: string | null }>((von, bis) =>
      db().from("kostenvoranschlaege").select("status, abgeschlossen_am").gte("abgeschlossen_am", startIso).lt("abgeschlossen_am", endeIso).order("id").range(von, bis),
    ),
  ]);
  return {
    rechnungen,
    offen,
    termine: termine.map((t) => ({
      status: t.status,
      quelle: t.quelle,
      angelegt: berlinDatum(new Date(t.erstellt_am)),
      tag: t.beginn ? berlinDatum(new Date(t.beginn)) : null,
      minuten: t.beginn && t.ende ? Math.max(0, Math.round((new Date(t.ende).getTime() - new Date(t.beginn).getTime()) / 60000)) : 0,
      bestaetigt: Boolean(t.bestaetigt_am) || ["bestaetigt", "erledigt", "nicht_erschienen"].includes(t.status),
    })),
    kvs: kvs.map((k) => ({ status: k.status, abgeschlossen: k.abgeschlossen_am ? berlinDatum(new Date(k.abgeschlossen_am)) : null })),
  };
}
