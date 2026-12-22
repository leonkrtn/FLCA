import "server-only";
import { fehlerMelden } from "../fehler";
import { type Mail, mailer } from "../services/email";
import { db } from "../supabase/admin";

/** Die nächste Ausführung darf nur fehlgeschlagene oder abgebrochene Versuche übernehmen. */
export async function versand(art: string, bezug: string, senden: (schluessel: string) => Promise<void>): Promise<"gesendet" | "wartet" | "erledigt" | "fehlgeschlagen"> {
  const { data: versuch } = await db().rpc("versand_beginnen", { p_art: art, p_bezug: bezug });
  if (!versuch) {
    const { data } = await db().from("automatik_log").select("versuch").eq("art", art).eq("bezug", bezug).maybeSingle();
    return data?.versuch === null ? "erledigt" : "wartet";
  }
  try {
    await senden(`${art}/${bezug}`);
    const { data } = await db().from("automatik_log").update({ versuch: null, erstellt_am: new Date().toISOString() })
      .eq("art", art).eq("bezug", bezug).eq("versuch", versuch).select("art");
    if (!data?.length) throw new Error("Versandreservierung abgelaufen.");
    return "gesendet";
  } catch (error) {
    await fehlerMelden(error, `Automatischer Versand: ${art}`);
    return "fehlgeschlagen";
  }
}

export async function automatischSenden(schluessel: string, mail: Mail) {
  const ergebnis = await mailer().senden({ ...mail, schluessel });
  if (!ergebnis.ok) throw new Error(ergebnis.fehler);
}
