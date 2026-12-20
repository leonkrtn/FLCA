import "server-only";
import { einstellungen } from "./einstellungen";
import { ENV } from "./env";
import { melden, verlauf } from "./ereignisse";
import { fehlerMelden, weich } from "./fehler";
import { datumLangText, euro, zeit } from "./format";
import { mailTexte } from "./email/texte";
import { mail } from "./email/vorlagen";
import { kvPerToken } from "./rechnung/kostenvoranschlaege";
import { mailer } from "./services/email";
import { pushSenden } from "./services/push";
import { db, dbRoh } from "./supabase/admin";
import { stornieren, type Termin, terminLaden, terminPerToken } from "./termine";
import { vertragBezeichnung, type WiderrufVorlage, widerrufErstattet, widerrufSagtAb } from "./widerruf-regeln";
import { nachWiderruf } from "./zahlung/daten";

/**
 * Widerrufsfunktion nach § 356a BGB (Pflicht seit 19.06.2026 für Verträge über eine Online-Oberfläche: Terminlink,
 * KV-Link, Bezahlseite). Seite `/vertrag-widerrufen`, im Fuß jeder Seite verlinkt und am Termin, am KV und an der
 * Zahlung mit dem Vertrag vorausgefüllt. Der Kunde nennt Name, Vertrag und E-Mail und bestätigt mit „Widerruf
 * bestätigen“; dann geht sofort die Eingangsbestätigung mit Inhalt, Datum und Uhrzeit raus (Abs. 4).
 *
 * Mit Link zu einem Termin, an dem noch nichts angefangen hat, sagt der Widerruf ihn selbst ab und erstattet, was in
 * der Frist gezahlt wurde. Alles andere (Arbeiten begonnen, Wertersatz, kein Link) klärt das Büro nach dem Hinweis.
 * Der Widerruf gilt auch, wenn die Tabelle fehlt (Migration „widerruf“): Die Bestätigungsmail ist dann der Beleg.
 */

const abgabeText = (beginn: string | null) => (beginn ? `am ${datumLangText(beginn)} um ${zeit(beginn)} Uhr` : null);

/** Felder vorausfüllen, wenn der Kunde vom Termin, Kostenvoranschlag oder der Zahlung kommt. */
export async function widerrufVorlage(terminToken = "", kvToken = ""): Promise<WiderrufVorlage> {
  const t = terminToken ? await terminPerToken(terminToken) : null;
  if (t) {
    return {
      name: t.kunde?.name ?? "",
      email: t.kunde?.email ?? "",
      vertrag: vertragBezeichnung({ leistung_name: t.leistung_name, auftrag_nummer: t.auftrag_nummer, abgabe: abgabeText(t.beginn), kennzeichen: t.fahrzeug?.kennzeichen }),
      termin: t.token,
      kv: "",
    };
  }
  const kv = kvToken ? await kvPerToken(kvToken) : null;
  if (kv) {
    return {
      name: kv.empfaenger.name ?? "",
      email: kv.empfaenger.email ?? "",
      vertrag: [`Auftrag aus Kostenvoranschlag ${kv.nummer ?? ""}`.trim(), kv.fahrzeug?.kennzeichen ?? ""].filter(Boolean).join(", "),
      termin: "",
      kv: kv.token,
    };
  }
  return { name: "", vertrag: "", email: "", termin: "", kv: "" };
}

/** Der Widerruf ist eingegangen: festhalten, bestätigen, Termin und Zahlung erledigen, Büro benachrichtigen. */
export async function widerrufErklaeren(eingabe: { name: string; vertrag: string; email: string; termin: string; kv: string }): Promise<{ eingang: string }> {
  const jetzt = new Date();
  const eingang = `${datumLangText(jetzt.toISOString())} um ${zeit(jetzt.toISOString())} Uhr`;
  const kv = !eingabe.termin && eingabe.kv ? await kvPerToken(eingabe.kv) : null;
  const termin: Termin | null = eingabe.termin ? await terminPerToken(eingabe.termin) : kv?.termin_id ? await terminLaden(kv.termin_id) : null;

  // 1. Festhalten. Scheitert das, gilt der Widerruf trotzdem; das Fehlerprotokoll zeigt, dass die Tabelle fehlt.
  let widerrufId: string | null = null;
  const { data, error } = await dbRoh()
    .from("widerrufe")
    .insert({ eingang_am: jetzt.toISOString(), name: eingabe.name, vertrag: eingabe.vertrag, email: eingabe.email, termin_id: termin?.id ?? null, kunde_id: termin?.kunde?.id ?? kv?.kunde_id ?? null })
    .select("id")
    .single();
  if (error) await fehlerMelden(new Error(`Widerruf nicht gespeichert (${error.code ?? "?"}: ${error.message}). Migration „widerruf“ ausgeführt?`), "Widerruf festhalten");
  else widerrufId = (data as { id: string }).id;

  // 2. Eingangsbestätigung sofort (§ 356a Abs. 4 BGB): Inhalt der Erklärung, Datum und Uhrzeit setzt der Code dazu
  const e = await einstellungen();
  const m = mailTexte(e, "widerruf_eingang", { name: eingabe.name });
  const bestaetigung = await mail(e.firma, {
    bausteine: [
      { art: "absatz", text: m.text },
      { art: "absatz", text: `Ihr Widerruf ist am ${eingang} bei uns eingegangen. Ihre Erklärung: ${eingabe.name} widerruft den Vertrag „${eingabe.vertrag}“. Diese Bestätigung geht an ${eingabe.email}.` },
    ],
  });
  const gesendet = await mailer().senden({ an: eingabe.email, betreff: m.betreff, ...bestaetigung, antwortAn: e.firma.email });
  if (!gesendet.ok) await fehlerMelden(new Error(`Eingangsbestätigung zum Widerruf ${widerrufId ?? "(nicht gespeichert)"} nicht versendet: ${gesendet.fehler}`), "Widerruf bestätigen");

  // 3. Termin und Zahlung: erst erstatten (in der Frist auch Einbehaltenes), dann absagen, solange nichts angefangen hat
  const ergebnis: string[] = [];
  if (termin) {
    await verlauf("termin", termin.id, `Widerruf über die Website eingegangen (${eingang})`, null);
    if (widerrufErstattet(termin, jetzt)) {
      const erstattet = await weich(() => nachWiderruf(termin.id), 0, "Anzahlung nach Widerruf");
      if (erstattet) ergebnis.push(`${euro(erstattet)} erstattet`);
    }
    if (widerrufSagtAb(termin, jetzt)) {
      const ok = await weich(async () => (await stornieren(termin.id, { kunde: true, widerruf: true }, "Widerruf"), true), false, "Termin nach Widerruf absagen");
      ergebnis.push(ok ? "Termin abgesagt" : "Termin konnte nicht abgesagt werden, bitte von Hand");
    } else if (!widerrufErstattet(termin, jetzt)) {
      ergebnis.push("Arbeiten laufen oder sind erledigt: Erstattung und Wertersatz bitte von Hand klären");
    }
  } else {
    ergebnis.push("Kein Termin verknüpft: Vertrag bitte von Hand zuordnen");
  }
  if (widerrufId) await weich(db().from("widerrufe").update({ ergebnis: ergebnis.join("; ") }).eq("id", widerrufId), undefined, "Widerruf festhalten");

  // 4. Büro benachrichtigen (nur Text) und Ereignis
  await weich(() => bueroBenachrichtigen(eingabe, eingang, termin, ergebnis), undefined, "Widerruf ans Büro");
  await melden("widerruf.eingegangen", { widerruf_id: widerrufId, termin_id: termin?.id ?? null, kunde_id: termin?.kunde?.id ?? kv?.kunde_id ?? null, eingang_am: jetzt.toISOString() });
  return { eingang };
}

async function bueroBenachrichtigen(eingabe: { name: string; vertrag: string; email: string }, eingang: string, termin: Termin | null, ergebnis: string[]): Promise<void> {
  const e = await einstellungen();
  const betreff = mailTexte(e, "intern_widerruf", { name: eingabe.name }).betreff;
  const { text } = await mail(e.firma, {
    signatur: false,
    bausteine: [
      {
        art: "fakten",
        zeilen: [
          ["Eingang", eingang],
          ["Name", eingabe.name],
          ["E-Mail", eingabe.email],
          ["Vertrag", eingabe.vertrag],
          ["Erledigt", ergebnis.join("; ")],
        ],
      },
      { art: "absatz", text: "Die Eingangsbestätigung ist an den Kunden gegangen. Gezahltes muss binnen 14 Tagen zurück (§ 357 BGB)." },
      ...(termin ? [{ art: "link" as const, text: "Termin öffnen", url: `${ENV.siteUrl}/admin/termine/${termin.id}` }] : []),
    ],
  });
  const an = e.benachrichtigung.emails.length ? e.benachrichtigung.emails : [e.firma.email];
  await Promise.all([
    mailer().senden({ an, betreff, text, antwortAn: eingabe.email }),
    pushSenden({ rollen: ["inhaber", "buero"] }, { titel: betreff, text: eingabe.vertrag, url: termin ? `/app/termine/${termin.id}` : "/admin", tag: `widerruf-${termin?.id ?? eingang}` }),
  ]);
}
