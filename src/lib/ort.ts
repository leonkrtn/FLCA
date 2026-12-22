import "server-only";
import { headers } from "next/headers";
import { appPfad, fuerOrt, istHandy } from "./app-pfad";

/**
 * Wohin eine Server Action weiterleitet. Dieselben Aktionen laufen aus Verwaltung und Werkstatt-App; aus der App muss
 * es in der App weitergehen, auch wenn die Aktion /admin/… nennt. Woher der Aufruf kommt, sagt der Referer (gleiche
 * Herkunft, mit Pfad); fehlt er, bleibt die Adresse, wie sie ist.
 */
export async function amOrt(href: string): Promise<string> {
  const von = (await headers()).get("referer");
  return fuerOrt(href, von && URL.canParse(von) ? new URL(von).pathname : null);
}

/**
 * Ziel nach dem Login: am Handy gleich die Werkstatt-App. Der Proxy leitet zwar auch um, aber bei einer Server Action
 * folgt Next der Umleitung selbst; in der Adresszeile bliebe /admin stehen und die Links darauf wären falsch.
 */
export async function startAmGeraet(href: string): Promise<string> {
  if (!href.startsWith("/admin") || !istHandy((await headers()).get("user-agent"))) return href;
  return appPfad(href) ?? href;
}
