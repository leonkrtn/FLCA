import "server-only";
import { einstellungen } from "../einstellungen";
import { pushSenden } from "../services/push";
import { db } from "../supabase/admin";
import { empfaenger, faelligLaden } from "./daten";
import type { Faelligkeit } from "./regeln";

/**
 * Erinnerungen der Geräteverwaltung (aus dem Takt, einmal am Tag): Prüfung, Wartung, Kündigungsfrist,
 * Garantie- und Vertragsende, Leasing, Software. Je Anlass zweimal höchstens: wenn er in die Vorlaufzeit kommt
 * und wenn er überfällig wird (`einmalig` mit Stufe im Schlüssel). Wer was bekommt: die zuständige Person des
 * Geräts und das Büro, ohne Zuständigen Inhaber und Büro. Je Empfängergruppe ein Push statt vieler.
 * Pflege steht in der Team-App, Unterweisungen in der Schulung: dafür kein Push.
 */
export async function geraeteErinnern(einmalig: (art: string, bezug: string) => Promise<boolean>): Promise<string> {
  const e = await einstellungen();
  if (!e.module.geraete) return "Modul aus";
  const f = await faelligLaden(false);
  if (f.unmigriert) return "nicht eingerichtet";
  const anlaesse = f.liste.filter((x) => x.stufe !== "spaeter" && x.art !== "unterweisung");
  if (!anlaesse.length) return "nichts fällig";
  const ids = [...new Set(anlaesse.map((x) => x.geraetId).filter((x): x is string => Boolean(x)))];
  const { data } = ids.length ? await db().from("geraete").select("id, zustaendig_id").in("id", ids) : { data: [] };
  const zustaendig = new Map((data ?? []).map((g) => [g.id as string, (g.zustaendig_id as string | null) ?? null]));
  const gruppen = new Map<string, { ziel: Awaited<ReturnType<typeof empfaenger>>; liste: Faelligkeit[] }>();
  for (const x of anlaesse) {
    if (!(await einmalig("geraet", `${x.schluessel}:${x.stufe}`))) continue;
    const ziel = await empfaenger(x.geraetId ? (zustaendig.get(x.geraetId) ?? null) : null);
    const schluessel = JSON.stringify(ziel);
    const g = gruppen.get(schluessel) ?? { ziel, liste: [] };
    g.liste.push(x);
    gruppen.set(schluessel, g);
  }
  let gesendet = 0;
  for (const { ziel, liste } of gruppen.values()) {
    const ueber = liste.filter((x) => x.stufe === "ueberfaellig").length;
    const pfad = liste.length === 1 && liste[0].geraetId ? `/geraete/${liste[0].geraetId}` : "/geraete";
    await pushSenden(ziel, {
      titel: liste.length === 1 ? liste[0].titel : `Geräte: ${liste.length} Fälligkeiten${ueber ? `, ${ueber} überfällig` : ""}`,
      text: liste.length === 1 ? `${liste[0].detail} · ${liste[0].stufe === "ueberfaellig" ? "überfällig seit" : "fällig am"} ${liste[0].datum.split("-").reverse().join(".")}` : liste.slice(0, 4).map((x) => `${x.titel} (${x.detail})`).join(", "),
      url: `/app${pfad}`,
      urlTeam: `/team${pfad}`,
      tag: "geraete-faellig",
      thema: "geraete",
    });
    gesendet += liste.length;
  }
  return `${gesendet} Erinnerungen`;
}
