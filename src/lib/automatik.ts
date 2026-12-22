import "server-only";
import { taktMail } from "./mail/postfach";
import { einstellungen } from "./einstellungen";
import { ENV, KONFIGURIERT } from "./env";
import { abmeldeLink } from "./einwilligung";
import { zustellen } from "./ereignisse";
import { fahrzeugAngabe, fuerFahrzeug, mailTexte } from "./email/texte";
import { mail } from "./email/vorlagen";
import { monatsexport } from "./rechnung/datev";
import { monatText, zeit } from "./format";
import { erinnerungsFenster, huMonateFaellig, serviceErinnerungen, serviceZeitraum, type Besuch } from "./kundenmails/regeln";
import { automatischSenden, versand } from "./kundenmails/versand";
import { pushSenden } from "./services/push";
import { db } from "./supabase/admin";
import { teamOffen } from "./mitarbeiter";
import { erinnerungenSenden } from "./notizen";
import { erinnerungSenden, type GeplanterTermin, TERMIN_FELDER, type Termin } from "./termine";
import { berlin, berlinDatum, berlinUhrzeit, plusMonate, plusTage } from "./zeit";
import { uebersichtLaden } from "./uebersicht/daten";
import { morgenText } from "./uebersicht/regeln";
import { fehlerMelden } from "./fehler";
import { protokollAufraeumen } from "./fehlerprotokoll";

/** Push an jeden mit bestätigten Aufträgen heute: wie viele und welche. Wer heute nichts hat, bekommt nichts. */
async function tagesvorschau(heute: string): Promise<number> {
  const { data } = await db()
    .from("termine")
    .select("beginn, leistung_name, zugewiesen_an, fahrzeug:fahrzeuge(kennzeichen)")
    .eq("status", "bestaetigt")
    .not("zugewiesen_an", "is", null)
    .gte("beginn", berlin(heute).toISOString())
    .lt("beginn", berlin(plusTage(heute, 1)).toISOString())
    .order("beginn");
  const liste = (data ?? []) as unknown as { beginn: string; leistung_name: string; zugewiesen_an: string; fahrzeug: { kennzeichen: string } | null }[];
  let gesendet = 0;
  for (const profil of new Set(liste.map((t) => t.zugewiesen_an))) {
    if (!(await einmalig("tagesvorschau", `${heute}:${profil}`))) continue;
    const eigene = liste.filter((t) => t.zugewiesen_an === profil);
    await pushSenden(
      { profile: [profil] },
      {
        titel: `Heute ${eigene.length} ${eigene.length === 1 ? "Auftrag" : "Aufträge"}`,
        text: eigene.map((t) => `${zeit(t.beginn)} ${t.leistung_name}${t.fahrzeug ? ` (${t.fahrzeug.kennzeichen})` : ""}`).join(", "),
        url: "/team",
        tag: `tagesvorschau-${heute}`,
      },
    );
    gesendet++;
  }
  return gesendet;
}

/**
 * Überblick für den Inhaber, einmal am Morgen: Termine des Tages, wer fehlt, was offen ist. An geschlossenen Tagen
 * ohne Termine still, sonst käme sonntags um sechs eine Liste, an der niemand etwas tun kann.
 */
async function morgenUeberblick(heute: string): Promise<string> {
  if (!(await einmalig("morgen", heute))) return "schon gesendet";
  const [u, team] = await Promise.all([uebersichtLaden("inhaber"), teamOffen()]);
  if (u.tag.quote === null && !u.tag.termine.length) return "geschlossen";
  const fehlen = [...new Set(u.abwesend.filter((a) => a.status === "genehmigt").map((a) => a.profil?.name?.split(" ")[0] ?? "").filter(Boolean))];
  const m = morgenText({ ...u.stand, ...team }, { termine: u.tag.termine.length, fehlen });
  if (!m) return "nichts zu melden";
  await pushSenden({ rollen: ["inhaber"] }, { ...m, url: "/app", tag: `morgen-${heute}`, thema: "morgen" });
  return "gesendet";
}

/**
 * Trägt eine erledigte Aufgabe ein. false = gab es schon (dann nichts tun).
 * ON CONFLICT DO NOTHING statt eines Fehlers: Ein schlichtes insert lief bei jedem Takt nach 6 Uhr in den
 * Schlüssel von „taeglich“ und schrieb jede Minute ein 409 ins Supabase-Log, das echte Fehler verdeckte.
 * Ob eingetragen wurde, zeigt die zurückgegebene Zeile. Echte Datenbankfehler werfen jetzt (db()), statt
 * still als „schon erledigt“ zu gelten.
 */
async function einmalig(art: string, bezug: string): Promise<boolean> {
  const { data } = await db().from("automatik_log").upsert({ art, bezug }, { onConflict: "art,bezug", ignoreDuplicates: true }).select("art");
  return (data?.length ?? 0) > 0;
}

type Bericht = Record<string, number | string>;

/**
 * Ein Takt (jede Minute aus Supabase pg_cron, einmal täglich zusätzlich aus Vercel Cron). Jede
 * Aufgabe ist idempotent und für sich abgesichert: Scheitert eine, laufen die anderen weiter.
 */
type KundeFuerWerbung = { id: string; name: string; email: string; erinnerung_mail_ok_am: string | null; in_kartei?: boolean | null };

/** Werbliche Mail (Erinnerung) nur mit Adresse, Einwilligung und nur an Kunden der Kartei. */
function werbungErlaubt(k: KundeFuerWerbung | null | undefined): k is KundeFuerWerbung {
  return Boolean(k?.email && k.erinnerung_mail_ok_am && k.in_kartei !== false);
}

/** Link zur Terminanfrage, mit der ersten passenden Leistung, die online anfragbar ist (sonst ohne Vorauswahl). */
async function terminLinkFuer(slugs: string[]): Promise<string> {
  const { data } = await db().from("leistungen").select("slug").in("slug", slugs).eq("aktiv", true).eq("online_anfragbar", true);
  const slug = slugs.find((s) => (data ?? []).some((l) => l.slug === s));
  return `${ENV.siteUrl}/termin${slug ? `?leistung=${slug}` : ""}`;
}

/** Erinnerung an einen Kunden: Text, Link zur Terminanfrage, Schlusssatz, mit Abmeldelink. */
async function werbungSenden(schluessel: string, kunde: KundeFuerWerbung, m: { betreff: string; text: string; schluss: string }, linkText: string, url: string): Promise<void> {
  const e = await einstellungen();
  const inhalt = await mail(e.firma, {
    abmelden: abmeldeLink(kunde.id),
    bausteine: [{ art: "absatz", text: m.text }, { art: "link", text: linkText, url }, ...(m.schluss ? [{ art: "absatz" as const, text: m.schluss }] : [])],
  });
  await automatischSenden(schluessel, { an: kunde.email, betreff: m.betreff, antwortAn: e.firma.email, ...inhalt });
}

/** Kunden (aus dieser Liste), die Erinnerungen und Bewertungsbitten erlaubt haben. */
async function mitEinwilligung(ids: (string | null | undefined)[]): Promise<Set<string>> {
  const liste = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!liste.length) return new Set();
  const { data } = await db().from("kunden").select("id").in("id", liste).not("erinnerung_mail_ok_am", "is", null);
  return new Set((data ?? []).map((k) => k.id as string));
}

export async function takt(): Promise<Bericht> {
  const bericht: Bericht = {};
  const e = await einstellungen();
  const jetzt = Date.now();
  const schritt = async (name: string, fn: () => Promise<number | string>) => {
    try {
      bericht[name] = await fn();
    } catch (error) {
      await fehlerMelden(error, `Takt: ${name}`);
      bericht[name] = `Fehler: ${error instanceof Error ? error.message : error}`;
    }
  };

  await schritt("erinnerungen", async () => {
    if (!e.automatik.erinnerung.aktiv) return 0;
    // Etwas Spielraum um den eingestellten Vorlauf: Ein später bestätigter Termin bekommt die Erinnerung noch.
    const { abStd, bisStd } = erinnerungsFenster(e.automatik.erinnerung.stundenVorher);
    const { data } = await db()
      .from("termine")
      .select(TERMIN_FELDER)
      .eq("status", "bestaetigt")
      .is("erinnerung_am", null)
      .gte("beginn", new Date(jetzt + abStd * 3600000).toISOString())
      .lte("beginn", new Date(jetzt + bisStd * 3600000).toISOString());
    // Nach Zeitraum gefragt: Jeder Treffer hat eine Zeit.
    let gesendet = 0;
    for (const t of (data ?? []) as GeplanterTermin[]) {
      if (t.kunde?.email && await versand("erinnerung", t.id, (key) => erinnerungSenden(t, key)) === "gesendet") gesendet++;
    }
    return gesendet;
  });

  // Notizen: fällige Erinnerungen per Push (der Takt läuft jede Minute, so genau ist die Erinnerung)
  await schritt("notizen", () => erinnerungenSenden(einmalig));

  await schritt("bewertungen", async () => {
    const b = e.automatik.bewertung;
    if (!b.aktiv || !e.firma.googleBewertungLink) return 0;
    const { data } = await db()
      .from("termine")
      .select(TERMIN_FELDER)
      .eq("status", "erledigt")
      .is("bewertung_am", null)
      .lte("ende", new Date(jetzt - b.stundenNach * 3600000).toISOString())
      .gte("ende", new Date(jetzt - 7 * 86400000).toISOString());
    // Die Bitte um eine Bewertung ist Werbung (BGH VI ZR 225/17): nur an Kunden, die eingewilligt haben.
    const termine = (data ?? []) as Termin[];
    const erlaubt = await mitEinwilligung(termine.map((t) => t.kunde?.id));
    let gesendet = 0;
    for (const t of termine) {
      const kunde = t.kunde;
      if (!kunde?.email || !erlaubt.has(kunde.id)) {
        await db().from("termine").update({ bewertung_am: new Date().toISOString() }).eq("id", t.id);
        continue;
      }
      const bezug = `${kunde.id}:${berlinDatum().slice(0, 4)}`;
      const m = mailTexte(e, "bewertung", { name: kunde.name, leistung: t.leistung_name });
      const inhalt = await mail(e.firma, {
        abmelden: abmeldeLink(kunde.id),
        bausteine: [
          { art: "absatz", text: m.text },
          { art: "link", text: "Hier geht es [direkt zur Bewertung bei Google].", url: e.firma.googleBewertungLink },
          { art: "absatz", text: m.schluss },
        ],
      });
      const erfolgreich = await versand("bewertung", bezug, (key) => automatischSenden(key, { an: kunde.email, betreff: m.betreff, antwortAn: e.firma.email, ...inhalt }));
      if (erfolgreich === "gesendet") gesendet++;
      if (erfolgreich === "gesendet" || erfolgreich === "erledigt") await db().from("termine").update({ bewertung_am: new Date().toISOString() }).eq("id", t.id);
    }
    return gesendet;
  });

  await schritt("webhooks", () => zustellen(50));
  // Nicht bezahlte Anzahlungen: Termin nach der Frist wieder frei (ohne Zahlungsanbieter gibt es keine)
  if (KONFIGURIERT.zahlung) await schritt("anzahlungen", async () => `${await (await import("./zahlung/daten")).zahlungenVerfallen()} verfallen`);

  // Postfach: geplante Mails senden, „Später erinnern“ wecken, Papierkorb nach 30 Tagen ins Archiv, nach Ablauf der Aufbewahrung löschen
  await schritt("mail", taktMail);

  // Einmal am Tag, ab 6 Uhr Berliner Zeit
  const heute = berlinDatum();
  // Tagesvorschau für Mitarbeiter: morgens ein Push mit den eigenen Aufträgen des Tages (je Person einmal).
  // Nur bis 10 Uhr: Wer erst mittags einen Auftrag bekommt, hat dafür schon den Push „Neuer Auftrag“.
  const uhr = berlinUhrzeit(new Date());
  if (uhr >= "06:00" && uhr < "10:00") {
    await schritt("tagesvorschau", () => tagesvorschau(heute));
    await schritt("morgen", () => morgenUeberblick(heute));
  }

  // Systemcheck einmal pro Nacht ab 3 Uhr (ruhige Zeit, Takt und Tagesaufgaben stören nicht). Rot landet im
  // Fehlerprotokoll, der Inhaber bekommt nur dann einen Push. Dynamisch geladen: Der Check zieht PDF und Mail
  // mit, die der Takt jede Minute sonst nicht braucht.
  if (uhr >= "03:00" && uhr < "06:00" && (await einmalig("systemcheck", heute))) {
    await schritt("systemcheck", async () => (await import("./systemcheck/lauf")).nachtlauf());
  }

  if (berlinUhrzeit(new Date()) >= "06:00" && (await einmalig("taeglich", heute))) {
    await schritt("saison", async () => {
      const s = e.automatik.saison;
      if (!s.aktiv || !e.module.einlagerung) return 0;
      const jahr = heute.slice(0, 4);
      const faellig = (["fruehjahr", "herbst"] as const).find((k) => {
        const start = `${jahr}-${s[k]}`;
        return heute >= start && heute <= plusTage(start, 3);
      });
      if (!faellig) return 0;
      // Nur wer die Räder der kommenden Saison bei uns hat: im Frühjahr Sommerräder, im Herbst Winterräder.
      // Ganzjahresräder brauchen keinen Wechsel und bekommen nichts.
      const saison = faellig === "herbst" ? "winter" : "sommer";
      const raeder = saison === "winter" ? "Winterräder" : "Sommerräder";
      const { data } = await db().from("einlagerungen").select("kunde:kunden(id, name, email, erinnerung_mail_ok_am), fahrzeug:fahrzeuge(kennzeichen)").is("ausgelagert_am", null).eq("saison", saison);
      // Link aus der Preisliste statt fest im Text. Keine Dauer: Kunden geben das Auto ab und holen es, wenn wir
      // uns melden. Ein alter eigener Text mit {dauer} bleibt an der Stelle einfach leer.
      const { data: wechsel } = await db().from("leistungen").select("slug").eq("slug", "radwechsel").eq("aktiv", true).eq("online_anfragbar", true).maybeSingle();
      const link = `${ENV.siteUrl}/termin${wechsel ? `?leistung=${wechsel.slug}` : ""}`;
      let gesendet = 0;
      for (const z of (data ?? []) as unknown as { kunde: { id: string; name: string; email: string; erinnerung_mail_ok_am: string | null } | null; fahrzeug: { kennzeichen: string } | null }[]) {
        // Werbung für den Radwechsel: nur mit Einwilligung in Erinnerungen (Kundenbildschirm oder Kundenakte)
        if (!z.kunde?.email || !z.kunde.erinnerung_mail_ok_am) continue;
        const kunde = z.kunde;
        const m = mailTexte(e, "radwechsel", {
          name: z.kunde.name,
          reifen: saison === "winter" ? "Winterreifen" : "Sommerreifen",
          raeder,
          fuer_fahrzeug: fuerFahrzeug(z.fahrzeug),
        });
        const inhalt = await mail(e.firma, {
          abmelden: abmeldeLink(z.kunde.id),
          bausteine: [
            { art: "absatz", text: m.text },
            { art: "link", text: "Sie können sich gleich [einen freien Termin für den Wechsel aussuchen].", url: link },
          ],
        });
        if (await versand("saison", `${jahr}-${faellig}:${kunde.id}`, (key) => automatischSenden(key, { an: kunde.email, betreff: m.betreff, antwortAn: e.firma.email, ...inhalt })) === "gesendet") gesendet++;
      }
      return gesendet;
    });

    // HU: vor dem Monat, in dem sie fällig ist (am Fahrzeug eingetragen). Werbung, also nur mit Einwilligung.
    await schritt("hu", async () => {
      const h = e.automatik.hu;
      if (!h.aktiv) return 0;
      const monate = huMonateFaellig(heute, h.tageVorher);
      if (!monate.length) return 0;
      const { data } = await db()
        .from("fahrzeuge")
        .select("id, kennzeichen, marke_modell, hu_faellig, kunde:kunden(id, name, email, erinnerung_mail_ok_am, in_kartei)")
        .in("hu_faellig", monate);
      const fahrzeuge = ((data ?? []) as unknown as { id: string; kennzeichen: string; marke_modell: string; hu_faellig: string; kunde: KundeFuerWerbung | null }[]).filter((f) => werbungErlaubt(f.kunde));
      if (!fahrzeuge.length) return 0;
      // Hat das Fahrzeug schon einen Termin vor sich, braucht es keine Erinnerung.
      const { data: geplant } = await db()
        .from("termine")
        .select("fahrzeug_id")
        .in("fahrzeug_id", fahrzeuge.map((f) => f.id))
        .or(`status.eq.ungeplant,and(status.in.(angefragt,bestaetigt),beginn.gte.${new Date(jetzt).toISOString()})`);
      const mitTermin = new Set((geplant ?? []).map((t) => t.fahrzeug_id as string));
      const link = await terminLinkFuer(["hu-vorbereitung"]);
      let gesendet = 0;
      for (const f of fahrzeuge) {
        if (mitTermin.has(f.id)) continue;
        const m = mailTexte(e, "hu", { name: f.kunde!.name, fahrzeug: fahrzeugAngabe(f), fuer_fahrzeug: fuerFahrzeug(f), hu_monat: monatText(`${f.hu_faellig}-01`) });
        if (await versand("hu", `${f.id}:${f.hu_faellig}`, (key) => werbungSenden(key, f.kunde!, m, "Sie können sich gleich [einen freien Termin aussuchen].", link)) === "gesendet") gesendet++;
      }
      return gesendet;
    });

    // Service: eine Weile nach dem letzten erledigten Termin des Fahrzeugs, wenn beim Kunden nichts ansteht. Ob
    // wirklich etwas fällig ist, wissen wir nicht (kein Wartungsplan, kein km-Stand), deshalb sagt die Mail „kann sein“.
    await schritt("service", async () => {
      const s = e.automatik.inspektion;
      if (!s.aktiv) return 0;
      const z = serviceZeitraum(heute, s.monateNach);
      const { data } = await db()
        .from("termine")
        .select("kunde_id, kunde:kunden(id, name, email, erinnerung_mail_ok_am, in_kartei)")
        .eq("status", "erledigt")
        .not("kunde_id", "is", null)
        .gte("beginn", berlin(z.von).toISOString())
        .lt("beginn", berlin(plusTage(z.bis, 1)).toISOString());
      const kunden = new Map<string, KundeFuerWerbung>();
      for (const t of (data ?? []) as unknown as { kunde: KundeFuerWerbung | null }[]) if (t.kunde && werbungErlaubt(t.kunde)) kunden.set(t.kunde.id, t.kunde);
      if (!kunden.size) return 0;
      // Alle Termine dieser Kunden: War danach noch einer da oder steht einer an, ist es nicht die Zeit.
      const { data: alle } = await db()
        .from("termine")
        .select("id, kunde_id, fahrzeug_id, status, beginn, fahrzeug:fahrzeuge(kennzeichen, marke_modell)")
        .in("kunde_id", [...kunden.keys()]);
      const zeilen = (alle ?? []) as unknown as (Omit<Besuch, "tag"> & { beginn: string | null; fahrzeug: { kennzeichen: string; marke_modell: string } | null })[];
      const faellig = serviceErinnerungen(
        zeilen.map((t) => ({ ...t, tag: t.beginn ? berlinDatum(new Date(t.beginn)) : null })),
        heute,
        s.monateNach,
      );
      const link = await terminLinkFuer(["inspektion", "oelwechsel"]);
      let gesendet = 0;
      for (const b of faellig) {
        const kunde = kunden.get(b.kunde_id);
        if (!kunde) continue;
        const fz = zeilen.find((t) => t.id === b.id)?.fahrzeug ?? null;
        const m = mailTexte(e, "inspektion", { name: kunde.name, fahrzeug: fahrzeugAngabe(fz), fuer_fahrzeug: fuerFahrzeug(fz), letzter_besuch: `im ${monatText(b.tag!)}` });
        if (await versand("service", `${b.fahrzeug_id ?? b.kunde_id}:${b.id}`, (key) => werbungSenden(key, kunde, m, "Wenn es so weit ist, können Sie sich [hier einen freien Termin aussuchen].", link)) === "gesendet") gesendet++;
      }
      return gesendet;
    });

    await schritt("datev", async () => {
      const d = e.automatik.datev;
      if (!d.aktiv || !d.email) return "nicht fällig";
      // Fällig ab dem 1. und an jedem weiteren Tag, bis der Vormonat raus ist: Fiel der Takt am 1. aus, wird
      // nachgeholt. Doppelt geht nichts raus, automatik_log hält den Monat fest.
      const vormonat = plusMonate(`${heute.slice(0, 7)}-01`, -1).slice(0, 7);
      let inhaltBericht = "";
      const stand = await versand("datev", vormonat, async (key) => {
        const { zip, anzahl, eingang } = await monatsexport(vormonat, d);
        const m = mailTexte(e, "datev", { monat: `${vormonat.slice(5)}/${vormonat.slice(0, 4)}`, anzahl: String(anzahl) });
        const inhalt = await mail(e.firma, { bausteine: [{ art: "absatz", text: m.text }] });
        await automatischSenden(key, { an: d.email, betreff: m.betreff, antwortAn: e.firma.email, ...inhalt, anhaenge: [{ dateiname: `${e.firma.name.replace(/\W+/g, "-")}-${vormonat}.zip`, inhalt: zip, typ: "application/zip" }] });
        inhaltBericht = `${anzahl} Rechnungen${eingang ? ` und ${eingang} Eingangsrechnungen` : ""} gesendet`;
      });
      return inhaltBericht || stand;
    });

    await schritt("aufraeumen", async () => {
      const tag = new Date(jetzt - 86400000).toISOString();
      const halbesJahr = new Date(jetzt - 183 * 86400000).toISOString();
      await db().from("formular_versuche").delete().lt("erstellt_am", tag);
      // Bewerbungen 6 Monate nach Zusage/Absage löschen, samt Lebenslauf
      const { data: alt } = await db().from("bewerbungen").select("id, lebenslauf_pfad").lt("abgeschlossen_am", halbesJahr);
      const dateien = (alt ?? []).map((b) => b.lebenslauf_pfad).filter(Boolean) as string[];
      if (dateien.length) {
        const { error } = await db().storage.from("bewerbungen").remove(dateien);
        if (error) throw error;
      }
      if (alt?.length) await db().from("bewerbungen").delete().in("id", alt.map((b) => b.id));
      await db().from("webhook_zustellungen").delete().eq("status", "ok").lt("aktualisiert_am", new Date(jetzt - 30 * 86400000).toISOString());
      await db().from("ereignisse").delete().lt("erstellt_am", halbesJahr);
      return `${alt?.length ?? 0} Bewerbungen gelöscht`;
    });

    // Geräte: Prüfungen, Fristen, Verträge. Nachholen ist eingebaut: Was im Vorlauf liegt oder überfällig ist,
    // wird gemeldet, sobald der Takt läuft, je Anlass und Stufe genau einmal.
    await schritt("geraete", async () => (await import("./geraete/erinnerung")).geraeteErinnern(einmalig));

    // Fahrzeugscheine 90 Tage nach dem Hochladen und liegengebliebene Uploads löschen (Datenschutz, Halterdaten)
    await schritt("fahrzeugscheine", async () => `${await (await import("./fahrzeugschein")).scheineAufraeumen()} gelöscht`);

    // Eigener Schritt: Fehlt die Migration fürs Fehlerprotokoll noch, soll das Aufräumen oben trotzdem laufen.
    await schritt("fehlerprotokoll", async () => `${await protokollAufraeumen()} alte Fehler entfernt`);

    // App-Nutzung nach 90 Tagen löschen (eigener Schritt, ohne Migration meldet er nur „Migration fehlt“)
    await schritt("nutzung", async () => (await import("./nutzung/daten")).nutzungAufraeumen());
  }
  // Spur für die Anzeige „Zeitsteuerung läuft“ in App und Verwaltung (und für den Rückfall unten)
  await db().from("automatik_log").upsert({ art: "takt", bezug: "letzter", erstellt_am: new Date().toISOString() }, { onConflict: "art,bezug" });
  return bericht;
}

/** Wann der Takt zuletzt durchgelaufen ist; null = noch nie (Zeitsteuerung nicht eingerichtet). */
export async function letzterTakt(): Promise<Date | null> {
  const { data } = await db().from("automatik_log").select("erstellt_am").eq("art", "takt").eq("bezug", "letzter").maybeSingle();
  return data ? new Date(data.erstellt_am as string) : null;
}

/** Wann zuletzt ein Aufruf der Zeitsteuerung abgelehnt wurde (CRON_SECRET passt nicht); null = nie. */
export async function letzteAblehnung(): Promise<Date | null> {
  const { data } = await db().from("automatik_log").select("erstellt_am").eq("art", "takt").eq("bezug", "abgelehnt").maybeSingle();
  return data ? new Date(data.erstellt_am as string) : null;
}

/** Läuft der Takt? Mehr als 5 Minuten ohne Lauf (er kommt jede Minute) heißt: Die Zeitsteuerung ruft nicht (mehr) an. */
export function taktLaeuft(zuletzt: Date | null, jetzt: number): boolean {
  return Boolean(zuletzt && jetzt - zuletzt.getTime() < 5 * 60000);
}

let zuletztNachgeholt = 0;

/**
 * Rückfall, wenn die Zeitsteuerung nicht anruft: Beim Öffnen von App oder Verwaltung werden fällige
 * Erinnerungen nachgeholt (höchstens einmal pro Minute und Server-Instanz). Läuft der Takt, tut das nichts;
 * doppelt verschickt wird ohnehin nie (automatik_log).
 */
export async function erinnerungenNachholen(): Promise<void> {
  const jetzt = Date.now();
  if (jetzt - zuletztNachgeholt < 60000) return;
  zuletztNachgeholt = jetzt;
  const zuletzt = await letzterTakt();
  if (zuletzt && jetzt - zuletzt.getTime() < 3 * 60000) return;
  await erinnerungenSenden(einmalig);
}

