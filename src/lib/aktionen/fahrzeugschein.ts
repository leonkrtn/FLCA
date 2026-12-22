"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type Ergebnis, text } from "../forms";
import { imLimit } from "../limit";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { fehlendeAngaben } from "../fahrzeug-daten";
import { scheinAblegen, scheinUploadAdresse } from "../fahrzeugschein";

/**
 * Signierte Upload-Adresse für den Fahrzeugschein: Die Datei geht direkt vom Browser in den privaten Speicher
 * (Eingang). Von der Website aufrufbar, deshalb mit Limit je Anschluss.
 */
export async function scheinUploadVorbereiten(typ: string, groesse: number): Promise<{ ok: true; pfad: string; url: string } | { ok: false; meldung: string }> {
  if ((await imLimit("upload")) !== "ok") return { ok: false, meldung: "Zu viele Uploads. Bitte später noch einmal versuchen." };
  return scheinUploadAdresse(typ, groesse);
}

/** Link aus der Mail „Fahrzeugschein anfordern“ (`/fahrzeugschein/<token>`). Danach ist der Link verbraucht, deshalb weiter zur Danke-Seite. */
export async function scheinPerLink(token: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let danke = false;
  const e = await sicher(
    fd,
    async () => {
      if (!/^[0-9a-f]{64}$/.test(token)) return { status: "fehler", meldung: "Dieser Link ist nicht mehr gültig." };
      const { data: f } = await db().from("fahrzeuge").select("id, fin, hsn, tsn, motorcode").eq("schein_token", token).maybeSingle();
      if (!f) return { status: "fehler", meldung: "Dieser Link ist nicht mehr gültig. Vielleicht haben wir die Angaben schon übernommen." };
      const pfad = text(fd, "schein", 80);
      if (!pfad) return { status: "fehler", meldung: "Bitte zuerst ein Foto oder PDF des Fahrzeugscheins wählen.", fehler: { schein: "Bitte ein Foto oder PDF wählen." } };
      const fehlt = fehlendeAngaben(f).length > 0;
      const ok = await scheinAblegen(f.id as string, pfad, "link", fehlt);
      // Das Büro hat die Angaben inzwischen eingetragen: Die Datei ist schon wieder gelöscht, das ist kein Fehler.
      if (!fehlt) return { status: "ok", meldung: "Vielen Dank! Die Angaben liegen uns inzwischen schon vor, Ihre Datei haben wir gleich wieder gelöscht. Sie müssen nichts weiter tun." };
      if (!ok) return { status: "fehler", meldung: "Die Datei ist nicht angekommen. Bitte noch einmal hochladen." };
      revalidatePath("/admin/fahrzeugdaten");
      danke = true;
      return { status: "ok" };
    },
    true,
  );
  if (danke) redirect("/fahrzeugschein/danke");
  return e;
}
