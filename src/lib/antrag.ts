import "server-only";
import { datum, datumKurzText, zeit } from "./format";
import { planPersonen, urlaubKonten } from "./mitarbeiter";
import { type PlanAbwesenheit, tagesLage, type TagesLage, urlaubstage } from "./planung";
import { db } from "./supabase/admin";
import { type GeplanterTermin, TERMIN_FELDER, umverteilungVorschau } from "./termine";
import { berlin, plusTage } from "./zeit";
import { stunden } from "./zeiterfassung";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Abw = PlanAbwesenheit & { id: string; profil_id: string; status: "beantragt" | "genehmigt" | "abgelehnt"; notiz: string; erstellt_am: string; entschieden_von: string | null };
type Profil = { id: string; name: string; email: string; rolle: string | null; aktiv: boolean; nimmt_auftraege: boolean };

export const zeitraumText = (a: Pick<PlanAbwesenheit, "von" | "bis" | "von_zeit" | "bis_zeit">) =>
  `${datum(a.von)}${a.bis !== a.von ? ` bis ${datum(a.bis)}` : ""}${a.von_zeit ? `, ${a.von_zeit.slice(0, 5)}–${a.bis_zeit?.slice(0, 5)} Uhr` : ""}`;
export const tageText = (n: number) => `${String(n).replace(".", ",")} ${n === 1 ? "Tag" : "Tage"}`;
export const vonBis = (t: Pick<GeplanterTermin, "beginn" | "ende">) => `${zeit(t.beginn)}–${zeit(t.ende)}`;

/**
 * Ein Antrag auf Urlaub oder frei mit allem, was man zum Entscheiden braucht: wer sonst fehlt, ob die Zeit der Übrigen
 * reicht, welche Aufträge anliegen und wer sie übernehmen könnte. Für die Verwaltung und die Werkstatt-App, damit
 * beide dieselben Hinweise geben. null: Den Antrag gibt es nicht (mehr).
 */
export async function antragLaden(id: string) {
  if (!UUID.test(id)) return null;
  const { data } = await db().from("abwesenheiten").select("id, profil_id, art, von, bis, von_zeit, bis_zeit, status, notiz, erstellt_am, entschieden_von").eq("id", id).maybeSingle();
  if (!data) return null;
  const a = data as Abw;

  const tage: string[] = [];
  for (let d = a.von; d <= a.bis; d = plusTage(d, 1)) tage.push(d);
  const jahr = a.von.slice(0, 4);
  const offen = a.status === "beantragt";
  const [{ data: profile }, { data: abwRoh }, { data: terminRoh }, plan, konten, vorschau] = await Promise.all([
    db().from("profile").select("id, name, email, rolle, aktiv, nimmt_auftraege").order("name"),
    db().from("abwesenheiten").select("id, profil_id, art, von, bis, von_zeit, bis_zeit, status").neq("status", "abgelehnt").neq("id", a.id).lte("von", a.bis).gte("bis", a.von).order("von"),
    db()
      .from("termine")
      .select(TERMIN_FELDER)
      .in("status", ["angefragt", "bestaetigt"])
      .gte("beginn", berlin(a.von).toISOString())
      .lt("beginn", berlin(plusTage(a.bis, 1)).toISOString())
      .order("beginn"),
    planPersonen(a.von, a.bis, false),
    a.art === "urlaub" ? urlaubKonten(jahr, [a.profil_id]) : Promise.resolve(null),
    offen ? umverteilungVorschau(a.profil_id, a) : Promise.resolve(null),
  ]);
  const personen = (profile ?? []) as Profil[];
  const name = (pid: string | null | undefined) => {
    const p = personen.find((x) => x.id === pid);
    return p?.name || p?.email || "?";
  };
  const wer = name(a.profil_id);
  const vorname = wer.split(" ")[0];
  const andere = (abwRoh ?? []) as Abw[];
  // Nach Zeitraum gefragt: Jeder Treffer hat eine Zeit.
  const termine = (terminRoh ?? []) as GeplanterTermin[];
  const eigene = termine.filter((t) => t.zugewiesen_an === a.profil_id);

  // Reihen: der Antragsteller, dann wer eingeplant wird, dann der Rest. Deaktivierte fehlen ohnehin.
  const zeilen = [...plan].sort(
    (x, y) => Number(y.id === a.profil_id) - Number(x.id === a.profil_id) || Number(Boolean(y.nimmtAuftraege)) - Number(Boolean(x.nimmtAuftraege)) || x.name.localeCompare(y.name, "de"),
  );
  const planbar = plan.filter((p) => p.nimmtAuftraege);
  const zeitTermine = termine.map((t) => ({ beginn: new Date(t.beginn), ende: new Date(t.ende) }));
  // Wer zusätzlich ganz fehlt, weil sein Antrag noch offen ist: als zweite Lage, falls beide genehmigt werden.
  const lage = new Map<string, { jetzt: TagesLage; mitAnderen: TagesLage | null }>(
    tage.map((d) => {
      const beantragt = andere.filter((x) => x.status === "beantragt" && !x.von_zeit && x.von <= d && x.bis >= d).map((x) => x.profil_id);
      return [d, { jetzt: tagesLage(d, planbar, zeitTermine, [a.profil_id]), mitAnderen: beantragt.length ? tagesLage(d, planbar, zeitTermine, [a.profil_id, ...beantragt]) : null }];
    }),
  );
  const antragsteller = plan.find((p) => p.id === a.profil_id);
  const arbeitstage = antragsteller ? urlaubstage(antragsteller, a) : null;
  const konto = konten?.get(a.profil_id);
  // Der Rest im Konto zählt den offenen Antrag schon mit; ist er entschieden, ist er unter „genehmigt“.
  const engeTage = tage.filter((d) => lage.get(d)!.jetzt.verplant > 0 && lage.get(d)!.jetzt.stufe !== "ok");
  const ohneVorschlag = vorschau?.aktiv ? vorschau.termine.filter((t) => !t.vorschlag).length : 0;
  const beantragtAm = (pid: string, d: string) => andere.some((x) => x.profil_id === pid && x.status === "beantragt" && x.von <= d && x.bis >= d);

  const hinweise = [
    ...engeTage.map((d) => {
      const l = lage.get(d)!.jetzt;
      return l.da === 0
        ? `${datumKurzText(d)}: Niemand sonst ist eingeplant, aber ${stunden(l.verplant)} Termine.`
        : `${datumKurzText(d)}: ${stunden(l.verplant)} Termine, die Übrigen haben ${stunden(l.verfuegbar)}${l.stufe === "zu_viel" ? " – reicht nicht." : " – knapp."}`;
    }),
    ...tage
      .filter((d) => lage.get(d)!.mitAnderen && lage.get(d)!.mitAnderen!.stufe !== "ok" && lage.get(d)!.jetzt.stufe === "ok" && lage.get(d)!.mitAnderen!.verplant > 0)
      .map((d) => `${datumKurzText(d)}: Werden auch die anderen offenen Anträge genehmigt, wird es ${lage.get(d)!.mitAnderen!.stufe === "zu_viel" ? "zu viel" : "knapp"}.`),
    ...(ohneVorschlag ? [`${ohneVorschlag} ${ohneVorschlag === 1 ? "Termin" : "Termine"} von ${vorname} ${ohneVorschlag === 1 ? "findet" : "finden"} niemanden, der frei ist und die Arbeit darf.`] : []),
    ...(konto && konto.anspruch && konto.rest < 0 ? [`Mit diesem Antrag ${konto.rest === -1 ? "fehlt" : "fehlen"} ${tageText(-konto.rest)} Urlaub für ${jahr}.`] : []),
  ];

  return { a, offen, tage, jahr, name, wer, vorname, andere, termine, eigene, zeilen, planbar, lage, arbeitstage, konto, vorschau, beantragtAm, hinweise };
}
