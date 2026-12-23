"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { einstellungen } from "../einstellungen";
import { melden } from "../ereignisse";
import { mailTexte } from "../email/texte";
import { mail } from "../email/vorlagen";
import { ENV } from "../env";
import { fehlerMelden } from "../fehler";
import { angabenVomKunden, fehlendeAngaben, huMonat, nurFehlendes } from "../fahrzeug-daten";
import { scheinAblegen, scheinImEingang } from "../fahrzeugschein";
import { datumLangText, kennzeichen as kennzeichenFormat, zahlAusText, zeit } from "../format";
import { type Ergebnis, istEmail, istTelefon, text, werteAus } from "../forms";
import { aktuellesKonto, angemeldet, istKundenkonto, kontoAnlegen, kontoPflicht, kontoVerknuepfen } from "../konto/sitzung";
import { imLimit } from "../limit";
import { mailer } from "../services/email";
import { sicher } from "../sicher";
import { db, DbFehler, dbRoh } from "../supabase/admin";
import { sitzung } from "../supabase/server";
import { kundeVerschieben, stornieren, TerminFehler } from "../termine";
import { praemieEinloesen, TreueFehler } from "../treue/daten";
import { istDatum } from "../zeit";

/**
 * Kundenkonto auf der Website. Alle Aktionen laufen mit `oeffentlich` (keine technischen Meldungen an Kunden)
 * und prüfen zuerst das Konto (`kontoPflicht`): Was ein Kunde ändert, muss ihm gehören.
 */

/** Feldlängen wie im Formular des Büros; bei den Nummern etwas mehr, weil sie mit Leerzeichen abgetippt werden */
const ANGABEN_LAENGE: Record<string, number> = { marke: 60, modell: 60, fin: 30, motorcode: 12, erstzulassung: 20, hu_faellig: 10 };
const schonGesendet = (email: string): Ergebnis => ({ status: "ok", daten: { email } });

/** Schritt 1: Code per Mail. Legt ein neues Konto an, wenn es die Adresse noch nicht gibt. */
export async function codeAnfordern(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      const email = text(fd, "email", 160).toLowerCase();
      if (!istEmail(email)) return { status: "fehler", fehler: { email: "Bitte eine gültige E-Mail-Adresse angeben." }, werte: werteAus(fd) };
      const e = await einstellungen();
      if (!e.kundenkonto.aktiv) return { status: "fehler", meldung: "Das Kundenkonto ist gerade nicht verfügbar." };
      const [anschluss, adresse] = await Promise.all([imLimit("kontoCode"), imLimit("kontoCodeAdresse", email)]);
      if (anschluss !== "ok" || adresse !== "ok") return { status: "fehler", meldung: "Zu viele Versuche. Bitte in einer Stunde noch einmal.", werte: werteAus(fd) };

      const admin = db().auth.admin;
      // Neu oder schon da: „email_exists“ heißt nur, dass es das Konto gibt
      const neu = await admin.createUser({ email, email_confirm: true, app_metadata: { art: "kunde" } });
      if (neu.error && neu.error.code !== "email_exists" && neu.error.status !== 422) throw neu.error;
      const link = await admin.generateLink({ type: "magiclink", email });
      if (link.error) throw link.error;
      // Mitarbeiterkonten melden sich nie per Code an (sonst ginge es ohne Passwort in die Verwaltung).
      // Antwort wie sonst auch, damit niemand so herausfindet, welche Adressen zum Team gehören. Früher kam dann
      // gar keine Mail, und wer es mit der eigenen Adresse probierte, wartete vergeblich: Jetzt kommt ein Hinweis
      // mit dem Weg zur Anmeldung, nur an diese Adresse.
      if (!istKundenkonto(link.data.user)) {
        const h = mailTexte(e, "konto_mitarbeiter", {});
        const { text: inhalt, html } = await mail(e.firma, {
          bausteine: [
            { art: "absatz", text: h.text },
            { art: "link", text: "Sie können sich [hier mit Ihrem Passwort anmelden].", url: `${ENV.siteUrl}/login` },
          ],
        });
        const r = await mailer().senden({ an: email, betreff: h.betreff, text: inhalt, html, antwortAn: e.firma.email });
        if (!r.ok) await fehlerMelden(new Error(r.fehler), "Hinweis an Mitarbeiteradresse senden");
        return schonGesendet(email);
      }
      const code = link.data.properties.email_otp;
      const m = mailTexte(e, "konto_code", { code });
      const { text: inhalt, html } = await mail(e.firma, { bausteine: [{ art: "absatz", text: m.text }] });
      const r = await mailer().senden({ an: email, betreff: m.betreff, text: inhalt, html, antwortAn: e.firma.email });
      if (!r.ok) {
        await fehlerMelden(new Error(r.fehler), "Anmeldecode Kundenkonto senden");
        return { status: "fehler", meldung: "Die Mail mit dem Code konnte gerade nicht gesendet werden. Bitte gleich noch einmal versuchen." };
      }
      return schonGesendet(email);
    },
    true,
  );
}

/** Schritt 2: Code prüfen, anmelden, mit der Kartei verknüpfen. */
export async function codePruefen(weiter: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(
    fd,
    async () => {
      const email = text(fd, "email", 160).toLowerCase();
      const code = text(fd, "code", 12).replace(/\s/g, "");
      if (!istEmail(email)) return { status: "fehler", meldung: "Bitte noch einmal von vorn beginnen." };
      // Die Länge stellt Supabase ein (Authentication → Email → OTP length, 6 bis 10 Stellen), nicht der Code hier.
      if (!/^\d{6,10}$/.test(code)) return { status: "fehler", fehler: { code: "Bitte den Code aus der Mail eingeben (nur Ziffern)." }, daten: { email } };
      if ((await imLimit("kontoPruefen", email)) !== "ok") return { status: "fehler", meldung: "Zu viele Versuche. Bitte einen neuen Code anfordern.", daten: { email } };
      const { data, error } = await (await sitzung()).auth.verifyOtp({ email, token: code, type: "email" });
      if (error || !data.user) return { status: "fehler", fehler: { code: "Der Code stimmt nicht oder ist abgelaufen." }, daten: { email } };
      if (!istKundenkonto(data.user)) {
        await (await sitzung()).auth.signOut();
        return { status: "fehler", meldung: "Diese Adresse gehört zu einem Mitarbeiterkonto. Bitte über die Anmeldung der Verwaltung." };
      }
      const kunde = await kontoVerknuepfen(data.user.id, email);
      // Neuer Kunde: erst Name und Anschrift, vorher gibt es ihn in der Kartei nicht
      ziel = kunde?.name.trim() ? zielAus(weiter) : `/konto/anlegen?weiter=${encodeURIComponent(zielAus(weiter))}`;
      return { status: "ok" };
    },
    true,
  );
  if (ziel) redirect(ziel);
  return e;
}

/** Nur Adressen auf dieser Website, sonst ließe sich über den Link woanders hin umleiten. */
const zielAus = (weiter: string) => (weiter.startsWith("/") && !weiter.startsWith("//") && !weiter.startsWith("/\\") ? weiter : "/konto");

/** Schritt 3, nur beim ersten Mal: Name und Anschrift. Erst damit entsteht der Kunde in der Kartei. */
export async function kontoAnlegenAktion(weiter: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  let ziel = "";
  const e = await sicher(
    fd,
    async () => {
      const a = await angemeldet();
      if (!a) return { status: "fehler", meldung: "Sie sind nicht mehr angemeldet. Bitte melden Sie sich neu an.", werte: werteAus(fd) };
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Zu viele Versuche. Bitte später noch einmal.", werte: werteAus(fd) };
      const vorname = text(fd, "vorname", 60);
      const nachname = text(fd, "nachname", 60);
      const { daten, fehler } = kontaktAus(fd, `${vorname} ${nachname}`);
      if (!vorname) fehler.vorname = "Bitte Ihren Vornamen angeben.";
      if (!nachname) fehler.nachname = "Bitte Ihren Nachnamen angeben.";
      if (!daten.strasse) fehler.strasse = "Bitte Straße und Hausnummer angeben.";
      if (!daten.plz) fehler.plz = "Bitte die Postleitzahl angeben.";
      if (!daten.ort) fehler.ort = "Bitte den Ort angeben.";
      if (Object.keys(fehler).length) return { status: "fehler", fehler, werte: werteAus(fd), versuch: Date.now() };
      await kontoAnlegen(a.userId, a.email, daten);
      // Der Browser hat die Kontoseiten womöglich schon vorgeladen, noch mit der Umleitung hierher
      revalidatePath("/konto", "layout");
      ziel = zielAus(weiter);
      return { status: "ok" };
    },
    true,
  );
  if (ziel) redirect(ziel);
  return e;
}

/** Kontaktdaten aus dem Formular, mit den Prüfungen, die beim Anlegen und beim Ändern gelten. */
function kontaktAus(fd: FormData, name: string) {
  const daten = { name: name.trim(), telefon: text(fd, "telefon", 40), strasse: text(fd, "strasse", 120), plz: text(fd, "plz", 10), ort: text(fd, "ort", 80) };
  const fehler: Record<string, string> = {};
  if (daten.telefon && !istTelefon(daten.telefon)) fehler.telefon = "Bitte eine gültige Telefonnummer angeben.";
  if (daten.plz && !/^\d{5}$/.test(daten.plz)) fehler.plz = "Bitte eine fünfstellige Postleitzahl.";
  return { daten, fehler };
}

export async function abmelden(): Promise<void> {
  await (await sitzung()).auth.signOut();
  redirect("/konto/anmelden");
}

/** Kontaktdaten. Die E-Mail bleibt (sie ist die Anmeldung). */
export async function kontoDatenSpeichern(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      const k = await kontoPflicht();
      const { daten, fehler } = kontaktAus(fd, text(fd, "name", 120));
      if (!daten.name) fehler.name = "Bitte Ihren Namen angeben.";
      if (Object.keys(fehler).length) return { status: "fehler", fehler, werte: werteAus(fd) };
      await db().from("kunden").update(daten).eq("id", k.kunde.id);
      await melden("kunde.geaendert", { kunde_id: k.kunde.id, quelle: "kundenkonto" });
      revalidatePath("/konto", "layout");
      return { status: "ok", meldung: "Gespeichert." };
    },
    true,
  );
}

/**
 * Neues Fahrzeug im Konto. Der Kunde kann alles vom Fahrzeugschein gleich selbst eintragen (Wunsch des Betreibers) oder
 * nur ein Foto schicken, dann trägt das Büro die Daten ab.
 */
export async function kontoFahrzeugAnlegen(_v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async (): Promise<Ergebnis> => {
      const k = await kontoPflicht();
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Zu viele Versuche. Bitte später noch einmal.", werte: werteAus(fd) };
      const kz = kennzeichenFormat(text(fd, "kennzeichen", 16));
      const schein = text(fd, "schein", 80);
      const { daten, fehler } = angabenVomKunden((feld) => text(fd, feld, ANGABEN_LAENGE[feld] ?? 40));
      if (!kz || !/\d/.test(kz)) fehler.kennzeichen = "Bitte das Kennzeichen angeben, z. B. OF-AB 123.";
      if (schein && !(await scheinImEingang(schein))) fehler.schein = "Der Fahrzeugschein ist nicht angekommen. Bitte noch einmal hochladen.";
      if (Object.keys(fehler).length) return { status: "fehler", meldung: "Bitte die markierten Felder prüfen.", fehler, werte: werteAus(fd) };
      const vergeben: Ergebnis = { status: "fehler", meldung: "Dieses Kennzeichen ist bei uns schon eingetragen. Bitte rufen Sie uns kurz an.", werte: werteAus(fd) };
      const norm = kz.replace(/[^A-ZÄÖÜ0-9]/g, "");
      const { data: da } = await db().from("fahrzeuge").select("*").eq("kennzeichen_norm", norm).maybeSingle();
      // Ein Kennzeichen eines anderen Kunden übernimmt das Konto nicht still: das klärt das Büro.
      if (da && da.kunde_id !== k.kunde.id) return vergeben;
      const ergaenzt = da ? nurFehlendes(da, daten) : daten;
      let id: string;
      if (da) {
        id = da.id as string;
        if (Object.keys(ergaenzt).length) await db().from("fahrzeuge").update(ergaenzt).eq("id", id).eq("kunde_id", k.kunde.id);
      } else {
        const { data: neu, error } = await dbRoh().from("fahrzeuge").insert({ ...daten, kennzeichen: kz, kunde_id: k.kunde.id }).select("id").single();
        // Zwischen Nachsehen und Anlegen kann dasselbe Kennzeichen dazugekommen sein
        if (error?.code === "23505") return vergeben;
        if (error) throw new DbFehler(error, { tabelle: "fahrzeuge" });
        id = neu.id as string;
      }
      if (schein) await scheinAblegen(id, schein, "konto");
      await melden(da ? "fahrzeug.geaendert" : "fahrzeug.angelegt", { kunde_id: k.kunde.id, fahrzeug_id: id });
      revalidatePath("/konto/fahrzeuge");
      const was = da ? "Dieses Auto war schon angelegt, fehlende Angaben haben wir ergänzt." : "Auto angelegt.";
      return { status: "ok", meldung: schein && fehlendeAngaben({ ...da, ...ergaenzt }).length ? `${was} Den Rest übernehmen wir aus dem Fahrzeugschein.` : was };
    },
    true,
  );
}

/**
 * Angaben eines eigenen Fahrzeugs ändern (Kennzeichen, Marke, Modell, Erstzulassung, HU, Reifen, Kilometer).
 * FIN, HSN, TSN und Motorkennbuchstaben trägt der Kunde nur beim Anlegen ein; danach ändert sie nur das Büro, denn nach
 * ihnen werden Teile bestellt.
 */
export async function kontoFahrzeugSpeichern(fahrzeugId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async (): Promise<Ergebnis> => {
      const k = await kontoPflicht();
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Zu viele Versuche. Bitte später noch einmal.", werte: werteAus(fd) };
      const { data: f } = await db().from("fahrzeuge").select("id").eq("id", fahrzeugId).eq("kunde_id", k.kunde.id).maybeSingle();
      if (!f) return { status: "fehler", meldung: "Fahrzeug nicht gefunden." };
      const kz = kennzeichenFormat(text(fd, "kennzeichen", 16));
      if (!kz || !/\d/.test(kz)) return { status: "fehler", fehler: { kennzeichen: "Bitte das Kennzeichen angeben, z. B. OF-AB 123." }, werte: werteAus(fd) };
      const huEingabe = text(fd, "hu_faellig", 10);
      const hu = huMonat(huEingabe);
      if (huEingabe && !hu) return { status: "fehler", fehler: { hu_faellig: "Bitte als Monat und Jahr angeben, z. B. 03/2027." }, werte: werteAus(fd) };
      const kmEingabe = text(fd, "km_stand", 12);
      const km = zahlAusText(kmEingabe.replace(/km/i, ""));
      if (kmEingabe && (km === null || km < 0 || km > 3_000_000)) return { status: "fehler", fehler: { km_stand: "Bitte nur die Zahl angeben, z. B. 85000." }, werte: werteAus(fd) };
      const marke = text(fd, "marke", 60);
      const modell = text(fd, "modell", 60);
      const { error } = await dbRoh()
        .from("fahrzeuge")
        .update({
          kennzeichen: kz,
          marke,
          modell,
          marke_modell: [marke, modell].filter(Boolean).join(" "),
          erstzulassung: text(fd, "erstzulassung", 20),
          hu_faellig: hu,
          reifengroesse: text(fd, "reifengroesse", 40),
          km_stand: km === null ? null : Math.round(km),
        })
        .eq("id", fahrzeugId)
        .eq("kunde_id", k.kunde.id);
      // Ein Kennzeichen eines anderen Kunden übernimmt das Konto nicht still (wie beim Anlegen): das klärt das Büro.
      if (error?.code === "23505") return { status: "fehler", fehler: { kennzeichen: "Dieses Kennzeichen ist bei uns schon eingetragen. Bitte rufen Sie uns kurz an." }, werte: werteAus(fd) };
      if (error) throw new DbFehler(error, { tabelle: "fahrzeuge" });
      await melden("fahrzeug.geaendert", { kunde_id: k.kunde.id, fahrzeug_id: fahrzeugId });
      revalidatePath("/konto/fahrzeuge");
      return { status: "ok", meldung: "Gespeichert." };
    },
    true,
  );
}

/** Fahrzeugschein zu einem eigenen Fahrzeug nachreichen. */
export async function kontoScheinHochladen(fahrzeugId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      const k = await kontoPflicht();
      const { data: f } = await db().from("fahrzeuge").select("id, fin, hsn, tsn, motorcode").eq("id", fahrzeugId).eq("kunde_id", k.kunde.id).maybeSingle();
      if (!f) return { status: "fehler", meldung: "Fahrzeug nicht gefunden." };
      const pfad = text(fd, "schein", 80);
      if (!pfad) return { status: "fehler", meldung: "Bitte zuerst ein Foto oder PDF wählen." };
      if (!(await scheinAblegen(fahrzeugId, pfad, "konto", fehlendeAngaben(f).length > 0))) return { status: "fehler", meldung: "Die Datei ist nicht angekommen. Bitte noch einmal hochladen." };
      revalidatePath("/konto/fahrzeuge");
      return { status: "ok", meldung: "Danke, wir übernehmen die Angaben und löschen das Foto danach." };
    },
    true,
  );
}

/** Absagen im Konto (dieselbe Frist wie über den Terminlink). */
export async function kontoTerminAbsagen(terminId: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(
    null,
    async () => {
      const k = await kontoPflicht();
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Bitte später noch einmal oder rufen Sie an." };
      const { data: t } = await db().from("termine").select("id").eq("id", terminId).eq("kunde_id", k.kunde.id).maybeSingle();
      if (!t) return { status: "fehler", meldung: "Termin nicht gefunden." };
      try {
        await stornieren(terminId, { kunde: true });
      } catch (fehler) {
        if (fehler instanceof TerminFehler) return { status: "fehler", meldung: fehler.message };
        throw fehler;
      }
      revalidatePath("/konto", "layout");
      return { status: "ok", meldung: "Ihr Termin ist abgesagt. Sie bekommen eine Bestätigung per E-Mail." };
    },
    true,
  );
}

/** Verschieben im Konto auf eine freie Zeit. */
export async function kontoTerminVerschieben(terminId: string, _v: Ergebnis, fd: FormData): Promise<Ergebnis> {
  return sicher(
    fd,
    async () => {
      const k = await kontoPflicht();
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Bitte später noch einmal oder rufen Sie an." };
      const datum = text(fd, "datum", 10);
      const uhrzeit = text(fd, "uhrzeit", 5);
      if (!istDatum(datum) || !/^\d{2}:\d{2}$/.test(uhrzeit)) return { status: "fehler", meldung: "Bitte eine neue Zeit wählen." };
      try {
        const neu = await kundeVerschieben(terminId, k.kunde.id, datum, uhrzeit);
        revalidatePath("/konto", "layout");
        return { status: "ok", meldung: `Verschoben auf ${neu.beginn ? `${datumLangText(neu.beginn)}, ${zeit(neu.beginn)} Uhr` : "die neue Zeit"}.` };
      } catch (fehler) {
        if (fehler instanceof TerminFehler) return { status: "fehler", meldung: fehler.message };
        throw fehler;
      }
    },
    true,
  );
}

/** Punkte gegen eine Prämie einlösen. */
export async function kontoPraemieEinloesen(praemieId: string, _v: Ergebnis): Promise<Ergebnis> {
  return sicher(
    null,
    async () => {
      const k = await kontoPflicht();
      if ((await imLimit("konto")) !== "ok") return { status: "fehler", meldung: "Bitte später noch einmal." };
      try {
        const e = await praemieEinloesen(k.kunde.id, praemieId);
        revalidatePath("/konto", "layout");
        return { status: "ok", meldung: `Eingelöst. Ihr Code: ${e.code}. Nennen Sie ihn beim nächsten Termin.` };
      } catch (fehler) {
        if (fehler instanceof TreueFehler) return { status: "fehler", meldung: fehler.message };
        throw fehler;
      }
    },
    true,
  );
}

export type KontoFuerBuchung = {
  name: string;
  email: string;
  telefon: string;
  fahrzeuge: { id: string; kennzeichen: string; marke_modell: string; vollstaendig: boolean }[];
} | null;

/**
 * Für das Buchungsformular: Angaben und Fahrzeuge des angemeldeten Kontos (die Seite selbst bleibt statisch).
 * Ohne Konto null.
 */
export async function kontoFuerBuchung(): Promise<KontoFuerBuchung> {
  const k = await aktuellesKonto();
  if (!k) return null;
  const { data } = await dbRoh().from("fahrzeuge").select("id, kennzeichen, marke_modell, fin, hsn, tsn, motorcode").eq("kunde_id", k.kunde.id).order("erstellt_am", { ascending: false });
  return {
    name: k.kunde.name,
    email: k.kunde.email || k.email,
    telefon: k.kunde.telefon,
    fahrzeuge: (data ?? []).map((f) => ({ id: f.id, kennzeichen: f.kennzeichen ?? "", marke_modell: f.marke_modell ?? "", vollstaendig: fehlendeAngaben(f).length === 0 })),
  };
}
