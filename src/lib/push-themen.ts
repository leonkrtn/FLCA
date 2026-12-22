import type { Rolle } from "./rollen";

/**
 * Themen, die Inhaber und Büro unter „Mehr“ einzeln abschalten können. Gespeichert ist, was AUS ist
 * (`profile.push_aus`): So kommt ein neues Thema erst einmal bei allen an. Ohne Abhängigkeiten, getestet.
 *
 * Kein Thema haben Widerruf (Frist läuft), Fehler im System, eigene Erinnerungen und alles an Mitarbeiter: Das geht
 * immer raus. Mails haben ihren eigenen Schalter (`mail_push`).
 */
export type PushThema = "morgen" | "anfragen" | "kunden" | "werkstatt" | "team" | "geraete" | "bewerbungen";

export const PUSH_THEMEN: { schluessel: PushThema; titel: string; text: string; rollen: Rolle[] }[] = [
  { schluessel: "morgen", titel: "Überblick am Morgen", text: "Ab 6 Uhr: Termine, wer fehlt, was offen ist", rollen: ["inhaber"] },
  { schluessel: "anfragen", titel: "Anfragen und Absagen", text: "Kunde fragt an, sagt ab, antwortet auf einen Vorschlag", rollen: ["inhaber", "buero"] },
  { schluessel: "kunden", titel: "Antworten der Kunden", text: "Auftrag erteilt, Kostenvoranschlag, Zusatzarbeiten, Kundenbildschirm", rollen: ["inhaber", "buero"] },
  { schluessel: "werkstatt", titel: "Aus der Werkstatt", text: "Auftrag fertig, Befunde, Teile, Ablaufpläne", rollen: ["inhaber", "buero"] },
  { schluessel: "team", titel: "Team", text: "Urlaub, krank, Termine ohne Mitarbeiter, Stempeln außerhalb", rollen: ["inhaber", "buero"] },
  { schluessel: "geraete", titel: "Geräte", text: "Defekte, Prüfungen, Fristen", rollen: ["inhaber", "buero"] },
  { schluessel: "bewerbungen", titel: "Bewerbungen", text: "Neue Bewerbung über die Website", rollen: ["inhaber"] },
];

/** Will die Person Push zu diesem Thema? Ohne Thema immer; ohne die Spalte (Migration fehlt) ebenso. */
export function willPush(aus: unknown, thema: PushThema | undefined): boolean {
  return !thema || !Array.isArray(aus) || !aus.includes(thema);
}

/** Neue Liste nach dem Umschalten. Einträge, die es nicht mehr gibt, fallen dabei heraus. */
export function themaSetzen(aus: unknown, thema: PushThema, an: boolean): PushThema[] {
  const bisher = new Set(Array.isArray(aus) ? aus : []);
  if (an) bisher.delete(thema);
  else bisher.add(thema);
  return PUSH_THEMEN.map((t) => t.schluessel).filter((s) => bisher.has(s));
}
