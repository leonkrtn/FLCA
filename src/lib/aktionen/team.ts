"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { type Benutzer, benutzerMitRecht, PASSWORT_WECHSELN, STARTPASSWORT } from "../auth";
import { ENV } from "../env";
import { melden } from "../ereignisse";
import { type Ergebnis, ja, text, zahl } from "../forms";
import { amOrt } from "../ort";
import { sicher } from "../sicher";
import { mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { einstellungen, einstellungenSpeichern, type Fenster } from "../einstellungen";
import { mailer } from "../services/email";
import { pushSenden } from "../services/push";
import { darf, darfPersonalVon, type Rolle } from "../rollen";
import { ausstempelNotiz, feierabend, zeitpunkt } from "../ausstempeln";
import { abstandM, abstandText, vorOrt } from "../standort";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { nachAbwesenheitUmverteilen, PlanungsWarnung, terminLaden, uebernehmen } from "../termine";
import { weich } from "../fehler";
import { istPlanbar, loeschHindernisse } from "../mitarbeiter";
import { mailNamePruefen } from "../mail/postfach";
import { zeitStarten, zeitStoppen } from "../werkstatt";
import { nachFertig } from "../auftrag";
import { berlin, berlinDatum, berlinUhrzeit, istDatum, plusTage } from "../zeit";

const ROLLEN: Rolle[] = ["inhaber", "buero", "mitarbeiter"];
const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Koordinate als Dezimalzahl: Punkt oder Komma, nie Tausendertrennung („8.789“ ist 8,789 und nicht 8789). */
function koordinate(fd: FormData, name: string): number | null {
  const t = text(fd, name, 30).replace(",", ".");
  const n = t ? Number(t) : NaN;
  return Number.isFinite(n) ? n : null;
}

function neu() {
  revalidatePath("/admin/mitarbeiter", "layout");
  revalidatePath("/admin/kalender");
  revalidatePath("/team", "layout");
  revalidatePath("/app", "layout");
}

/** Elternzeit und lange Krankheit passen hinein; länger ist es ein Tippfehler im Jahr. */
const ABWESENHEIT_MAX_TAGE = 1100;

/** Kürzer lässt Supabase nicht zu; das Startpasswort gilt ohnehin nur bis zur ersten Anmeldung. */
const STARTPASSWORT_MIN = 8;

/** Fehler des Auth-Servers beim Anlegen oder Ändern eines Kontos in eine Meldung für den Inhaber übersetzen. */
function kontoFehler(error: { code?: string; message: string }): string {
  if (error.code === "email_exists" || /already/i.test(error.message)) {
    return "Diese Adresse hat schon ein Konto. Auf der Seite der Person lässt sich ein neues Startpasswort vergeben.";
  }
  if (error.code === "weak_password") return "Das Startpasswort ist zu schwach. Bitte ein längeres wählen.";
  if (error.code === "over_email_send_rate_limit") return "Supabase verschickt gerade keine Mails mehr. Bitte stattdessen ein Startpasswort vergeben.";
  return error.message;
}

/**
 * Neue Person anlegen, entweder mit Startpasswort (ohne Mail, das Passwort gibt der Inhaber selbst weiter und es
 * muss beim ersten Anmelden ersetzt werden) oder mit Einladungsmail von Supabase. Das Profil bekommt die Rolle sofort.
 */
export async function einladen(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("benutzer");
    const email = text(fd, "email", 160).toLowerCase();
    const name = text(fd, "name", 120);
    const rolle = text(fd, "rolle") as Rolle;
    const mitPasswort = text(fd, "zugang") !== "einladung";
    const startpasswort = typeof fd.get("startpasswort") === "string" ? (fd.get("startpasswort") as string).trim() : "";
    if (!email || !name || !ROLLEN.includes(rolle)) return { status: "fehler", meldung: "Bitte Name, E-Mail und Rolle angeben." };
    if (mitPasswort && startpasswort.length < STARTPASSWORT_MIN) {
      const meldung = `Bitte ein Startpasswort mit mindestens ${STARTPASSWORT_MIN} Zeichen eingeben.`;
      return { status: "fehler", meldung, fehler: { startpasswort: meldung } };
    }
    // Vor dem Anlegen, sonst steht das Konto schon und nur das Postfach kollidiert
    const mailFehler = await mailNamePruefen("", name, null);
    if (mailFehler) return { status: "fehler", meldung: `${mailFehler.replace(/ Bitte.*$/, "")} Bitte den Namen ergänzen (z. B. mit Initial) und später unter „Mailadresse“ anpassen.` };
    const { data, error } = mitPasswort
      ? await db().auth.admin.createUser({
          email,
          password: startpasswort,
          email_confirm: true,
          user_metadata: { name },
          app_metadata: { [PASSWORT_WECHSELN]: true, [STARTPASSWORT]: startpasswort },
        })
      : await db().auth.admin.inviteUserByEmail(email, { data: { name }, redirectTo: `${ENV.siteUrl}/login/passwort-setzen` });
    if (error || !data.user) return { status: "fehler", meldung: error ? kontoFehler(error) : "Das Konto konnte nicht angelegt werden." };
    const { error: fehler } = await db()
      .from("profile")
      .update({ name, rolle, zeiterfassung: ja(fd, "zeiterfassung"), nimmt_auftraege: istPlanbar(rolle, ja(fd, "nimmt_auftraege")) })
      .eq("id", data.user.id);
    if (fehler) throw new DbFehler(fehler);
    neu();
    return {
      status: "ok",
      meldung: mitPasswort
        ? `Konto für ${email} angelegt. Beim ersten Anmelden muss ${name.split(" ")[0]} ein eigenes Passwort festlegen.`
        : `Einladung an ${email} ist unterwegs.`,
    };
  });
}

/**
 * Neues Startpasswort für eine Person: wenn die Einladung abgelaufen ist, nie ankam oder das Passwort vergessen
 * wurde. Bestätigt die Adresse gleich mit, sonst ließe Supabase eine nie angenommene Einladung nicht anmelden.
 */
export async function startpasswortVergeben(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    if (id === b.id) return { status: "fehler", meldung: "Ihr eigenes Passwort ändern Sie über „Passwort vergessen“ auf der Anmeldeseite." };
    // Inhaber bei allen, das Büro bei Mitarbeitern (wie Deaktivieren und „Start im Team“)
    const p = await personalPerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    const startpasswort = typeof fd.get("startpasswort") === "string" ? (fd.get("startpasswort") as string).trim() : "";
    if (startpasswort.length < STARTPASSWORT_MIN) {
      const meldung = `Bitte mindestens ${STARTPASSWORT_MIN} Zeichen.`;
      return { status: "fehler", meldung, fehler: { startpasswort: meldung } };
    }
    const { error } = await db().auth.admin.updateUserById(id, {
      password: startpasswort,
      email_confirm: true,
      app_metadata: { [PASSWORT_WECHSELN]: true, [STARTPASSWORT]: startpasswort },
    });
    if (error) return { status: "fehler", meldung: kontoFehler(error) };
    neu();
    return { status: "ok", meldung: "Startpasswort gesetzt. Beim nächsten Anmelden muss ein eigenes Passwort festgelegt werden." };
  });
}

/**
 * Darf `b` die Person deaktivieren oder löschen? Inhaber und Büro dürfen das (Recht `team`), das Büro aber nur bei
 * Mitarbeitern: Sonst könnte es den Inhaber oder sich gegenseitig aussperren. Niemand trifft sich selbst.
 */
async function verwaltbarePerson(b: { id: string; rolle: Rolle | null }, id: string): Promise<{ name: string; aktiv: boolean } | string> {
  if (!UUID.test(id)) return "Person nicht gefunden.";
  if (id === b.id) return "Das eigene Konto lässt sich hier nicht deaktivieren oder löschen.";
  const { data: p } = await db().from("profile").select("name, email, rolle, aktiv").eq("id", id).maybeSingle();
  if (!p) return "Person nicht gefunden.";
  if (b.rolle !== "inhaber" && p.rolle && p.rolle !== "mitarbeiter") return "Konten von Inhaber und Büro kann nur der Inhaber deaktivieren oder löschen.";
  return { name: p.name || p.email, aktiv: p.aktiv };
}

/**
 * Darf `b` die Personalsachen dieser Person ändern (Stammdaten, Zugang, Zeiterfassung)? Der Inhaber bei allen, das
 * Büro bei Mitarbeitern genauso (`darfPersonalVon`). Gibt die heutige Rolle der Person zurück oder die Meldung.
 */
async function personalPerson(b: { id: string; rolle: Rolle | null }, id: string): Promise<{ rolle: Rolle | null } | string> {
  if (!UUID.test(id)) return "Person nicht gefunden.";
  const { data: p } = await db().from("profile").select("rolle").eq("id", id).maybeSingle();
  if (!p) return "Person nicht gefunden.";
  const rolle = (p.rolle as Rolle | null) ?? null;
  if (!darfPersonalVon(b.rolle, { rolle, eigen: id === b.id })) return "Personalsachen von Inhaber und Büro ändert nur der Inhaber.";
  return { rolle };
}

/**
 * Wer geht, verliert seine künftigen Termine (an passende Kollegen, sonst „ohne Mitarbeiter“), die laufende
 * Stempeluhr endet jetzt und Pushs aufs Handy hören auf. Vor dem Deaktivieren, solange die Person noch zählt.
 */
async function abziehen(id: string, vonBenutzer: string): Promise<{ umverteilt: number; offen: number }> {
  const heute = berlinDatum();
  const { umverteilt, offen } = await nachAbwesenheitUmverteilen(id, { von: heute, bis: plusTage(heute, 3650) }, vonBenutzer, new Map(), "Ausscheiden");
  const { data: laufend } = await db().from("zeiteintraege").select("*").eq("profil_id", id).is("ende", null).maybeSingle();
  if (laufend) {
    const jetzt = new Date();
    const pause = laufend.pause_seit ? { pause_minuten: (laufend.pause_minuten ?? 0) + pausenMinuten(laufend.pause_seit, jetzt), pause_seit: null } : {};
    await db().from("zeiteintraege").update({ ende: jetzt.toISOString(), ...pause }).eq("id", laufend.id);
  }
  await zeitStoppen(id);
  await db().from("push_abos").delete().eq("profil_id", id);
  return { umverteilt, offen };
}

const terminText = ({ umverteilt, offen }: { umverteilt: number; offen: number }) =>
  [umverteilt ? `${umverteilt} ${umverteilt === 1 ? "Termin ging" : "Termine gingen"} an Kollegen` : "", offen ? `${offen} ${offen === 1 ? "steht" : "stehen"} jetzt ohne Mitarbeiter im Kalender` : ""]
    .filter(Boolean)
    .join(", ");

/** Person deaktivieren: kein Anmelden mehr, fällt aus Planung und Listen; Zeiten, Urlaub und Mails bleiben. */
export async function personDeaktivieren(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const p = await verwaltbarePerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    if (!p.aktiv) return { status: "ok", meldung: `${p.name} ist schon deaktiviert.` };
    const termine = await abziehen(id, b.id);
    await db().from("profile").update({ aktiv: false }).eq("id", id);
    neu();
    const folgen = terminText(termine);
    return { status: "ok", meldung: `${p.name} ist deaktiviert und kann sich nicht mehr anmelden. Zu finden unter Einstellungen → Deaktivierte Konten.${folgen ? ` ${folgen}.` : ""}` };
  });
}

export async function personAktivieren(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const p = await verwaltbarePerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    await db().from("profile").update({ aktiv: true }).eq("id", id);
    neu();
    return { status: "ok", meldung: `${p.name} ist wieder aktiv und kann sich anmelden.` };
  });
}

/**
 * Person ganz löschen (Konto, Wochenplan, Fähigkeiten). Nur wenn nichts daran hängt, was aufbewahrt werden muss
 * (`loeschHindernisse`); sonst bleibt Deaktivieren. Vergangene Termine behalten ihren Inhalt, nur ohne Namen.
 */
export async function personLoeschen(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  const ergebnis = await sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const p = await verwaltbarePerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    const hindernisse = await loeschHindernisse(id);
    if (hindernisse.length) {
      return { status: "fehler", meldung: `${p.name} hat ${hindernisse.join(", ")}. Das muss aufbewahrt werden, deshalb bitte nur deaktivieren.` };
    }
    await abziehen(id, b.id);
    // Löscht über den Fremdschlüssel auch das Profil samt Wochenplan, Ausnahmen und Fähigkeiten
    const { error } = await db().auth.admin.deleteUser(id);
    if (error) throw error;
    neu();
    return { status: "ok", meldung: `${p.name} ist gelöscht.` };
  });
  // Deaktivierte stehen nur unter Einstellungen; von dort gelöscht bleibt man dort
  if (ergebnis.status === "ok") redirect(await amOrt(fd.get("zurueck") === "konten" ? "/admin/einstellungen?bereich=konten" : "/admin/mitarbeiter?ansicht=personen"));
  return ergebnis;
}

/** Telefonnummer einer Person (für WhatsApp „Start im Team“). Inhaber und Büro, das Büro nur bei Mitarbeitern. */
export async function telefonSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    // Die eigene Nummer darf jeder eintragen; für andere gelten dieselben Regeln wie beim Deaktivieren
    const p = id === b.id ? null : await verwaltbarePerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    const telefon = text(fd, "telefon", 40);
    if (telefon && telefon.replace(/\D/g, "").length < 6) return { status: "fehler", meldung: "Bitte eine vollständige Handynummer eingeben.", fehler: { telefon: "Unvollständig" } };
    await db().from("profile").update({ telefon }).eq("id", id);
    neu();
    return { status: "ok", meldung: telefon ? "Telefonnummer gespeichert." : "Telefonnummer entfernt." };
  });
}

/**
 * Personalsachen (Name, Mailadresse, Urlaubsanspruch, Zeiterfassung, Rolle): der Inhaber bei allen, das Büro bei
 * Mitarbeitern. Die Rolle ändert nur der Inhaber, sonst könnte das Büro jemanden zum Inhaber machen.
 */
export async function profilSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const p = await personalPerson(b, id);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    // Das Büro schickt keine Rolle mit (Feld gesperrt); die bisherige bleibt, auch „noch nicht freigeschaltet“
    const rolleAendern = darf(b.rolle, "personal");
    const rolle = rolleAendern ? (text(fd, "rolle") as Rolle) : p.rolle;
    if (rolleAendern && !ROLLEN.includes(rolle as Rolle)) return { status: "fehler", meldung: "Ungültige Rolle." };
    if (id === b.id && rolle !== "inhaber") return { status: "fehler", meldung: "Sie können sich nicht selbst die Inhaber-Rolle nehmen." };
    const name = text(fd, "name", 120);
    // Leer = vorname.nachname aus dem Namen
    const mailName = text(fd, "mail_name", 64).toLowerCase().replace(/@.*$/, "") || null;
    const mailFehler = await mailNamePruefen(id, name, mailName);
    if (mailFehler) return { status: "fehler", meldung: mailFehler, fehler: { mail_name: mailFehler } };
    const { error } = await db()
      .from("profile")
      .update({
        name,
        mail_name: mailName,
        // telefon nur über telefonSpeichern (darf auch das Büro)
        ...(rolleAendern && { rolle }),
        // aktiv nur über personDeaktivieren/personAktivieren: Dort gehen auch Termine und Stempeluhr mit
        zeiterfassung: ja(fd, "zeiterfassung"),
        // Mitarbeiter sind immer planbar; das entscheidet die Werkstatt, nicht die Person
        nimmt_auftraege: istPlanbar(rolle, ja(fd, "nimmt_auftraege")),
        urlaubstage: Math.round(zahl(fd, "urlaubstage") ?? 0),
      })
      .eq("id", id);
    if (error) throw new DbFehler(error);
    neu();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/** Inhaber oder Büro in der Werkstatt einplanen (Mitarbeiter sind es immer). Darf auch das Büro. */
export async function einplanenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("team");
    const { data: p } = await db().from("profile").select("rolle").eq("id", id).maybeSingle();
    if (!p) return { status: "fehler", meldung: "Person nicht gefunden." };
    const an = istPlanbar(p.rolle, ja(fd, "nimmt_auftraege"));
    await db().from("profile").update({ nimmt_auftraege: an }).eq("id", id);
    neu();
    return { status: "ok", meldung: an ? "Wird in der Werkstatt eingeplant." : "Wird nicht mehr eingeplant." };
  });
}

/**
 * Arbeitszeiten als Wochenplan (je Tag bis zu zwei Zeitfenster). Mit „wechselnde Wochen“ gibt es zwei Pläne:
 * einen für gerade und einen für ungerade Kalenderwochen (z. B. jeder zweite Samstag).
 */
export async function arbeitszeitenSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("team");
    const wechsel = ja(fd, "wechsel");
    const plaene: [string, "jede" | "gerade" | "ungerade"][] = wechsel ? [["a", "gerade"], ["b", "ungerade"]] : [["a", "jede"]];
    const zeilen: { profil_id: string; wochentag: number; beginn: string; ende: string; woche: string }[] = [];
    for (const [plan, woche] of plaene) {
      for (let t = 1; t <= 7; t++) {
        for (const n of [1, 2]) {
          const a = text(fd, `${plan}_t${t}_${n}_von`, 5);
          const e = text(fd, `${plan}_t${t}_${n}_bis`, 5);
          if (!a && !e) continue;
          if (!UHR.test(a) || !UHR.test(e)) return { status: "fehler", meldung: "Bitte bei jedem Zeitfenster Beginn und Ende angeben." };
          if (e <= a) return { status: "fehler", meldung: "Ein Zeitfenster endet vor seinem Beginn." };
          zeilen.push({ profil_id: id, wochentag: t, beginn: a, ende: e, woche });
        }
      }
    }
    await db().from("arbeitszeiten").delete().eq("profil_id", id);
    if (zeilen.length) {
      const { error } = await db().from("arbeitszeiten").insert(zeilen);
      if (error) throw new DbFehler(error);
    }
    neu();
    return { status: "ok", meldung: "Arbeitszeiten gespeichert. Freie Termine auf der Website richten sich sofort danach." };
  });
}

/** Zeitfenster aus Feldern „von_1/bis_1/von_2/bis_2“; null bei Fehler. */
function fensterAus(fd: FormData): Fenster[] | null {
  const f: Fenster[] = [];
  for (const n of [1, 2]) {
    const a = text(fd, `von_${n}`, 5);
    const e = text(fd, `bis_${n}`, 5);
    if (!a && !e) continue;
    if (!UHR.test(a) || !UHR.test(e) || e <= a) return null;
    f.push([a, e]);
  }
  return f.sort((x, y) => x[0].localeCompare(y[0]));
}

/** Abweichende Arbeitszeit an einem Datum; ohne Zeiten = an dem Tag frei. */
export async function ausnahmeSpeichern(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("team");
    const datum = text(fd, "datum", 10);
    const bis = text(fd, "datum_bis", 10) || datum;
    if (!istDatum(datum) || !istDatum(bis) || bis < datum) return { status: "fehler", meldung: "Bitte ein gültiges Datum angeben." };
    const fenster = fensterAus(fd);
    if (!fenster) return { status: "fehler", meldung: "Bitte die Zeiten prüfen (Beginn vor Ende)." };
    const tage: string[] = [];
    // Ein Zeitraum (z. B. eine Woche nur vormittags) wird zu einer Ausnahme je Tag, höchstens zwei Monate.
    for (let d = datum; d <= bis && tage.length < 62; d = plusTage(d, 1)) tage.push(d);
    const { error } = await db()
      .from("arbeitszeit_ausnahmen")
      .upsert(tage.map((d) => ({ profil_id: id, datum: d, fenster, notiz: text(fd, "notiz", 200) })), { onConflict: "profil_id,datum" });
    if (error) throw new DbFehler(error);
    neu();
    return { status: "ok", meldung: fenster.length ? "Abweichende Zeit gespeichert." : "Als frei eingetragen." };
  });
}

export async function ausnahmeLoeschen(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("team");
    await db().from("arbeitszeit_ausnahmen").delete().eq("id", id);
    neu();
    return { status: "ok", meldung: "Gelöscht. Es gilt wieder der Wochenplan." };
  });
}

/**
 * Was eine Person machen darf: Häkchen = darf. Gespeichert wird, was sie NICHT darf, damit neue Leistungen
 * automatisch für alle gelten. `profil` = eine Person (Personenseite), sonst die ganze Matrix (Übersicht).
 */
export async function faehigkeitenSpeichern(profil: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("team");
    const leistungen = fd.getAll("leistungen").filter((x): x is string => typeof x === "string" && UUID.test(x));
    const personen = profil ? [profil] : fd.getAll("personen").filter((x): x is string => typeof x === "string" && UUID.test(x));
    if (!leistungen.length || !personen.length) return { status: "fehler", meldung: "Nichts zu speichern." };
    const gesperrt = personen.flatMap((p) => leistungen.filter((l) => !ja(fd, `darf_${p}_${l}`)).map((l) => ({ profil_id: p, leistung_id: l })));
    await db().from("leistung_sperren").delete().in("profil_id", personen).in("leistung_id", leistungen);
    if (gesperrt.length) {
      const { error } = await db().from("leistung_sperren").insert(gesperrt);
      if (error) throw new DbFehler(error);
    }
    neu();
    return { status: "ok", meldung: "Fähigkeiten gespeichert." };
  });
}

/**
 * Gilt eine Abwesenheit, gehen die Termine der Person an andere (siehe termine.ts). `vorgaben`: auf der
 * Antragsseite gewählt, wer welchen Termin übernimmt.
 */
async function abwesenheitWirkt(
  a: { profil_id: string; art: string; von: string; bis: string; von_zeit: string | null; bis_zeit: string | null },
  von: string | null,
  vorgaben?: Map<string, string | null>,
) {
  const { umverteilt, offen, abweichend } = await nachAbwesenheitUmverteilen(a.profil_id, a, von, vorgaben);
  after(() => melden("abwesenheit.eingetragen", { ...a, termine_umverteilt: umverteilt, termine_ohne_mitarbeiter: offen }));
  if (!umverteilt && !offen) return "";
  return [
    umverteilt ? ` ${umverteilt} ${umverteilt === 1 ? "Termin" : "Termine"} an Kollegen gegeben.` : "",
    offen ? ` ${offen} ${offen === 1 ? "Termin braucht" : "Termine brauchen"} jemand Neues (Kalender).` : "",
    abweichend ? ` ${abweichend === 1 ? "Eine Wahl passte" : `${abweichend} Wahlen passten`} inzwischen nicht mehr und ${abweichend === 1 ? "wurde" : "wurden"} automatisch vergeben.` : "",
  ].join("");
}

/**
 * Wer welchen Termin übernimmt, aus der Antragsseite: Feld `person_<Termin>` mit einer Person oder leer (ohne
 * Mitarbeiter lassen). Nur wer eingeplant wird und aktiv ist; alles andere fällt weg und wird automatisch verteilt.
 */
async function vorgabenAus(fd: FormData, ausser: string): Promise<Map<string, string | null>> {
  const roh = [...fd.entries()].flatMap(([k, v]) => {
    const id = k.startsWith("person_") ? k.slice(7) : "";
    return UUID.test(id) && typeof v === "string" && (v === "" || UUID.test(v)) ? [[id, v || null] as const] : [];
  });
  if (!roh.length) return new Map();
  const { data } = await db().from("profile").select("id").eq("aktiv", true).eq("nimmt_auftraege", true);
  const planbar = new Set((data ?? []).map((p) => p.id as string));
  return new Map(roh.filter(([, p]) => p === null || (p !== ausser && planbar.has(p))));
}

export async function abwesenheitEntscheiden(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const status = fd.get("entscheidung") === "genehmigt" ? "genehmigt" : "abgelehnt";
    const { data } = await db()
      .from("abwesenheiten")
      .update({ status, entschieden_von: b.id })
      .eq("id", id)
      .eq("status", "beantragt")
      .select("profil_id, art, von, bis, von_zeit, bis_zeit")
      .maybeSingle();
    if (!data) return { status: "fehler", meldung: "Der Antrag wurde schon entschieden." };
    await pushSenden({ profile: [data.profil_id] }, { titel: status === "genehmigt" ? "Urlaub genehmigt" : "Urlaub abgelehnt", text: `${data.von} bis ${data.bis}`, url: "/team/abwesenheit" });
    const zusatz = status === "genehmigt" ? await abwesenheitWirkt(data, b.id, await vorgabenAus(fd, data.profil_id)) : "";
    neu();
    return { status: "ok", meldung: (status === "genehmigt" ? "Genehmigt." : "Abgelehnt.") + zusatz };
  });
}

/**
 * Abwesenheit beantragen (Team-App) oder durch den Inhaber eintragen (für eine andere Person). Mit Uhrzeit nur
 * für einen einzelnen Tag (halber Tag, Arzttermin).
 */
export async function abwesenheitMelden(fuer: string | null, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht(fuer ? "team" : "werkstatt");
    const art = (["urlaub", "krank", "sonstiges"].includes(text(fd, "art")) ? text(fd, "art") : "urlaub") as "urlaub" | "krank" | "sonstiges";
    const von = text(fd, "von", 10);
    const bis = text(fd, "bis", 10) || von;
    if (!istDatum(von) || !istDatum(bis) || bis < von) return { status: "fehler", meldung: "Bitte einen gültigen Zeitraum angeben." };
    // Vertipptes Jahr: Krank gilt sofort und gäbe sonst alle Termine auf Jahre hinaus an Kollegen
    if (bis > plusTage(von, ABWESENHEIT_MAX_TAGE) || von < plusTage(berlinDatum(), -ABWESENHEIT_MAX_TAGE) || von > plusTage(berlinDatum(), 2 * ABWESENHEIT_MAX_TAGE)) {
      return { status: "fehler", meldung: "Bitte das Jahr prüfen: Der Zeitraum ist zu lang oder liegt zu weit weg." };
    }
    const vonZeit = text(fd, "von_zeit", 5);
    const bisZeit = text(fd, "bis_zeit", 5);
    const stunden = Boolean(vonZeit || bisZeit);
    if (stunden && (!UHR.test(vonZeit) || !UHR.test(bisZeit) || bisZeit <= vonZeit)) return { status: "fehler", meldung: "Bitte bei einem halben Tag Beginn und Ende angeben." };
    if (stunden && bis !== von) return { status: "fehler", meldung: "Mit Uhrzeit geht es nur für einen einzelnen Tag." };
    const profil = fuer ?? b.id;
    const status = fuer || art === "krank" ? "genehmigt" : "beantragt";
    const zeile = { profil_id: profil, art, von, bis, von_zeit: stunden ? vonZeit : null, bis_zeit: stunden ? bisZeit : null };
    const notiz = text(fd, "notiz", 500);
    const { data: angelegt, error } = await db().from("abwesenheiten").insert({ ...zeile, status, notiz, entschieden_von: fuer ? b.id : null }).select("id").single();
    if (error) throw new DbFehler(error);
    // Ein Antrag öffnet sich mit Kollegen und Aufträgen im Zeitraum; eine Krankmeldung gilt schon und gehört in die Übersicht.
    const ansehen = status === "beantragt" ? `/admin/mitarbeiter/antrag/${angelegt.id}` : "/admin/mitarbeiter?ansicht=urlaub";
    const zeitraum = `${von}${bis !== von ? ` bis ${bis}` : ""}${stunden ? `, ${vonZeit}–${bisZeit} Uhr` : ""}`;
    // Krank gilt sofort: Termine gehen an Kollegen, bevor das Büro Bescheid bekommt, damit der Push sagt, was offen ist.
    const zusatz = status === "genehmigt" ? await abwesenheitWirkt(zeile, fuer ? b.id : null) : "";
    if (!fuer) {
      const e = await einstellungen();
      const { firma } = e;
      const titel = mailTexte(e, art === "krank" ? "intern_krank" : "intern_antrag", { person: b.name || b.email, art: art === "urlaub" ? "Urlaub" : "frei" }).betreff;
      await Promise.all([
        pushSenden({ rollen: ["inhaber", "buero"] }, { titel, text: `${zeitraum}${zusatz}`, url: zusatz.includes("jemand Neues") ? "/app/team#ohne-mitarbeiter" : status === "beantragt" ? `/app/team/antrag/${angelegt.id}` : "/app/team", thema: "team" }),
        mailer().senden({
          an: firma.email,
          betreff: titel,
          ...(await mail(firma, {
            signatur: false,
            bausteine: [
              { art: "fakten", zeilen: [["Wann", zeitraum], ["Notiz", notiz || "–"], ...(zusatz ? [["Termine", zusatz.trim()] as [string, string]] : [])] },
              { art: "link", text: status === "beantragt" ? "Antrag ansehen" : "Bei den Mitarbeitern ansehen", url: `${ENV.siteUrl}${ansehen}` },
            ],
          })),
        }),
        melden("abwesenheit.beantragt", { profil_id: profil, art, von, bis, von_zeit: zeile.von_zeit, bis_zeit: zeile.bis_zeit }),
      ]);
    }
    neu();
    return { status: "ok", meldung: (art === "krank" ? "Gute Besserung. Die Meldung ist raus." : fuer ? "Eingetragen." : "Beantragt. Sie bekommen Bescheid.") + (fuer ? zusatz : "") };
  });
}

/** Eigenen, noch nicht entschiedenen Antrag zurückziehen (Team-App). */
export async function abwesenheitZurueckziehen(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data } = await db().from("abwesenheiten").delete().eq("id", id).eq("profil_id", b.id).eq("status", "beantragt").select("art, von, bis");
    if (!data?.length) return { status: "fehler", meldung: "Der Antrag ist schon entschieden. Bitte im Büro melden." };
    after(() =>
      pushSenden({ rollen: ["inhaber", "buero"] }, { titel: `${b.name || b.email} zieht den Antrag zurück`, text: `${data[0].von} bis ${data[0].bis}`, url: "/app/team", thema: "team" }),
    );
    neu();
    return { status: "ok", meldung: "Zurückgezogen." };
  });
}

export async function abwesenheitLoeschen(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    await benutzerMitRecht("team");
    await db().from("abwesenheiten").delete().eq("id", id);
    neu();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

/** Standort der Werkstatt für „Ein- bzw. Ausstempeln nur vor Ort“. */
export async function standortSpeichern(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    await benutzerMitRecht("einstellungen");
    const lat = koordinate(fd, "lat");
    const lng = koordinate(fd, "lng");
    const nurVorOrt = ja(fd, "nurVorOrt");
    const ausNurVorOrt = ja(fd, "ausNurVorOrt");
    const gueltig = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    if ((nurVorOrt || ausNurVorOrt) && !gueltig) return { status: "fehler", meldung: "Bitte zuerst den Standort der Werkstatt angeben (Breite und Länge)." };
    await einstellungenSpeichern("standort", {
      nurVorOrt,
      ausNurVorOrt,
      lat: gueltig ? lat : null,
      lng: gueltig ? lng : null,
      radiusM: Math.min(Math.max(Math.round(zahl(fd, "radiusM") ?? 150), 30), 2000),
    });
    neu();
    return { status: "ok", meldung: "Gespeichert." };
  });
}

/**
 * Wo das Handy beim Stempeln ist, falls für diese Richtung geprüft wird. `abstand` ist null, wenn nicht geprüft
 * wird oder das Handy keinen Standort geschickt hat; `ausserhalb` heißt: geprüft und nicht nachweislich vor Ort.
 */
async function ortLesen(fd: FormData, art: "kommt" | "geht"): Promise<{ abstand: number | null; ausserhalb: boolean }> {
  const { standort } = await einstellungen();
  const gilt = art === "kommt" ? standort.nurVorOrt : standort.ausNurVorOrt;
  if (!gilt || standort.lat === null || standort.lng === null) return { abstand: null, ausserhalb: false };
  const lat = koordinate(fd, "lat");
  const lng = koordinate(fd, "lng");
  if (lat === null || lng === null) return { abstand: null, ausserhalb: true };
  const abstand = abstandM({ lat, lng }, { lat: standort.lat, lng: standort.lng });
  return { abstand, ausserhalb: !vorOrt(abstand, koordinate(fd, "genauigkeit") ?? 0, standort.radiusM) };
}

/**
 * Stempeln außerhalb der Werkstatt dem Inhaber mitteilen, damit es nicht unbemerkt bleibt. Nach der Antwort, damit
 * die Meldung am Handy nicht auf den Push wartet; gleicher tag je Person und Richtung, damit mehrfaches Tippen nur
 * eine Mitteilung hinterlässt.
 */
function ausserhalbMelden(b: Benutzer, art: "kommt" | "geht", nachricht: { titel: string; text: string }, daten: Record<string, unknown>) {
  after(() =>
    weich(
      Promise.all([
        pushSenden({ rollen: ["inhaber"] }, { ...nachricht, url: "/app/team", thema: "team", tag: `stempeln-ausserhalb-${art}-${b.id}` }),
        melden("zeit.ausserhalb", { profil_id: b.id, art, ...daten }),
      ]),
      undefined,
      `${art === "kommt" ? "Einstempeln" : "Ausstempeln"} außerhalb melden`,
    ),
  );
}

/**
 * Stempeln: kommt/geht. Nur für Personen mit eingeschalteter Zeiterfassung. Wird für die Richtung der Ort geprüft,
 * schickt das Handy seinen Standort mit und der Server entscheidet: Einstempeln ist von außerhalb gesperrt,
 * Ausstempeln geht, aber nur bestätigt (`bestaetigt=ja`), mit anpassbarer Uhrzeit, Vermerk am Eintrag und Mitteilung
 * an den Inhaber. Das gilt auch ohne Standort, sonst käme man mit gesperrter Ortung nicht aus der Zeiterfassung.
 */
export async function stempeln(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!b.zeiterfassung) return { status: "fehler", meldung: "Für Sie ist keine Zeiterfassung eingeschaltet." };
    const { data: offen } = await db().from("zeiteintraege").select("*").eq("profil_id", b.id).is("ende", null).maybeSingle();
    const bestaetigt = text(fd, "bestaetigt", 5) === "ja";
    // Was der Knopf sagte: Auf einer veralteten Seite (anderes Gerät, zweiter Tipp) stempelte „Einstempeln“ sonst aus.
    const will = text(fd, "will", 5);
    if ((will === "kommt" && offen) || (will === "geht" && !offen && !bestaetigt)) {
      neu();
      return { status: "fehler", meldung: offen ? "Du bist schon eingestempelt." : "Du bist schon ausgestempelt." };
    }
    const name = b.name || b.email;
    if (offen) {
      const ort = await ortLesen(fd, "geht");
      if (ort.ausserhalb && !bestaetigt) return { status: "fehler", meldung: "Du bist nicht in der Werkstatt. Bitte die Seite neu laden und das Ausstempeln bestätigen." };
      const jetzt = new Date();
      const f = bestaetigt ? feierabend({ beginn: new Date(offen.beginn), datum: text(fd, "datum", 10), uhr: text(fd, "uhrzeit", 5), jetzt }) : { ende: jetzt, angepasst: false };
      if ("fehler" in f) return { status: "fehler", meldung: f.fehler };
      // Läuft noch eine Pause, endet sie mit dem Ausstempeln; eine laufende Auftragszeit auch.
      const pause = offen.pause_seit ? { pause_minuten: (offen.pause_minuten ?? 0) + pausenMinuten(offen.pause_seit, f.ende), pause_seit: null } : {};
      const vermerk = bestaetigt ? { notiz: [offen.notiz, ausstempelNotiz(ort.abstand, f, jetzt)].filter(Boolean).join("; ") } : {};
      await db().from("zeiteintraege").update({ ende: f.ende.toISOString(), ...pause, ...vermerk }).eq("id", offen.id);
      await weich(zeitStoppen(b.id, undefined, f.ende), undefined, "Auftragszeit beim Ausstempeln stoppen");
      await melden("zeit.gestempelt", { profil_id: b.id, art: "geht", abstand_m: ort.abstand });
      if (bestaetigt) {
        const wo = ort.abstand === null ? "Ohne Standort" : `Etwa ${abstandText(ort.abstand)} von der Werkstatt entfernt`;
        ausserhalbMelden(
          b,
          "geht",
          {
            titel: `${name} hat ${ort.abstand === null ? "ohne Standort" : "außerhalb"} ausgestempelt`,
            text: f.angepasst ? `${wo}. Uhrzeit angepasst: Feierabend ${zeitpunkt(f.ende, jetzt)}, getippt um ${berlinUhrzeit(jetzt)} Uhr.` : `${wo}, ${berlinUhrzeit(f.ende)} Uhr.`,
          },
          { abstand_m: ort.abstand, ende: f.ende.toISOString(), angepasst: f.angepasst },
        );
      }
      neu();
      return { status: "ok", meldung: bestaetigt ? `Ausgestempelt, Feierabend ${zeitpunkt(f.ende, jetzt)}.` : "Ausgestempelt. Schönen Feierabend." };
    }
    // Zweiter Tipp auf „Ausstempeln“ im Fenster: Ohne diese Zeile würde er wieder einstempeln
    if (bestaetigt) return { status: "fehler", meldung: "Du bist schon ausgestempelt." };
    const ort = await ortLesen(fd, "kommt");
    if (ort.ausserhalb) {
      if (ort.abstand === null) return { status: "fehler", meldung: "Ohne Standort geht Einstempeln nur in der Werkstatt. Bitte die Ortung für diese App erlauben." };
      ausserhalbMelden(
        b,
        "kommt",
        { titel: `${name} will außerhalb einstempeln`, text: `Etwa ${abstandText(ort.abstand)} von der Werkstatt entfernt, ${berlinUhrzeit(new Date())} Uhr. Einstempeln wurde gesperrt.` },
        { abstand_m: ort.abstand },
      );
      return { status: "fehler", meldung: `Einstempeln geht nur in der Werkstatt. Du bist etwa ${abstandText(ort.abstand)} entfernt.` };
    }
    const { error } = await dbRoh().from("zeiteintraege").insert({ profil_id: b.id, beginn: new Date().toISOString(), ...(ort.abstand !== null && { abstand_m: ort.abstand }) });
    if (error) return { status: "fehler", meldung: "Sie sind schon eingestempelt." };
    await melden("zeit.gestempelt", { profil_id: b.id, art: "kommt", abstand_m: ort.abstand });
    neu();
    return { status: "ok", meldung: "Eingestempelt." };
  });
}

/** Pause beginnen oder beenden (nur eingestempelt). */
export async function pauseUmschalten(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data: offen } = await db().from("zeiteintraege").select("*").eq("profil_id", b.id).is("ende", null).maybeSingle();
    if (!offen) return { status: "fehler", meldung: "Erst einstempeln." };
    const will = text(fd, "will", 6);
    if ((will === "pause" && offen.pause_seit) || (will === "weiter" && !offen.pause_seit)) {
      neu();
      return { status: "fehler", meldung: offen.pause_seit ? "Die Pause läuft schon." : "Die Pause ist schon beendet." };
    }
    const jetzt = new Date();
    if (offen.pause_seit) {
      await db().from("zeiteintraege").update({ pause_minuten: (offen.pause_minuten ?? 0) + pausenMinuten(offen.pause_seit, jetzt), pause_seit: null }).eq("id", offen.id);
      await melden("zeit.pause", { profil_id: b.id, art: "ende" });
      neu();
      return { status: "ok", meldung: "Weiter geht's." };
    }
    await db().from("zeiteintraege").update({ pause_seit: jetzt.toISOString() }).eq("id", offen.id);
    // In der Pause läuft keine Zeit am Auftrag weiter
    await zeitStoppen(b.id);
    await melden("zeit.pause", { profil_id: b.id, art: "beginn" });
    neu();
    return { status: "ok", meldung: "Pause." };
  });
}

const pausenMinuten = (seit: string, jetzt: Date) => Math.max(0, Math.round((jetzt.getTime() - new Date(seit).getTime()) / 60000));

/** Zeiteintrag nachtragen oder korrigieren (Inhaber, bei Mitarbeitern auch das Büro). */
export async function zeitNachtragen(profilId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("team");
    const p = await personalPerson(b, profilId);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    const datum = text(fd, "datum", 10);
    const von = text(fd, "von", 5);
    const bis = text(fd, "bis", 5);
    if (!istDatum(datum) || !/^\d{2}:\d{2}$/.test(von) || !/^\d{2}:\d{2}$/.test(bis) || bis <= von) return { status: "fehler", meldung: "Bitte Datum, Beginn und Ende prüfen." };
    const pause = Math.max(0, Math.round(zahl(fd, "pause") ?? 0));
    await db().from("zeiteintraege").insert({ profil_id: profilId, beginn: berlin(datum, von).toISOString(), ende: berlin(datum, bis).toISOString(), notiz: text(fd, "notiz", 300) || "nachgetragen", korrigiert_von: b.id, ...(pause && { pause_minuten: pause }) });
    neu();
    return { status: "ok", meldung: "Nachgetragen." };
  });
}

export async function zeitLoeschen(id: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("team");
    const { data: z } = await db().from("zeiteintraege").select("profil_id").eq("id", id).maybeSingle();
    if (!z) return { status: "fehler", meldung: "Eintrag nicht gefunden." };
    const p = await personalPerson(b, z.profil_id as string);
    if (typeof p === "string") return { status: "fehler", meldung: p };
    await db().from("zeiteintraege").delete().eq("id", id);
    neu();
    return { status: "ok", meldung: "Gelöscht." };
  });
}

/** Status eines zugewiesenen Auftrags (Team-App). */
export async function auftragStatus(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const status = text(fd, "status");
    if (!["offen", "in_arbeit", "fertig"].includes(status)) return { status: "fehler", meldung: "Ungültig." };
    let q = db().from("termine").update({ auftrag_status: status }).eq("id", terminId);
    if (b.rolle === "mitarbeiter") q = q.eq("zugewiesen_an", b.id);
    // Ohne geänderte Zeile (fremder Auftrag, falsche ID) keine Meldung „Auftrag fertig“ an das Büro
    const { data, error } = await q.select("id, auftrag_erteilt_am");
    if (error) throw new DbFehler(error);
    if (!data?.length) return { status: "fehler", meldung: "Das ist nicht Ihr Auftrag." };
    // Anfangen startet die Uhr am Auftrag, Fertig stoppt sie (vor dem Rechnungsentwurf, damit die Zeit drin ist).
    if (status === "in_arbeit") await weich(zeitStarten(terminId, b.id), undefined, "Auftragszeit starten");
    else await weich(zeitStoppen(b.id, terminId), undefined, "Auftragszeit stoppen");
    // Fertig: Der Rechnungsentwurf entsteht sofort, das Büro bekommt einen Push dorthin.
    if (status === "fertig") await nachFertig(terminId, b.id, b.name || "Werkstatt");
    neu();
    revalidatePath("/app", "layout");
    // Anfangen geht auch ohne erteilten Auftrag, aber nicht unbemerkt. Als „fehler“ sah es aus, als hätte das
    // Anfangen nicht geklappt (und die Uhr lief trotzdem); deshalb „ok“ mit gelbem Hinweis.
    if (status === "in_arbeit" && !data[0].auftrag_erteilt_am) return { status: "ok", warnung: true, meldung: "Angefangen. Achtung: Der Kunde hat den Auftrag noch nicht erteilt." };
    return { status: "ok" };
  });
}

/** Pfad, wie ihn `uploadAdresse` vergibt; etwas anderes gehört nicht in die Tabelle. */
const FOTO_PFAD = /^[a-z0-9-]+\/[0-9a-f-]{36}\.(jpg|png|webp|heic)$/;

/** Foto zu einem Auftrag (Pfad kommt aus dem direkten Upload in den privaten Speicher). */
export async function fotoHinzufuegen(terminId: string, pfad: string, art: "arbeit" | "vorschaden" | "vorher" | "nachher" = "arbeit"): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!FOTO_PFAD.test(pfad)) return { status: "fehler", meldung: "Ungültige Datei." };
    if (b.rolle === "mitarbeiter") {
      const { data } = await db().from("termine").select("id").eq("id", terminId).eq("zugewiesen_an", b.id).maybeSingle();
      if (!data) return { status: "fehler", meldung: "Das ist nicht Ihr Auftrag." };
    }
    // Vorschäden gehören zur Annahme und kommen von Büro oder Inhaber (Handy-App), nicht aus der Team-App.
    if (art === "vorschaden" && b.rolle === "mitarbeiter") return { status: "fehler", meldung: "Keine Berechtigung." };
    const zeile = { termin_id: terminId, pfad, erstellt_von: b.id };
    const { error } = await dbRoh().from("termin_fotos").insert({ ...zeile, ...(art !== "arbeit" && { art }) });
    // „vorher“ und „nachher“ kennt die Datenbank erst seit 20261223100000; vorher lieber ohne Einordnung als kein Foto
    if (error?.code === "23514" && art !== "vorschaden") await db().from("termin_fotos").insert(zeile);
    else if (error) throw new DbFehler(error, { tabelle: "termin_fotos" });
    revalidatePath("/team", "layout");
    revalidatePath(`/admin/termine/${terminId}`);
    revalidatePath(`/app/termine/${terminId}`);
    return { status: "ok", meldung: "Foto gespeichert." };
  });
}

/** Mitarbeiter dürfen nur an eigenen Aufträgen arbeiten; Inhaber und Büro überall. */
async function eigenerAuftrag(terminId: string, b: { id: string; rolle: string | null }): Promise<boolean> {
  if (b.rolle !== "mitarbeiter") return true;
  const { data } = await db().from("termine").select("id").eq("id", terminId).eq("zugewiesen_an", b.id).maybeSingle();
  return Boolean(data);
}

/** Uhr am Auftrag: Start (stoppt einen anderen laufenden) oder Stopp. Status geht beim Start auf „in Arbeit“. */
export async function auftragZeit(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!(await eigenerAuftrag(terminId, b))) return { status: "fehler", meldung: "Das ist nicht Ihr Auftrag." };
    if (text(fd, "aktion") === "stopp") {
      await zeitStoppen(b.id, terminId);
      neu();
      return { status: "ok", meldung: "Unterbrochen." };
    }
    const { data: z } = await db().from("zeiteintraege").select("pause_seit").eq("profil_id", b.id).is("ende", null).maybeSingle();
    if (z?.pause_seit) return { status: "fehler", meldung: "Du bist in der Pause. Erst die Pause beenden." };
    await zeitStarten(terminId, b.id);
    await db().from("termine").update({ auftrag_status: "in_arbeit" }).eq("id", terminId).eq("auftrag_status", "offen");
    neu();
    revalidatePath("/app", "layout");
    return { status: "ok", meldung: "Läuft." };
  });
}

/**
 * Befund oder Teil aus der Werkstatt ans Büro (Team-App), auf Wunsch mit Fotos und geschätzter Arbeitszeit. Das Büro
 * bekommt einen Push und macht daraus eine Zusatzarbeit für den Kunden (src/lib/zusatz).
 */
export async function meldungAnlegen(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("werkstatt");
    if (!(await eigenerAuftrag(terminId, b))) return { status: "fehler", meldung: "Das ist nicht Ihr Auftrag." };
    const art = text(fd, "art") === "teil" ? "teil" : "befund";
    const inhalt = text(fd, "text", 500);
    if (!inhalt) return { status: "fehler", meldung: art === "teil" ? "Welches Teil wird gebraucht?" : "Was ist aufgefallen?" };
    const menge = art === "teil" ? Math.min(Math.max(zahl(fd, "menge") ?? 1, 0.01), 9999) : 1;
    const dringend = ja(fd, "dringend");
    const stundenZahl = zahl(fd, "stunden");
    if (stundenZahl !== null && (stundenZahl <= 0 || stundenZahl > 100)) return { status: "fehler", meldung: "Bitte die geschätzten Stunden prüfen, z. B. 1,5." };
    const fotos = fd.getAll("foto").map(String).filter((p) => FOTO_PFAD.test(p)).slice(0, 12);
    const { data: neue, error } = await dbRoh()
      .from("auftrag_meldungen")
      .insert({ termin_id: terminId, profil_id: b.id, art, text: inhalt, menge, dringend, ...(stundenZahl && { minuten: Math.max(1, Math.round(stundenZahl * 60)) }) })
      .select("id")
      .single();
    if (error) throw new DbFehler(error, { tabelle: "auftrag_meldungen" });
    if (fotos.length) {
      const zeilen = fotos.map((pfad) => ({ termin_id: terminId, pfad, erstellt_von: b.id }));
      const { error: fotoFehler } = await dbRoh().from("termin_fotos").insert(zeilen.map((z) => ({ ...z, art: "mangel", meldung_id: neue.id })));
      // Ohne die Migration 20261223100000 fehlen Spalte und Art: Das Foto hängt dann nur am Auftrag
      if (fotoFehler && ["23514", "42703", "PGRST204"].includes(fotoFehler.code)) await db().from("termin_fotos").insert(zeilen);
      else if (fotoFehler) throw new DbFehler(fotoFehler, { tabelle: "termin_fotos" });
    }
    const t = await terminLaden(terminId);
    const wer = b.name || b.email;
    await Promise.all([
      pushSenden(
        { rollen: ["inhaber", "buero"] },
        {
          titel: `${dringend ? "Dringend: " : ""}${art === "teil" ? "Teil angefordert" : "Befund"} von ${wer}`,
          text: `${art === "teil" ? `${String(menge).replace(".", ",")} × ` : ""}${inhalt}${t?.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`,
          url: `/app/termine/${terminId}`,
          thema: "werkstatt",
        },
      ),
      melden("auftrag.meldung", { termin_id: terminId, profil_id: b.id, art, text: inhalt, menge, dringend }),
    ]);
    neu();
    revalidatePath(`/admin/termine/${terminId}`);
    revalidatePath("/admin/auftraege");
    return { status: "ok", meldung: art === "teil" ? "Angefordert. Das Büro kümmert sich." : "Gemeldet." };
  });
}

/** Büro: Meldung als bestellt oder erledigt markieren (oder wieder öffnen). */
export async function meldungStatus(id: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(fd, async () => {
    const b = await benutzerMitRecht("termine");
    const status = text(fd, "status");
    if (!["offen", "bestellt", "erledigt"].includes(status)) return { status: "fehler", meldung: "Ungültig." };
    const { data } = await db()
      .from("auftrag_meldungen")
      .update({ status, erledigt_von: status === "offen" ? null : b.id, erledigt_am: status === "erledigt" ? new Date().toISOString() : null })
      .eq("id", id)
      .select("termin_id, profil_id, art, text")
      .maybeSingle();
    if (!data) return { status: "fehler", meldung: "Meldung nicht gefunden." };
    // Wer ein Teil angefordert hat, erfährt, dass es bestellt oder da ist.
    if (data.art === "teil" && data.profil_id && data.profil_id !== b.id && status !== "offen") {
      await pushSenden({ profile: [data.profil_id] }, { titel: status === "bestellt" ? "Teil bestellt" : "Teil ist da", text: data.text, url: `/team/auftrag/${data.termin_id}` });
    }
    neu();
    revalidatePath(`/admin/termine/${data.termin_id}`);
    revalidatePath(`/app/termine/${data.termin_id}`);
    revalidatePath("/admin/auftraege");
    return { status: "ok" };
  });
}

/**
 * Freien Auftrag selbst übernehmen (Team-App). Geht nur, wenn die Person planbar ist, alle Leistungen darf, zu
 * der Zeit arbeitet und frei ist; die Prüfung macht uebernehmen() in termine.ts wie beim Zuteilen in der
 * Verwaltung, die Datenbank verhindert dazu, dass zwei denselben Auftrag oder dieselbe Zeit bekommen.
 */
export async function auftragUebernehmen(terminId: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(null, async () => {
    const b = await benutzerMitRecht("werkstatt");
    const { data: p } = await db().from("profile").select("nimmt_auftraege").eq("id", b.id).maybeSingle();
    if (!p?.nimmt_auftraege) return { status: "fehler", meldung: "Du wirst nicht in der Werkstatt eingeplant. Bitte im Büro melden." };
    const t = await terminLaden(terminId);
    if (!t || t.status !== "bestaetigt") return { status: "fehler", meldung: "Diesen Auftrag gibt es nicht mehr." };
    try {
      await uebernehmen(terminId, b.id);
    } catch (e) {
      if (e instanceof PlanungsWarnung) return { status: "fehler", meldung: `Geht nicht: ${e.gruende.join(" ")}` };
      throw e;
    }
    await pushSenden({ rollen: ["inhaber", "buero"] }, { titel: `${b.name || b.email} übernimmt`, text: `${t.leistung_name}${t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}`, url: `/app/termine/${terminId}`, thema: "werkstatt" });
    neu();
    revalidatePath("/admin/termine", "layout");
    return { status: "ok", meldung: "Gehört jetzt dir." };
  });
}
