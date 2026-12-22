"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type Benutzer, benutzerMitRecht } from "../auth";
import type { DruckSeite } from "../ablauf/blatt";
import { type Ablaufplan, darfPlan, druckLaden, planLaden, planNummer, schritteDerLeistung, schritteFuerTermin, UUID } from "../ablauf/daten";
import { melden, verlauf } from "../ereignisse";
import { datum } from "../format";
import { type Ergebnis, text } from "../forms";
import { amOrt } from "../ort";
import { darf } from "../rollen";
import { pushSenden } from "../services/push";
import { sicher } from "../sicher";
import { db } from "../supabase/admin";
import { terminLaden } from "../termine";

/**
 * Ablaufpläne: anlegen (am Termin oder frei), Punkte pflegen, abhaken, Fotos, Kommentare, abschließen und
 * eingescannte Blätter übernehmen. Inhaber und Büro dürfen alles (Recht „termine“), Mitarbeiter in der Team-App
 * nur an Plänen, an denen sie arbeiten (`darfPlan`), und nur solange der Plan nicht abgeschlossen ist.
 */

const PFAD = /^(fotos|scans|notizen)\/[0-9a-f-]{36}\.(jpg|png|webp|heic)$/;
const ENDUNG: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

function neu(planId?: string, terminId?: string | null) {
  revalidatePath("/admin/ablaufplaene", "layout");
  revalidatePath("/app/ablaufplaene", "layout");
  revalidatePath("/team", "layout");
  if (planId) revalidatePath(`/team/ablauf/${planId}`);
  if (terminId) {
    revalidatePath(`/admin/termine/${terminId}`);
    revalidatePath(`/app/termine/${terminId}`);
  }
}

/** Eine Zeile je Punkt; Aufzählungszeichen am Anfang fallen weg, leere Zeilen auch. */
function zeilenAus(roh: string): string[] {
  return roh
    .split("\n")
    .map((z) => z.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, "").replace(/\s+/g, " ").trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 80);
}

/** Plan laden und Zugriff prüfen. Mitarbeiter dürfen an abgeschlossenen Plänen nichts mehr ändern. */
async function planMitZugriff(id: string, b: Benutzer, aendern = true): Promise<Ablaufplan> {
  const p = await planLaden(id);
  if (!p || !darfPlan(b, p)) throw new Error("Diesen Ablaufplan gibt es nicht oder er gehört nicht zu Ihren Aufträgen.");
  if (aendern && p.erledigt_am && !darf(b.rolle, "termine")) throw new Error("Der Ablaufplan ist schon abgeschlossen.");
  return p;
}

async function punkteAnlegen(planId: string, texte: string[], ergaenztVon: string | null) {
  if (!texte.length) return;
  const { data } = await db().from("ablauf_punkte").select("position").eq("plan_id", planId).order("position", { ascending: false }).limit(1);
  const start = ((data?.[0]?.position as number | undefined) ?? -1) + 1;
  await db()
    .from("ablauf_punkte")
    .insert(texte.map((t, i) => ({ plan_id: planId, position: start + i, text: t, ergaenzt_von: ergaenztVon })));
}

// ---------------------------------------------------------------------------
// Anlegen und bearbeiten (Büro)
// ---------------------------------------------------------------------------

/**
 * Plan am Termin anlegen, Punkte aus den Vorlagen der Leistungen. Gibt es schon einen, dorthin. `ort`: aus der
 * Werkstatt-App geht es in deren Ansicht des Plans (dort wird auch eingescannt), sonst in die Verwaltung.
 */
export async function ablaufAmTermin(terminId: string, ort: "admin" | "app" = "admin"): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    if (!UUID.test(terminId)) return { status: "fehler", meldung: "Termin nicht gefunden." };
    const t = await terminLaden(terminId);
    if (!t) return { status: "fehler", meldung: "Termin nicht gefunden." };
    const { data: da } = await db().from("ablaufplaene").select("id").eq("termin_id", terminId).maybeSingle();
    if (da) {
      ziel = `/${ort}/ablaufplaene/${da.id}`;
      return { status: "ok" };
    }
    const titel = [t.leistung_name, t.fahrzeug?.kennzeichen].filter(Boolean).join(" · ") || "Ablaufplan";
    const plan = (await db().from("ablaufplaene").insert({ titel, termin_id: terminId, erstellt_von: b.id }).select("id, nummer").single()).data as { id: string; nummer: number };
    await punkteAnlegen(plan.id, await schritteFuerTermin(t), null);
    await Promise.all([
      verlauf("termin", terminId, `Ablaufplan AP ${plan.nummer} angelegt`, b.id),
      melden("ablauf.angelegt", { plan_id: plan.id, nummer: plan.nummer, termin_id: terminId }),
    ]);
    neu(plan.id, terminId);
    ziel = `/${ort}/ablaufplaene/${plan.id}`;
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

/** Plan ohne Termin (interne Arbeiten, Werkstattpflege), Punkte aus einer Leistung oder frei eingetippt. */
export async function ablaufAnlegen(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const titel = text(fd, "titel", 160);
    if (!titel) return { status: "fehler", meldung: "Bitte einen Titel angeben.", fehler: { titel: "Pflichtfeld" } };
    const person = text(fd, "zugewiesen_an", 40);
    const vorlage = text(fd, "leistung", 40);
    const schritte = [...(vorlage ? await schritteDerLeistung(vorlage) : []), ...zeilenAus(text(fd, "punkte", 20000))];
    const plan = (
      await db()
        .from("ablaufplaene")
        .insert({ titel, hinweis: text(fd, "hinweis", 1000), zugewiesen_an: UUID.test(person) ? person : null, erstellt_von: b.id })
        .select("id, nummer")
        .single()
    ).data as { id: string; nummer: number };
    await punkteAnlegen(plan.id, schritte, null);
    await melden("ablauf.angelegt", { plan_id: plan.id, nummer: plan.nummer, termin_id: null });
    if (UUID.test(person) && person !== b.id) {
      await pushSenden({ profile: [person] }, { titel: "Neuer Ablaufplan", text: titel, url: `/team/ablauf/${plan.id}` });
    }
    neu(plan.id);
    ziel = `/admin/ablaufplaene/${plan.id}`;
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

export async function ablaufSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const p = await planMitZugriff(id, b);
    const titel = text(fd, "titel", 160);
    if (!titel) return { status: "fehler", meldung: "Bitte einen Titel angeben." };
    const daten: Record<string, unknown> = { titel, hinweis: text(fd, "hinweis", 1000) };
    // Mit Termin arbeitet, wer am Termin eingetragen ist; die Person ändert man dort.
    if (!p.termin_id) {
      const person = text(fd, "zugewiesen_an", 40);
      daten.zugewiesen_an = UUID.test(person) ? person : null;
      if (UUID.test(person) && person !== p.zugewiesen_an && person !== b.id) {
        await pushSenden({ profile: [person] }, { titel: "Neuer Ablaufplan", text: titel, url: `/team/ablauf/${id}` });
      }
    }
    await db().from("ablaufplaene").update(daten).eq("id", id);
    neu(id, p.termin_id);
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/** Punkte anhängen: im Büro mehrere Zeilen auf einmal, aus der Team-App einer (dann als „ergänzt“ markiert). */
export async function punkteHinzufuegen(planId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const p = await planMitZugriff(planId, b);
    const ausTeam = text(fd, "aus") === "team";
    const texte = zeilenAus(text(fd, "punkte", 20000));
    if (!texte.length) return { status: "fehler", meldung: "Was soll gemacht werden?" };
    if (!darf(b.rolle, "termine") && texte.length > 1) return { status: "fehler", meldung: "Bitte einen Punkt nach dem anderen ergänzen." };
    await punkteAnlegen(planId, texte, ausTeam ? b.id : null);
    neu(planId, p.termin_id);
    return { status: "ok", meldung: texte.length === 1 ? "Punkt ergänzt." : `${texte.length} Punkte ergänzt.` };
  });
}

async function punktMitPlan(punktId: string, b: Benutzer, aendern = true) {
  if (!UUID.test(punktId)) throw new Error("Punkt nicht gefunden.");
  const { data } = await db().from("ablauf_punkte").select("id, plan_id, position, erledigt_am, ergaenzt_von").eq("id", punktId).maybeSingle();
  if (!data) throw new Error("Punkt nicht gefunden.");
  const plan = await planMitZugriff(data.plan_id as string, b, aendern);
  return { punkt: data as { id: string; plan_id: string; position: number; erledigt_am: string | null; ergaenzt_von: string | null }, plan };
}

export async function punktAendern(punktId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const { plan } = await punktMitPlan(punktId, b);
    const neuText = zeilenAus(text(fd, "text", 300))[0];
    if (!neuText) return { status: "fehler", meldung: "Der Punkt braucht einen Text." };
    await db().from("ablauf_punkte").update({ text: neuText }).eq("id", punktId);
    neu(plan.id, plan.termin_id);
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/** Löschen darf das Büro jeden Punkt, ein Mitarbeiter nur einen, den er selbst ergänzt hat. */
export async function punktLoeschen(punktId: string): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { punkt, plan } = await punktMitPlan(punktId, b);
    if (!darf(b.rolle, "termine") && punkt.ergaenzt_von !== b.id) return { status: "fehler", meldung: "Nur selbst ergänzte Punkte lassen sich löschen." };
    await db().from("ablauf_punkte").delete().eq("id", punktId);
    neu(plan.id, plan.termin_id);
    return { status: "ok", meldung: "Gelöscht." };
  });
}

/** Einen Punkt nach oben oder unten tauschen. */
export async function punktVerschieben(punktId: string, richtung: "hoch" | "runter"): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    const { plan } = await punktMitPlan(punktId, b);
    const { data } = await db().from("ablauf_punkte").select("id, position").eq("plan_id", plan.id).order("position").order("erstellt_am");
    const liste = (data ?? []) as { id: string; position: number }[];
    const i = liste.findIndex((x) => x.id === punktId);
    const j = richtung === "hoch" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= liste.length) return { status: "ok" };
    [liste[i], liste[j]] = [liste[j], liste[i]];
    // Neu durchzählen: gleiche Positionen (gleichzeitig angelegt) lassen sich sonst nicht tauschen
    await Promise.all(liste.map((x, k) => (x.position === k ? null : db().from("ablauf_punkte").update({ position: k }).eq("id", x.id))));
    neu(plan.id, plan.termin_id);
    return { status: "ok" };
  });
}

// ---------------------------------------------------------------------------
// Abhaken, Fotos, Kommentare (Team-App und Büro)
// ---------------------------------------------------------------------------

export async function punktUmschalten(punktId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { plan } = await punktMitPlan(punktId, b);
    const erledigt = text(fd, "erledigt") === "1";
    await db()
      .from("ablauf_punkte")
      .update(erledigt ? { erledigt_am: new Date().toISOString(), erledigt_von: b.id, per_scan: false } : { erledigt_am: null, erledigt_von: null, per_scan: false })
      .eq("id", punktId);
    neu(plan.id, plan.termin_id);
    return { status: "ok" };
  });
}

/** Signierte Upload-Adresse in den privaten Speicher „ablauf“: Fotos aus der Werkstatt, Scans aus dem Büro. */
export async function ablaufUploadAdresse(ordner: "fotos" | "scans" | "notizen", typ: string): Promise<{ ok: true; pfad: string; url: string } | { ok: false; meldung: string }> {
  await benutzerMitRecht(ordner === "fotos" ? "werkstatt" : "termine");
  if (!ENDUNG[typ] || !["fotos", "scans", "notizen"].includes(ordner)) return { ok: false, meldung: "Dieses Dateiformat geht nicht." };
  const pfad = `${ordner}/${randomUUID()}.${ENDUNG[typ]}`;
  const { data, error } = await db().storage.from("ablauf").createSignedUploadUrl(pfad);
  if (error || !data) return { ok: false, meldung: "Upload konnte nicht vorbereitet werden. Ist die Migration „ablaufplaene“ ausgeführt?" };
  return { ok: true, pfad, url: data.signedUrl };
}

export async function punktFoto(punktId: string, pfad: string): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!PFAD.test(pfad) || !pfad.startsWith("fotos/")) return { status: "fehler", meldung: "Ungültige Datei." };
    const { plan } = await punktMitPlan(punktId, b);
    await db().from("ablauf_fotos").insert({ punkt_id: punktId, pfad, erstellt_von: b.id });
    neu(plan.id, plan.termin_id);
    return { status: "ok", meldung: "Foto gespeichert." };
  });
}

export async function kommentarAnlegen(planId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const p = await planMitZugriff(planId, b);
    const inhalt = text(fd, "text", 2000);
    if (!inhalt) return { status: "fehler", meldung: "Bitte etwas schreiben." };
    await db().from("ablauf_kommentare").insert({ plan_id: planId, profil_id: b.id, text: inhalt });
    neu(planId, p.termin_id);
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/**
 * Plan abschließen. Aus der Werkstatt geht ein Push ans Büro. Offene Punkte bleiben offen stehen (der Dialog
 * hat vorher gefragt), damit man später sieht, was ausgelassen wurde.
 */
export async function ablaufAbschliessen(planId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const p = await planMitZugriff(planId, b);
    if (p.erledigt_am) return { status: "ok", meldung: "Schon abgeschlossen." };
    await abschliessen(p, b.id, "app");
    if (b.rolle === "mitarbeiter") {
      await pushSenden({ rollen: ["inhaber", "buero"] }, { titel: `Ablaufplan erledigt: ${planNummer(p)}`, text: `${p.titel} · ${b.name || b.email}`, url: `/app/ablaufplaene/${p.id}`, thema: "werkstatt" });
    }
    return { status: "ok", meldung: "Abgeschlossen." };
  });
}

async function abschliessen(p: Ablaufplan, von: string | null, wie: "app" | "scan") {
  await db().from("ablaufplaene").update({ erledigt_am: new Date().toISOString(), erledigt_von: von }).eq("id", p.id).is("erledigt_am", null);
  const { data } = await db().from("ablauf_punkte").select("erledigt_am").eq("plan_id", p.id);
  const offen = (data ?? []).filter((x) => !x.erledigt_am).length;
  await Promise.all([
    p.termin_id ? verlauf("termin", p.termin_id, `Ablaufplan ${planNummer(p)} abgeschlossen${wie === "scan" ? " (eingescanntes Blatt)" : ""}${offen ? `, ${offen} Punkte offen` : ""}`, von) : null,
    melden("ablauf.erledigt", { plan_id: p.id, nummer: p.nummer, termin_id: p.termin_id, offen, wie }),
  ]);
  neu(p.id, p.termin_id);
}

export async function ablaufOeffnen(planId: string): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    const p = await planMitZugriff(planId, b);
    await db().from("ablaufplaene").update({ erledigt_am: null, erledigt_von: null }).eq("id", planId);
    neu(planId, p.termin_id);
    return { status: "ok", meldung: "Wieder offen." };
  });
}

export async function ablaufLoeschen(planId: string): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    const p = await planMitZugriff(planId, b);
    // Dateien im Speicher gehen mit (Fotos, Scans); die Zeilen löscht die Datenbank über den Fremdschlüssel.
    const [{ data: fotos }, { data: scans }] = await Promise.all([
      db().from("ablauf_fotos").select("pfad, punkt:ablauf_punkte!inner(plan_id)").eq("punkt.plan_id", planId),
      db().from("ablauf_scans").select("pfad, notizen_pfad").eq("plan_id", planId),
    ]);
    await db().from("ablaufplaene").delete().eq("id", planId);
    const pfade = [...(fotos ?? []).map((f) => f.pfad as string), ...(scans ?? []).flatMap((s) => [s.pfad as string, s.notizen_pfad as string | null])].filter((x): x is string => Boolean(x));
    if (pfade.length) await db().storage.from("ablauf").remove(pfade);
    if (p.termin_id) await verlauf("termin", p.termin_id, `Ablaufplan ${planNummer(p)} gelöscht`, b.id);
    neu(planId, p.termin_id);
    ziel = p.termin_id ? `/admin/termine/${p.termin_id}` : "/admin/ablaufplaene";
    return { status: "ok" };
  });
  if (ziel) redirect(await amOrt(ziel));
  return e;
}

// ---------------------------------------------------------------------------
// Eingescannte Blätter
// ---------------------------------------------------------------------------

export type ScanVorlage = {
  plan: { id: string; nummer: string; titel: string; erledigt: boolean };
  seite: number;
  seiten: number;
  layout: DruckSeite;
  gedruckt: string;
  punkte: { id: string; text: string; erledigt: boolean; per_scan: boolean }[];
};

/**
 * Zum QR-Code auf dem Blatt: wo die Kästen dieser Seite stehen und welche Punkte dazugehören. Eingescannt wird
 * am Plan selbst (Werkstatt-App): Ein Blatt eines anderen Plans wird abgewiesen, damit nichts am falschen Plan
 * abgehakt wird.
 */
export async function scanVorlage(druckId: string, seite: number, planId: string): Promise<{ ok: true; vorlage: ScanVorlage } | { ok: false; meldung: string }> {
  try {
    await benutzerMitRecht("termine");
    const d = await druckLaden(druckId);
    if (!d) return { ok: false, meldung: "Zu diesem QR-Code gibt es keinen Ausdruck (mehr). Wurde der Plan gelöscht?" };
    if (d.plan_id !== planId) {
      const anderer = await planLaden(d.plan_id);
      return { ok: false, meldung: anderer ? `Dieses Blatt gehört zu ${planNummer(anderer)} (${anderer.titel}), nicht zu diesem Ablaufplan. Bitte dort einscannen.` : "Dieses Blatt gehört zu einem anderen Ablaufplan." };
    }
    const layout = d.layout.seiten[seite - 1];
    if (!layout) return { ok: false, meldung: `Seite ${seite} gehört nicht zu diesem Ausdruck.` };
    const [p, { data: dr }, { data: punkte }] = await Promise.all([
      planLaden(d.plan_id),
      db().from("ablauf_drucke").select("erstellt_am").eq("id", druckId).single(),
      db().from("ablauf_punkte").select("id, text, erledigt_am, per_scan").eq("plan_id", d.plan_id),
    ]);
    if (!p) return { ok: false, meldung: "Der Ablaufplan ist gelöscht." };
    // In der Reihenfolge des Blatts; Punkte, die seit dem Drucken gelöscht wurden, fallen weg
    const nachId = new Map(((punkte ?? []) as { id: string; text: string; erledigt_am: string | null; per_scan: boolean }[]).map((x) => [x.id, x]));
    return {
      ok: true,
      vorlage: {
        plan: { id: p.id, nummer: planNummer(p), titel: p.titel, erledigt: Boolean(p.erledigt_am) },
        seite,
        seiten: d.layout.seiten.length,
        layout: { ...layout, kaesten: layout.kaesten.filter((k) => nachId.has(k.id)) },
        gedruckt: datum((dr as { erstellt_am: string }).erstellt_am),
        punkte: layout.kaesten.flatMap((k) => {
          const x = nachId.get(k.id);
          return x ? [{ id: x.id, text: x.text, erledigt: Boolean(x.erledigt_am), per_scan: x.per_scan }] : [];
        }),
      },
    };
  } catch (error) {
    return { ok: false, meldung: error instanceof Error ? error.message : "Das hat nicht geklappt." };
  }
}

/**
 * Was auf einem eingelesenen Blatt angekreuzt war, übernehmen (nach Durchsicht im Browser). Angekreuzt wird
 * erledigt, als „laut Blatt“ und der Person am Plan zugeschrieben. Leer lässt in der App gesetzte Haken stehen
 * und nimmt nur frühere Haken vom Blatt zurück. „Alle Punkte erledigt“ schließt den Plan ab.
 */
export async function scanUebernehmen(
  planId: string,
  druckId: string,
  seite: number,
  eingabe: { haken: Record<string, boolean>; fertig: boolean; pfad: string; notizenPfad: string | null; ergebnis: Record<string, unknown> },
): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("termine");
    const v = await scanVorlage(druckId, seite, planId);
    if (!v.ok) return { status: "fehler", meldung: v.meldung };
    if (!PFAD.test(eingabe.pfad) || (eingabe.notizenPfad && !PFAD.test(eingabe.notizenPfad))) return { status: "fehler", meldung: "Ungültige Datei." };
    const p = (await planLaden(v.vorlage.plan.id))!;
    const wer = p.termin ? p.termin.zugewiesen_an : p.zugewiesen_an;
    const jetzt = new Date().toISOString();
    let neuErledigt = 0;
    let zurueck = 0;
    for (const punkt of v.vorlage.punkte) {
      const an = eingabe.haken[punkt.id];
      if (an === undefined) continue;
      if (an && !punkt.erledigt) {
        neuErledigt++;
        await db().from("ablauf_punkte").update({ erledigt_am: jetzt, erledigt_von: wer, per_scan: true }).eq("id", punkt.id);
      } else if (!an && punkt.erledigt && punkt.per_scan) {
        zurueck++;
        await db().from("ablauf_punkte").update({ erledigt_am: null, erledigt_von: null, per_scan: false }).eq("id", punkt.id);
      }
    }
    await db()
      .from("ablauf_scans")
      .insert({ plan_id: p.id, druck_id: druckId, seite, pfad: eingabe.pfad, notizen_pfad: eingabe.notizenPfad, ergebnis: { ...eingabe.ergebnis, haken: eingabe.haken, fertig: eingabe.fertig }, erstellt_von: b.id });
    await Promise.all([
      p.termin_id ? verlauf("termin", p.termin_id, `Ablaufplan ${planNummer(p)}: Seite ${seite} eingescannt, ${neuErledigt} Punkte abgehakt`, b.id) : null,
      melden("ablauf.eingescannt", { plan_id: p.id, nummer: p.nummer, termin_id: p.termin_id, seite, abgehakt: neuErledigt, zurueckgenommen: zurueck }),
    ]);
    if (eingabe.fertig && !p.erledigt_am) await abschliessen(p, wer, "scan");
    neu(p.id, p.termin_id);
    return {
      status: "ok",
      meldung: `${planNummer(p)}, Seite ${seite}: ${neuErledigt === 1 ? "1 Punkt" : `${neuErledigt} Punkte`} abgehakt${zurueck ? `, ${zurueck} zurückgenommen` : ""}${eingabe.fertig && !p.erledigt_am ? ", Plan abgeschlossen" : ""}.`,
      daten: { planId: p.id },
    };
  });
}

