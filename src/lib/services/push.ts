import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { appPfad } from "../app-pfad";
import { ENV, KONFIGURIERT } from "../env";
import { type PushThema, willPush } from "../push-themen";
import type { Rolle } from "../rollen";
import { db } from "../supabase/admin";
import { fehlerMelden } from "../fehler";
import { testmodus } from "./testmodus";

/**
 * `thema`: Inhaber und Büro können es unter „Mehr“ abschalten; ohne Thema geht die Nachricht immer raus.
 * `url`: Seiten aus Verwaltung und Team-App werden für Inhaber und Büro zur Seite der Werkstatt-App.
 * `urlTeam`: Ziel für Mitarbeiter, wenn sie mit im Verteiler sein können. Sie haben nur die Team-App.
 */
export type PushNachricht = { titel: string; text: string; url: string; tag?: string; thema?: PushThema; urlTeam?: string };

let eingerichtet = false;

function einrichten() {
  if (eingerichtet) return;
  setVapidDetails(`mailto:${ENV.mailFrom.match(/<([^>]+)>/)?.[1] ?? "service@flcautomotive.de"}`, ENV.vapidPublicKey, ENV.vapidPrivateKey);
  eingerichtet = true;
}

/**
 * Schickt eine Push-Nachricht an alle Geräte der Personen mit diesen Rollen (oder an bestimmte Personen).
 * Auf dem iPhone kommen Push-Nachrichten nur an, wenn die Web-App auf dem Home-Bildschirm liegt (ab iOS 16.4).
 * Abgelaufene Abos (HTTP 404/410) werden gelöscht. Im Testmodus (Systemcheck) wird nur aufgeschrieben, an wie
 * viele Geräte es ginge.
 */
export async function pushSenden(ziel: { rollen?: Rolle[]; profile?: string[] }, nachricht: PushNachricht): Promise<void> {
  const probe = testmodus();
  if (!KONFIGURIERT.push) {
    probe?.push({ kanal: "push", an: [], text: nachricht.titel, fehler: ["Push ist nicht eingerichtet (VAPID-Schlüssel fehlen in Vercel)."] });
    return;
  }
  // Wirft bei ungültigen VAPID-Schlüsseln, auch im Testmodus: Genau das soll der Systemcheck sehen.
  einrichten();

  // „*“ statt einzelner Spalten: push_aus gibt es erst mit der Migration push_themen
  const [nachRolle, einzeln] = await Promise.all([
    ziel.rollen?.length ? db().from("profile").select("*").in("rolle", ziel.rollen).eq("aktiv", true) : null,
    ziel.profile?.length ? db().from("profile").select("*").in("id", ziel.profile) : null,
  ]);
  const rolleVon = new Map([...(nachRolle?.data ?? []), ...(einzeln?.data ?? [])].filter((p) => willPush(p.push_aus, nachricht.thema)).map((p) => [p.id as string, p.rolle as Rolle | null]));
  const ids = [...rolleVon.keys()];
  if (!ids.length) {
    probe?.push({ kanal: "push", an: [], text: nachricht.titel, fehler: [] });
    return;
  }

  const { data: abos } = await db().from("push_abos").select("id, profil_id, endpoint, p256dh, auth").in("profil_id", ids);
  if (probe) {
    probe.push({ kanal: "push", an: (abos ?? []).map((a) => new URL(a.endpoint).hostname), text: nachricht.titel, fehler: nachricht.url.startsWith("/") ? [] : [`Link muss mit / beginnen: ${nachricht.url}`] });
    return;
  }
  const { titel, text, url, urlTeam, tag } = nachricht;
  // Inhaber und Büro haben am Handy die Werkstatt-App: Auch ein Ziel aus Verwaltung oder Team-App öffnet dort
  const urlApp = appPfad(url) ?? url;
  await Promise.all(
    (abos ?? []).map(async (abo) => {
      try {
        await sendNotification(
          { endpoint: abo.endpoint, keys: { p256dh: abo.p256dh, auth: abo.auth } },
          JSON.stringify({ titel, text, tag, url: rolleVon.get(abo.profil_id as string) === "mitarbeiter" ? (urlTeam ?? url) : urlApp }),
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db().from("push_abos").delete().eq("id", abo.id);
        else await fehlerMelden(error, `Push senden (Status ${code ?? "unbekannt"})`);
      }
    }),
  );
}
