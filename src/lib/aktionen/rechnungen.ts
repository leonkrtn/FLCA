"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { benutzerMitRecht } from "../auth";
import { type Ergebnis, istEmail, ja, text } from "../forms";
import { rueckwegLesen } from "../herkunft";
import { amOrt } from "../ort";
import { sicher } from "../sicher";
import { belegAus, paketeAus } from "../rechnung/eingabe";
import { alsBezahlt, alsUnbezahlt, type Empfaenger, entwurfSpeichern, korrekturAnlegen, rechnungLaden, stellen, stornieren, versenden, zahlungserinnerungSenden } from "../rechnung/rechnungen";
import { db, dbRoh } from "../supabase/admin";
import { berlinDatum, istDatum } from "../zeit";

type Basis = "/admin/rechnungen" | "/app/rechnungen";

function neuLaden(id: string) {
  revalidatePath("/admin/rechnungen", "layout");
  revalidatePath("/app", "layout");
  revalidatePath(`/admin/rechnungen/${id}`);
}

export async function entwurfSpeichernAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("rechnungen");
    const roh = JSON.parse(String(fd.get("daten") ?? "{}"));
    const { datumOderNull, ...beleg } = belegAus(roh);
    const empfaenger = beleg.empfaenger;
    await entwurfSpeichern(id, { ...beleg, leistungsdatum: datumOderNull("leistungsdatum") });
    neuLaden(id);
    if (fd.get("weiter") === "stellen") {
      const b = await benutzerMitRecht("rechnungen");
      const nummer = await stellen(id, b.id, paketeAus(roh.pakete), fd.get("kartei") !== "nein");
      // Korrektur: Das Original ist jetzt storniert, die Seite des Originals zeigt das ebenfalls.
      const korrektur = (await rechnungLaden(id))?.korrektur_zu;
      if (korrektur) neuLaden(korrektur);
      const was = korrektur ? `Berichtigte Rechnung ${nummer} gestellt, das Original ist storniert` : `Rechnung ${nummer} gestellt`;
      if (ja(fd, "senden") && empfaenger.email && istEmail(empfaenger.email)) {
        await versenden(id, empfaenger.email, b.id);
        neuLaden(id);
        return { status: "ok", meldung: `${was} und an ${empfaenger.email} gesendet${korrektur ? " (mit Stornorechnung)" : ""}.` };
      }
      neuLaden(id);
      return { status: "ok", meldung: `${was}.` };
    }
    return { status: "ok", meldung: "Entwurf gespeichert." };
  });
}

export async function versendenAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const an = text(fd, "an", 160).toLowerCase();
    if (!istEmail(an)) return { status: "fehler", meldung: "Bitte eine gültige E-Mail-Adresse angeben." };
    await versenden(id, an, b.id);
    neuLaden(id);
    return { status: "ok", meldung: `An ${an} gesendet.` };
  });
}

export async function erinnernAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const an = text(fd, "an", 160).toLowerCase();
    if (!istEmail(an)) return { status: "fehler", meldung: "Bitte eine gültige E-Mail-Adresse angeben." };
    await zahlungserinnerungSenden(id, an, b.id);
    neuLaden(id);
    return { status: "ok", meldung: `Erinnerung an ${an} gesendet.` };
  });
}

export async function bezahltAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const art = fd.get("zahlungsart") === "bar" ? "bar" : "ueberweisung";
    const am = istDatum(text(fd, "am")) ? text(fd, "am") : berlinDatum();
    await alsBezahlt(id, art, am, b.id);
    neuLaden(id);
    return { status: "ok", meldung: "Als bezahlt markiert." };
  });
}

export async function unbezahltAktion(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    await alsUnbezahlt(id, b.id);
    neuLaden(id);
    return { status: "ok", meldung: "Als nicht bezahlt markiert." };
  });
}

/**
 * Sammelaktionen aus der Rechnungsliste. Jede Rechnung läuft einzeln durch dieselbe Funktion wie auf
 * ihrer Detailseite (Verlauf, Ereignisse, Mail), Rechnungen, für die die Aktion nicht passt, werden
 * übersprungen und in der Meldung gezählt statt die ganze Auswahl abzubrechen.
 */
export async function sammelAktion(
  art: "bezahlt_ueberweisung" | "bezahlt_bar" | "unbezahlt" | "senden" | "entwuerfe_loeschen",
  ids: string[],
): Promise<Ergebnis> {
  const b = await benutzerMitRecht("rechnungen");
  const auswahl = ids.filter((x) => typeof x === "string" && x.length <= 64).slice(0, 200);
  if (!auswahl.length) return { status: "fehler", meldung: "Keine Rechnung ausgewählt." };
  const { data } = await db().from("rechnungen").select("id, status, empfaenger").in("id", auswahl);
  const liste = (data ?? []) as { id: string; status: string; empfaenger: Empfaenger }[];
  let ok = 0;
  const fehler: string[] = [];

  if (art === "entwuerfe_loeschen") {
    const entwuerfe = liste.filter((r) => r.status === "entwurf").map((r) => r.id);
    if (entwuerfe.length) {
      const { error } = await dbRoh().from("rechnungen").delete().in("id", entwuerfe).eq("status", "entwurf");
      if (error) return { status: "fehler", meldung: error.message };
    }
    ok = entwuerfe.length;
  } else {
    for (const r of liste) {
      try {
        if (art === "senden") {
          if (r.status === "entwurf") continue;
          const an = String(r.empfaenger?.email ?? "").toLowerCase();
          if (!istEmail(an)) {
            fehler.push(`${r.empfaenger?.name || "ohne Namen"}: keine E-Mail-Adresse`);
            continue;
          }
          await versenden(r.id, an, b.id);
        } else if (art === "unbezahlt") {
          if (r.status !== "bezahlt") continue;
          await alsUnbezahlt(r.id, b.id);
        } else {
          if (r.status !== "gestellt") continue;
          await alsBezahlt(r.id, art === "bezahlt_bar" ? "bar" : "ueberweisung", berlinDatum(), b.id);
        }
        ok++;
      } catch (e) {
        fehler.push(e instanceof Error ? e.message : String(e));
      }
    }
  }
  revalidatePath("/admin/rechnungen", "layout");
  revalidatePath("/app", "layout");

  const was = { bezahlt_ueberweisung: "als bezahlt markiert", bezahlt_bar: "als bar bezahlt markiert", unbezahlt: "als nicht bezahlt markiert", senden: "per E-Mail gesendet", entwuerfe_loeschen: "gelöscht" }[art];
  const uebrig = auswahl.length - ok - fehler.length;
  const meldung = [
    `${ok} ${ok === 1 ? "Rechnung" : "Rechnungen"} ${was}.`,
    uebrig > 0 ? `${uebrig} übersprungen, weil die Aktion für sie nicht passt.` : "",
    fehler.length ? `Nicht geklappt: ${fehler.slice(0, 3).join("; ")}${fehler.length > 3 ? " …" : ""}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { status: fehler.length && !ok ? "fehler" : "ok", meldung };
}

export async function stornoAktion(id: string, basis: Basis, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const storno = await stornieren(id, b.id);
    neuLaden(id);
    redirect(await amOrt(`${basis}/${storno}`));
  });
}

/** Beginnt die Korrektur einer gestellten Rechnung und öffnet den Entwurf (Grund ist Pflicht). */
export async function korrekturAktion(id: string, basis: Basis, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("rechnungen");
    const entwurf = await korrekturAnlegen(id, text(fd, "grund", 300), b.id);
    neuLaden(id);
    redirect(await amOrt(`${basis}/${entwurf}`));
  });
}

export async function entwurfLoeschen(id: string, basis: Basis, fd: FormData): Promise<void> {
  await benutzerMitRecht("rechnungen");
  await db().from("rechnungen").delete().eq("id", id).eq("status", "entwurf");
  revalidatePath("/admin/rechnungen", "layout");
  // In der App auf die Seite zurück, von der man kam (`HerkunftFeld`)
  redirect(await amOrt(rueckwegLesen(fd.get("herkunft")) ?? basis));
}
