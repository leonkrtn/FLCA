"use server";

import { randomUUID } from "node:crypto";
import { benutzerMitRecht } from "@/lib/auth";
import { darf } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";

const ENDUNGEN: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
};

/**
 * Signierte Upload-Adresse: Bilder und Videos gehen direkt vom Browser in den Speicher, nicht durch die
 * Server-Funktion (Vercel begrenzt deren Anfragen auf 4,5 MB, ein Startseiten-Video ist größer).
 */
export async function uploadAdresse(
  bucket: "website" | "auftragsfotos" | "schulung",
  ordner: string,
  typ: string,
): Promise<{ ok: true; pfad: string; url: string } | { ok: false; meldung: string }> {
  const b = await benutzerMitRecht(bucket === "website" ? undefined : bucket === "schulung" ? "schulung" : "werkstatt");
  // In den Website-Speicher lädt, wer die Website pflegt oder Angebote (mit Bild für die Startseite) anlegt.
  if (bucket === "website" && !darf(b.rolle, "website") && !darf(b.rolle, "angebote")) return { ok: false, meldung: "Dafür fehlt Ihnen die Berechtigung." };
  // Videos der Schulung kommen als Link (YouTube, Vimeo), nicht in den Speicher
  if (!ENDUNGEN[typ] || (bucket !== "website" && typ.startsWith("video/"))) return { ok: false, meldung: "Dieses Dateiformat geht nicht." };
  // PDF nur für Formulare am Auftrag (Ausdruck der Achsvermessung, AU-Protokoll), nicht für Website und Schulung
  if (typ === "application/pdf" && (bucket !== "auftragsfotos" || ordner !== "formulare")) return { ok: false, meldung: "Dieses Dateiformat geht nicht." };
  const sauber = ordner.replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "allgemein";
  const pfad = `${sauber}/${randomUUID()}.${ENDUNGEN[typ]}`;
  const { data, error } = await db().storage.from(bucket).createSignedUploadUrl(pfad);
  if (error || !data) return { ok: false, meldung: "Upload konnte nicht vorbereitet werden." };
  return { ok: true, pfad, url: data.signedUrl };
}
