"use server";

import { revalidatePath } from "next/cache";
import { auftragErteilen, auftragFassung } from "@/lib/auftrag";
import { type Ergebnis, ja, text } from "@/lib/forms";
import { sicher } from "@/lib/sicher";
import { imLimit } from "@/lib/limit";
import { stornieren, terminPerToken, TerminFehler, vorschlagAntworten } from "@/lib/termine";
import { scheinFuerAuftragNoetig, scheinImEingang, scheinZumFahrzeug } from "@/lib/fahrzeugschein";
import { weich } from "@/lib/fehler";
import { zusatzEntscheiden } from "@/lib/zusatz/daten";

export async function kundeStorniert(token: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    if ((await imLimit("storno")) !== "ok") return { status: "fehler", meldung: "Bitte versuchen Sie es später noch einmal oder rufen Sie an." };
    const t = await terminPerToken(token);
    if (!t) return { status: "fehler", meldung: "Termin nicht gefunden." };
    try {
      await stornieren(t.id, { kunde: true });
    } catch (error) {
      if (error instanceof TerminFehler) return { status: "fehler", meldung: error.message };
      throw error;
    }
    revalidatePath(`/t/${token}`);
    return { status: "ok", meldung: "Ihr Termin ist abgesagt. Sie bekommen eine Bestätigung per E-Mail." };
  }, true);
}

/** Antwort auf einen Gegenvorschlag: „Passt“ bestätigt den Termin, „Passt nicht“ zieht die Anfrage zurück. */
export async function vorschlagBeantworten(token: string, annehmen: boolean, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    if ((await imLimit("storno")) !== "ok") return { status: "fehler", meldung: "Bitte versuchen Sie es später noch einmal oder rufen Sie an." };
    try {
      await vorschlagAntworten(token, annehmen);
    } catch (error) {
      if (error instanceof TerminFehler) return { status: "fehler", meldung: error.message };
      throw error;
    }
    revalidatePath(`/t/${token}`);
    return {
      status: "ok",
      meldung: annehmen ? "Danke, Ihr Termin steht. Die Bestätigung kommt per E-Mail." : "Schade. Ihre Anfrage ist zurückgezogen, gern können Sie einen anderen Termin wählen.",
    };
  }, true);
}

/** Der Kunde erteilt den Werkstattauftrag über seinen Terminlink (Name und Häkchen statt Unterschrift). */
export async function auftragOnlineErteilen(token: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    if ((await imLimit("storno")) !== "ok") return { status: "fehler", meldung: "Bitte versuchen Sie es später noch einmal oder rufen Sie an." };
    const t = await terminPerToken(token);
    if (!t?.auftrag_nummer) return { status: "fehler", meldung: "Zu diesem Termin gibt es keinen Auftrag." };
    const name = text(fd, "name", 120);
    if (!name) return { status: "fehler", meldung: "Bitte Ihren Namen eintragen." };
    if (!ja(fd, "einverstanden")) return { status: "fehler", meldung: "Bitte bestätigen Sie, dass Sie den Auftrag erteilen.", werte: { name } };
    // § 356 Abs. 4 BGB: Ohne ausdrückliches Verlangen dürften wir erst nach Ablauf der Widerrufsfrist anfangen.
    if (!ja(fd, "vorab")) return { status: "fehler", meldung: "Bitte bestätigen Sie, dass wir vor Ablauf der Widerrufsfrist beginnen sollen.", werte: { name } };
    if (text(fd, "fassung", 40) !== auftragFassung(t)) {
      revalidatePath(`/t/${token}`);
      return { status: "fehler", meldung: "Der Auftrag wurde inzwischen geändert. Bitte prüfen Sie Arbeiten und Preise oben noch einmal und beauftragen Sie dann.", werte: { name } };
    }
    const schein = text(fd, "schein", 80);
    if (await scheinFuerAuftragNoetig({ id: t.fahrzeug?.id })) {
      if (!schein || !(await scheinImEingang(schein))) return { status: "fehler", meldung: "Bitte laden Sie ein Foto oder PDF Ihres Fahrzeugscheins hoch.", werte: { name } };
    }
    try {
      await auftragErteilen(t.id, "online", { name, vorab: true });
      if (schein && t.fahrzeug?.id) await weich(scheinZumFahrzeug({ id: t.fahrzeug.id }, schein, "auftrag"), undefined, "Fahrzeugschein zum Auftrag");
    } catch (error) {
      if (error instanceof TerminFehler) return { status: "fehler", meldung: error.message };
      throw error;
    }
    revalidatePath(`/t/${token}`);
    revalidatePath("/admin", "layout");
    revalidatePath("/app", "layout");
    return { status: "ok", meldung: "Danke, Ihr Auftrag ist bei uns. Eine Bestätigung mit dem PDF kommt per E-Mail." };
  }, true);
}

/** Der Kunde entscheidet über Zusatzarbeiten, jede für sich (Felder `arbeit_<id>` = ja | nein). */
export async function zusatzOnlineAntworten(token: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    if ((await imLimit("storno")) !== "ok") return { status: "fehler", meldung: "Bitte versuchen Sie es später noch einmal oder rufen Sie an." };
    const t = await terminPerToken(token);
    if (!t) return { status: "fehler", meldung: "Termin nicht gefunden." };
    const wahl = (w: string) => [...fd.entries()].filter(([k, v]) => /^arbeit_[0-9a-f-]{36}$/.test(k) && v === w).map(([k]) => k.slice("arbeit_".length));
    const [zugesagt, abgelehnt] = [wahl("ja"), wahl("nein")];
    const name = text(fd, "name", 120);
    if (!zugesagt.length && !abgelehnt.length) return { status: "fehler", meldung: "Bitte wählen Sie bei jeder Arbeit Ja oder Nein.", werte: { name } };
    if (!name) return { status: "fehler", meldung: "Bitte Ihren Namen eintragen." };
    if (zugesagt.length) {
      if (!ja(fd, "einverstanden")) return { status: "fehler", meldung: "Bitte bestätigen Sie, dass Sie die ausgewählten Arbeiten beauftragen.", werte: { name } };
      if (!ja(fd, "vorab")) return { status: "fehler", meldung: "Bitte bestätigen Sie, dass wir vor Ablauf der Widerrufsfrist beginnen sollen.", werte: { name } };
    }
    try {
      await zusatzEntscheiden(t.id, { ja: zugesagt, nein: abgelehnt, name, wie: "online", vorab: zugesagt.length > 0 });
    } catch (error) {
      if (error instanceof TerminFehler) return { status: "fehler", meldung: error.message };
      throw error;
    }
    revalidatePath(`/t/${token}`);
    revalidatePath("/admin", "layout");
    revalidatePath("/app", "layout");
    revalidatePath("/team", "layout");
    return { status: "ok", meldung: zugesagt.length ? `Danke, wir machen uns an die Arbeit.${t.kunde?.email ? " Eine Bestätigung kommt per E-Mail." : ""}` : "Danke für Ihre Antwort. Wir lassen diese Arbeiten vorerst sein." };
  }, true);
}
