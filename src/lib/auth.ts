import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { einstellungen } from "./einstellungen";
import { KONFIGURIERT } from "./env";
import { type Bereich, darf, type Rolle, startseite } from "./rollen";
import { db } from "./supabase/admin";
import { sitzung } from "./supabase/server";

export type Benutzer = {
  id: string;
  email: string;
  name: string;
  rolle: Rolle | null;
  aktiv: boolean;
  zeiterfassung: boolean;
  /** Mit Startpasswort angelegt oder zurückgesetzt: erst ein eigenes Passwort, dann alles andere. */
  passwortWechseln: boolean;
};

/**
 * Merker am Konto (app_metadata, die Person selbst kann ihn nicht ändern): Das Passwort hat der Inhaber vergeben
 * und muss beim ersten Anmelden ersetzt werden. Gesetzt von `einladen` und `startpasswortVergeben`, gelöscht
 * von `passwortSetzen`.
 */
export const PASSWORT_WECHSELN = "passwort_wechseln";

/**
 * Das Startpasswort selbst, damit Inhaber und Büro es in die Nachricht „Start im Team“ setzen können, ohne es
 * aufzuschreiben. Gilt nur bis zum eigenen Passwort und wird dann gelöscht (`passwortSetzen`). Steht in
 * app_metadata: nur der Server schreibt es, mitlesen kann außer ihm nur die Person selbst (ihr eigenes Passwort).
 */
export const STARTPASSWORT = "startpasswort";

export function mussPasswortWechseln(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return user?.app_metadata?.[PASSWORT_WECHSELN] === true;
}

async function profilLaden(id: string) {
  return (await db().from("profile").select("name, rolle, aktiv, zeiterfassung").eq("id", id).maybeSingle()).data;
}

/** Konto-ID aus dem Token, ohne die Unterschrift zu prüfen: nie als Nachweis nehmen, wer da ist. */
export function kennungAusToken(token: string | undefined): string | null {
  try {
    const { sub } = JSON.parse(Buffer.from(token?.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    return typeof sub === "string" && /^[0-9a-f-]{36}$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

/** Der angemeldete Benutzer mit Rolle, oder null. */
export const aktuellerBenutzer = cache(async (): Promise<Benutzer | null> => {
  if (!KONFIGURIERT.supabase) return null;
  const { auth } = await sitzung();
  // Prüfung und Profil gleichzeitig, das spart jedem Seitenwechsel einen Weg zur Datenbank. Die Kennung aus dem Cookie
  // ist noch ungeprüft: Sie sagt nur, welches Profil wahrscheinlich gebraucht wird. Verwendet wird es erst, wenn der
  // Auth-Server dieselbe Person bestätigt.
  const vermutet = kennungAusToken((await auth.getSession()).data.session?.access_token);
  const [{ data: { user } }, vorab] = await Promise.all([
    auth.getUser(),
    vermutet ? profilLaden(vermutet).then((profil) => ({ profil }), (fehler: unknown) => ({ fehler })) : null,
  ]);
  if (!user) return null;
  if (vorab && "fehler" in vorab) throw vorab.fehler;
  const profil = vorab && vermutet === user.id ? vorab.profil : await profilLaden(user.id);
  return {
    id: user.id,
    email: user.email ?? "",
    name: profil?.name ?? "",
    rolle: (profil?.aktiv === false ? null : (profil?.rolle as Rolle | null)) ?? null,
    aktiv: profil?.aktiv ?? false,
    zeiterfassung: profil?.zeiterfassung ?? false,
    // getUser fragt den Auth-Server, nicht das Token: Der Merker ist sofort weg, sobald das Passwort neu ist.
    passwortWechseln: mussPasswortWechseln(user),
  };
});

/**
 * Stellt sicher, dass jemand angemeldet ist und den Bereich nutzen darf. Für Seiten, Route Handler und
 * Server Actions. In einer Server Action wird nicht umgeleitet, sondern ein Fehler geworfen, damit das
 * Formular seine Eingaben behält und einen Hinweis zeigt.
 */
export async function benutzerMitRecht(bereich?: Bereich): Promise<Benutzer> {
  const aktion = (await headers()).has("next-action");
  // Fast jede Seite braucht danach die Einstellungen: gleich mit anstoßen, `cache` gibt der Seite dieselbe Abfrage. In
  // Server Actions gibt es diesen Speicher nicht, dort wäre sie nur doppelt.
  if (!aktion) void einstellungen().catch(() => undefined);
  const benutzer = await aktuellerBenutzer();
  if (!benutzer) {
    if (aktion) throw new Error("Sie sind nicht mehr angemeldet. Bitte melden Sie sich neu an.");
    redirect("/login");
  }
  if (benutzer.passwortWechseln) {
    if (aktion) throw new Error("Bitte legen Sie zuerst ein eigenes Passwort fest.");
    redirect("/login/passwort-setzen");
  }
  if (bereich && !darf(benutzer.rolle, bereich)) {
    if (aktion) throw new Error("Dafür fehlt Ihnen die Berechtigung.");
    redirect(benutzer.rolle ? startseite(benutzer.rolle) : "/login?fehler=kein-zugriff");
  }
  return benutzer;
}

/** Ziel nach dem Login: nur Adressen dieser Website. */
export function sicheresZiel(wert: unknown, rolle: Rolle | null): string {
  const fallback = startseite(rolle);
  if (typeof wert !== "string" || /[\\\s]/.test(wert) || !wert.startsWith("/") || wert.startsWith("//")) return fallback;
  try {
    const ziel = new URL(wert, "https://intern.invalid");
    if (ziel.origin !== "https://intern.invalid") return fallback;
    // /g: Link hinter dem QR-Code eines Geräts, leitet je nach Rolle weiter
    const erlaubt = ["/admin", "/app", "/team", "/g"].some((p) => ziel.pathname === p || ziel.pathname.startsWith(`${p}/`));
    return erlaubt ? ziel.pathname + ziel.search : fallback;
  } catch {
    return fallback;
  }
}
