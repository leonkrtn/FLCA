"use server";

import { revalidatePath } from "next/cache";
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

/** Link aus der Mail „Fahrzeugschein anfordern“ (`/fahrzeugschein/<token>`). */
export async function scheinPerLink(token: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      if (!/^[0-9a-f]{64}$/.test(token)) return { status: "fehler", meldung: "Dieser Link ist nicht mehr gültig." };
      const { data: f } = await db().from("fahrzeuge").select("id, fin, hsn, tsn, motorcode").eq("schein_token", token).maybeSingle();
      if (!f) return { status: "fehler", meldung: "Dieser Link ist nicht mehr gültig. Vielleicht haben wir die Angaben schon übernommen." };
      const pfad = text(fd, "schein", 80);
      if (!pfad) return { status: "fehler", meldung: "Bitte zuerst ein Foto oder PDF des Fahrzeugscheins wählen.", fehler: { schein: "Bitte ein Foto oder PDF wählen." } };
      const ok = await scheinAblegen(f.id as string, pfad, "link", fehlendeAngaben(f).length > 0);
      if (!ok) return { status: "fehler", meldung: "Die Datei ist nicht angekommen. Bitte noch einmal hochladen." };
      revalidatePath("/admin/fahrzeugdaten");
      return { status: "ok", meldung: "Danke, der Fahrzeugschein ist angekommen. Wir übernehmen die Angaben und löschen das Foto danach." };
    },
    true,
  );
}
