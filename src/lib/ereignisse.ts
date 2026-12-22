import "server-only";
import { createHmac } from "node:crypto";
import { after } from "next/server";
import { db } from "./supabase/admin";
import { fehlerMelden } from "./fehler";
import { testmodus } from "./services/testmodus";
import { webhookPruefen } from "./systemcheck/regeln";

/**
 * Alle Ereignisse, die das System nach außen meldet. Neue Module ergänzen hier ihre Typen. Externe
 * Dienste (n8n, Make, Zapier, eigene Skripte) abonnieren sie als Webhook oder lesen sie über
 * GET /api/v1/ereignisse. Der Kern muss dafür nie angefasst werden.
 */
export const EREIGNIS_TYPEN = {
  "termin.angefragt": "Ein Kunde hat einen Termin angefragt",
  "termin.bestaetigt": "Ein Termin wurde bestätigt",
  "termin.abgelehnt": "Eine Anfrage wurde abgelehnt",
  "termin.storniert": "Ein Termin wurde storniert",
  "termin.verschoben": "Ein Termin wurde verschoben",
  "termin.erledigt": "Ein Auftrag wurde abgeschlossen",
  "termin.nicht_erschienen": "Der Kunde ist zu einem bestätigten Termin nicht erschienen",
  "termin.geloescht": "Ein Termin wurde endgültig gelöscht (mit ihm seine Kostenvoranschläge: kostenvoranschlaege)",
  "termin.zeit_aufgehoben": "Ein Termin entfällt, der Werkstattauftrag daran bleibt und wartet wieder ohne Termin (vorher_beginn, anlass)",
  "termin.abholung": "Dem Kunden wurde ein Abholtermin für sein fertiges Auto geschickt (abholung_am)",
  "termin.gegenvorschlag": "Dem Kunden wurde statt seiner Wunschzeit eine andere Zeit vorgeschlagen",
  "termin.zugewiesen": "Ein Termin wurde einem Mitarbeiter zugeteilt oder abgenommen (vorher = bisherige Person)",
  "termin.kunde_verknuepft": "Ein Termin wurde mit einem anderen Kunden verknüpft",
  "auftrag.angelegt": "Ein Werkstattauftrag wurde am Termin angelegt",
  "auftrag.versendet": "Ein Werkstattauftrag wurde dem Kunden zur Freigabe gesendet",
  "auftrag.erteilt": "Der Kunde hat einen Werkstattauftrag erteilt (Unterschrift, online oder Kostenvoranschlag)",
  "auftrag.zurueckgenommen": "Die Erteilung eines Werkstattauftrags wurde zurückgenommen",
  "auftrag.mehrkosten_freigegeben": "Der Kunde hat Mehrkosten über der Kostengrenze zugestimmt (freigegeben_bis_cent, wie)",
  "zusatzarbeit.gesendet": "Zusatzarbeiten liegen dem Kunden zur Freigabe vor (zusatzarbeiten mit Titel und Preis)",
  "zusatzarbeit.genehmigt": "Der Kunde hat Zusatzarbeiten genehmigt, sie stehen jetzt im Auftrag (wie, zusatzarbeiten)",
  "zusatzarbeit.abgelehnt": "Der Kunde hat Zusatzarbeiten abgelehnt, sie bleiben zurückgestellt in der Fahrzeugakte (wie, zusatzarbeiten)",
  "auftrag.fertig": "Die Werkstatt hat einen Auftrag fertig gemeldet (rechnung_id = angelegter Rechnungsentwurf)",
  "nummernkreis.geaendert": "Der Nummernkreis der Rechnungen wurde geändert (vorher, nachher, von wem)",
  "rechnung.gestellt": "Eine Rechnung wurde gestellt",
  "rechnung.versendet": "Eine Rechnung wurde per E-Mail versendet",
  "rechnung.erinnert": "Der Kunde wurde an eine überfällige Rechnung erinnert (per E-Mail, offen_cent = offener Betrag)",
  "rechnung.bezahlt": "Eine Rechnung wurde als bezahlt markiert",
  "rechnung.unbezahlt": "Eine Zahlung wurde zurückgenommen, die Rechnung ist wieder offen",
  "rechnung.storniert": "Eine Rechnung wurde storniert (zu_erstatten = auf das Original wurde gezahlt, Geld geht zurück)",
  "rechnung.korrigiert": "Eine Rechnung wurde berichtigt: Original storniert, neue Fassung gestellt (original_nummer, grund, bereits_bezahlt_cent)",
  "rechnung.termin_verknuepft": "Eine Rechnung wurde mit einem Termin verknüpft oder davon gelöst",
  "kostenvoranschlag.abgeschlossen": "Ein Kostenvoranschlag wurde abgeschlossen (Nummer vergeben)",
  "kostenvoranschlag.versendet": "Ein Kostenvoranschlag wurde per E-Mail versendet",
  "kostenvoranschlag.angenommen": "Ein Kostenvoranschlag wurde angenommen",
  "kostenvoranschlag.abgelehnt": "Ein Kostenvoranschlag wurde abgelehnt",
  "kostenvoranschlag.umgewandelt": "Aus einem Kostenvoranschlag wurde ein Rechnungsentwurf",
  "kostenvoranschlag.termin_verknuepft": "Ein Kostenvoranschlag wurde mit einem Termin verknüpft oder davon gelöst",
  "kunde.angelegt": "Ein neuer Kunde wurde angelegt",
  "kunde.geaendert": "Kundendaten wurden geändert (z. B. vom Kunden selbst am Kundenbildschirm)",
  "kunde.geloescht": "Ein Kunde wurde gelöscht, mit seinen Fahrzeugen (nur Kundennummer, ohne Namen)",
  "konto.angelegt": "Ein Kunde hat ein Kundenkonto angelegt (verknuepft = mit einem Kunden aus der Kartei über die E-Mail)",
  "fahrzeug.angelegt": "Ein Kunde hat im Kundenkonto ein Fahrzeug angelegt",
  "fahrzeug.geaendert": "Ein Kunde hat im Kundenkonto die Angaben seines Fahrzeugs geändert (Kennzeichen, Marke, Modell, HU, Reifen, Kilometer)",
  "fahrzeugschein.hochgeladen": "Ein Fahrzeugschein wurde hochgeladen (quelle = anfrage, konto, link, kostenvoranschlag, auftrag)",
  "zahlung.angefordert": "Für einen bestätigten Termin wurde eine Anzahlung angefordert (anzahlung_cent)",
  "zahlung.eingegangen": "Eine Anzahlung oder Vorabzahlung ist eingegangen (art = anzahlung oder voll, betrag_cent)",
  "zahlung.erstattet": "Eine Anzahlung wurde erstattet",
  "widerruf.eingegangen": "Ein Kunde hat über „Vertrag widerrufen“ auf der Website widerrufen (widerruf_id, termin_id, kunde_id, eingang_am)",
  "zahlung.einbehalten": "Eine Anzahlung wurde als Ausfallgebühr einbehalten",
  "treue.punkte": "Punkte wurden gutgeschrieben oder zurückgenommen (punkte, art)",
  "praemie.eingeloest": "Ein Kunde hat Punkte gegen eine Prämie eingelöst (name, punkte, code)",
  "praemie.erledigt": "Eine Prämie wurde in der Werkstatt ausgegeben oder storniert (status)",
  "daten.importiert": "Kunden, Fahrzeuge und frühere Rechnungen wurden aus CSV-Dateien übernommen (ein Ereignis je Übernahme, mit Anzahlen)",
  "notiz.angelegt": "Eine Notiz wurde angelegt (Inhalt nur bei Büro-Notizen)",
  "notiz.erinnert": "Eine Erinnerung wurde per Push verschickt",
  "notiz.erledigt": "Eine Notiz wurde erledigt",
  "einlagerung.angelegt": "Räder wurden eingelagert",
  "einlagerung.ausgelagert": "Räder wurden ausgelagert",
  "bewerbung.eingegangen": "Eine Bewerbung ist eingegangen",
  "abwesenheit.beantragt": "Urlaub beantragt oder krank gemeldet",
  "abwesenheit.eingetragen": "Eine Abwesenheit gilt (genehmigt, krank gemeldet oder vom Inhaber eingetragen)",
  "zeit.gestempelt": "Ein Mitarbeiter hat ein- oder ausgestempelt",
  "zeit.pause": "Ein Mitarbeiter hat eine Pause begonnen oder beendet",
  "zeit.ausserhalb": "Außerhalb der Werkstatt gestempelt: Einstempeln wurde gesperrt (art = kommt), Ausstempeln bestätigt (art = geht, mit ende und angepasst)",
  "auftrag.meldung": "Die Werkstatt meldet am Auftrag einen Befund oder fordert ein Teil an",
  "mail.eingegangen": "Eine Mail ist eingegangen (postfach = firma oder person; Inhalt und Absender nur beim Firmenpostfach)",
  "geraet.angelegt": "Ein Gerät wurde angelegt (inventarnummer, name)",
  "geraet.stoerung": "An einem Gerät wurde ein Schaden oder Defekt gemeldet (art = schaden oder defekt)",
  "geraet.behoben": "Eine Störung an einem Gerät ist behoben",
  "geraet.erledigt": "Eine Prüfung, Wartung, Kalibrierung oder Pflege an einem Gerät wurde eingetragen (art, ergebnis)",
  "geraet.ausgegeben": "Ein Gerät wurde an eine Person ausgegeben oder zurückgegeben (zurueck = true)",
  "geraet.abgang": "Ein Gerät ist ausgeschieden (Verkauf, Verschrottung, Diebstahl, Rückgabe)",
  "geraet.unterweisung": "Eine Person hat die Unterweisung an einem Gerät bestätigt",
  "partner.angelegt": "Ein Partner (Lieferant, Service, Prüfer …) wurde angelegt",
  "eingangsrechnung.angelegt": "Eine Eingangsrechnung wurde erfasst",
  "eingangsrechnung.bezahlt": "Eine Eingangsrechnung wurde als bezahlt markiert (oder wieder offen: offen = true)",
  "mail.gesendet": "Eine Mail wurde aus der Anwendung gesendet (postfach = firma oder person)",
  "ablauf.angelegt": "Ein Ablaufplan wurde angelegt (termin_id leer = Plan ohne Termin)",
  "ablauf.erledigt": "Ein Ablaufplan wurde abgeschlossen (offen = Punkte, die nicht abgehakt waren; wie = app oder scan)",
  "ablauf.eingescannt": "Eine ausgedruckte Seite eines Ablaufplans wurde eingescannt und übernommen (abgehakt, zurueckgenommen)",
} as const;

export type EreignisTyp = keyof typeof EREIGNIS_TYPEN;

/**
 * Zeichnet ein Ereignis auf und stellt es nach der Antwort an passende Webhooks zu. Wirft nie. Im Testmodus
 * (Systemcheck) wird nichts aufgezeichnet: Abonnenten sollen keine Ereignisse aus einer Probe bekommen.
 */
export async function melden(typ: EreignisTyp, daten: Record<string, unknown>): Promise<void> {
  if (testmodus()) return;
  try {
    const { data: ereignis, error } = await db().from("ereignisse").insert({ typ, daten }).select("id").single();
    if (error || !ereignis) throw error;
    const { data: hooks } = await db().from("webhooks").select("id, typen").eq("aktiv", true);
    const passend = (hooks ?? []).filter((h) => (h.typen as string[]).includes("*") || (h.typen as string[]).includes(typ));
    if (!passend.length) return;
    await db()
      .from("webhook_zustellungen")
      .insert(passend.map((h) => ({ webhook_id: h.id, ereignis_id: ereignis.id })));
    after(() => zustellen());
  } catch (error) {
    await fehlerMelden(error, `Ereignis ${typ} melden`);
  }
}

/** Signatur nach dem Muster von Stripe: „t=<Unixzeit>,v1=<HMAC-SHA256 über "t.body">“. */
export function signatur(geheimnis: string, body: string, zeit = Math.floor(Date.now() / 1000)): string {
  const v1 = createHmac("sha256", geheimnis).update(`${zeit}.${body}`).digest("hex");
  return `t=${zeit},v1=${v1}`;
}

const WARTEZEITEN_MIN = [1, 5, 30, 120, 720, 1440];

/** Stellt fällige Webhooks zu. Läuft nach jedem Ereignis und im Minutentakt (Wiederholungen). */
export async function zustellen(limit = 25): Promise<number> {
  // Testmodus (Systemcheck): nichts zustellen, nur die Adressen der aktiven Webhooks prüfen
  const probe = testmodus();
  if (probe) {
    const { data: hooks } = await db().from("webhooks").select("name, url").eq("aktiv", true);
    for (const h of hooks ?? []) probe.push({ kanal: "webhook", an: [h.url as string], text: h.name as string, fehler: webhookPruefen(h.url as string) });
    return 0;
  }
  const { data: offen } = await db()
    .from("webhook_zustellungen")
    .select("id, versuche, webhooks(url, geheimnis, aktiv), ereignisse(id, typ, daten, erstellt_am)")
    .eq("status", "offen")
    .lte("naechster_versuch", new Date().toISOString())
    .order("id")
    .limit(limit);

  let zugestellt = 0;
  for (const z of offen ?? []) {
    const hook = z.webhooks as unknown as { url: string; geheimnis: string; aktiv: boolean } | null;
    const ereignis = z.ereignisse as unknown as { id: number; typ: string; daten: unknown; erstellt_am: string } | null;
    if (!hook || !ereignis || !hook.aktiv) {
      await db().from("webhook_zustellungen").update({ status: "fehler", letzte_antwort: "Webhook inaktiv" }).eq("id", z.id);
      continue;
    }
    const body = JSON.stringify({ id: ereignis.id, typ: ereignis.typ, zeit: ereignis.erstellt_am, daten: ereignis.daten });
    let antwort = "";
    let ok = false;
    try {
      const res = await fetch(hook.url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-flc-ereignis": ereignis.typ, "x-flc-signatur": signatur(hook.geheimnis, body) },
        body,
        signal: AbortSignal.timeout(8000),
      });
      ok = res.ok;
      antwort = `HTTP ${res.status}`;
    } catch (error) {
      antwort = error instanceof Error ? error.message : "Fehler";
    }
    const versuche = z.versuche + 1;
    const warte = WARTEZEITEN_MIN[versuche - 1];
    await db()
      .from("webhook_zustellungen")
      .update({
        status: ok ? "ok" : warte === undefined ? "fehler" : "offen",
        versuche,
        letzte_antwort: antwort.slice(0, 300),
        naechster_versuch: new Date(Date.now() + (warte ?? 0) * 60000).toISOString(),
        aktualisiert_am: new Date().toISOString(),
      })
      .eq("id", z.id);
    if (ok) zugestellt++;
  }
  return zugestellt;
}

/** Eintrag im Verlauf eines Termins, einer Rechnung oder Bewerbung. */
export async function verlauf(bezugTyp: string, bezugId: string, text: string, von?: string | null) {
  await db().from("verlauf").insert({ bezug_typ: bezugTyp, bezug_id: bezugId, text, von: von ?? null });
}
