import "server-only";
import { einstellungen } from "./einstellungen";
import { ENV } from "./env";
import { whatsappHref } from "./format";
import { WHATSAPP_STANDARD, zeilenText } from "./whatsapp";

/** Fertige Links für die Knöpfe auf der Seite der Person. WhatsApp nur mit Telefonnummer. */
export type StartNachricht = { whatsapp: string | null; mail: string | null };

/**
 * Nachricht „Start im Team“: Zugang, Team-App aufs iPhone holen und was dabei erfasst wird. Der Text kommt aus
 * Einstellungen → WhatsApp und geht wahlweise als WhatsApp oder Mail. Die Mail öffnet das Mailprogramm des Geräts
 * (mailto) statt des Postfachs: Mails aus dem Postfach werden archiviert, ein Passwort hat dort nichts zu suchen.
 * Was über Standort gesagt wird, muss zu den Datenschutzhinweisen in der Team-App passen (`/team/mehr`).
 */
export async function startNachricht(p: { name: string; email: string; telefon: string | null }, startpasswort: string | null): Promise<StartNachricht> {
  const { firma, standort, whatsapp } = await einstellungen();
  const vorlage = whatsapp.mitarbeiter_start?.trim() ? whatsapp.mitarbeiter_start : WHATSAPP_STANDARD.mitarbeiter_start;
  const text = zeilenText(vorlage, {
    vorname: p.name.trim().split(/\s+/)[0] ?? "",
    firma: firma.name,
    link: `${ENV.siteUrl}/team`,
    email: p.email,
    zugang: startpasswort ? `Startpasswort: ${startpasswort}` : "",
    standort: standortHinweis(standort.nurVorOrt, standort.ausNurVorOrt),
    datenschutz: `${ENV.siteUrl}/team/mehr`,
  });
  const betreff = `Willkommen bei ${firma.name}: deine Team-App`;
  return {
    whatsapp: p.telefon?.trim() ? whatsappHref(p.telefon, text) : null,
    mail: p.email ? `mailto:${p.email}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}` : null,
  };
}

/** Zeile zum Standort beim Stempeln für die Startnachricht, je nachdem, welche Richtung geprüft wird. */
function standortHinweis(ein: boolean, aus: boolean): string {
  if (!ein && !aus) return "";
  const wann = ein && aus ? "Ein- und Ausstempeln jeweils" : ein ? "Einstempeln" : "Ausstempeln";
  return [
    `- ${ein ? "Einstempeln geht nur in der Werkstatt. " : ""}${aus ? "Ausstempeln geht auch von weiter weg, dann fragt die App nach und du kannst die Uhrzeit anpassen. " : ""}`,
    `Dafür prüft die App beim ${wann} einmal den Abstand zur Werkstatt. Gespeichert wird nur dieser Abstand, nie dein Standort, und es wird nicht laufend geortet. `,
    `Stempelst du von weiter weg, bekommt der Inhaber eine Mitteilung mit Name und Abstand${aus ? ", beim Ausstempeln auch mit der Uhrzeit" : ""}.`,
  ].join("");
}
