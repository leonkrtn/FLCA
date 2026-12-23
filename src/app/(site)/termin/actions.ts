"use server";

import { type Ergebnis, istEmail, istSpam, istTelefon, text, werteAus } from "@/lib/forms";
import { sicher } from "@/lib/sicher";
import { imLimit } from "@/lib/limit";
import { anfrageStellen, TerminFehler } from "@/lib/termine";
import { istDatum } from "@/lib/zeit";
import { datumLangText, zeit } from "@/lib/format";
import { scheinImEingang, scheinNoetig } from "@/lib/fahrzeugschein";
import { aktuellesKonto } from "@/lib/konto/sitzung";

export async function anfrageSenden(_vorher: Ergebnis, formData: FormData): Promise<Ergebnis> {
  return sicher(formData, async () => {
    const eingabe = {
      leistungIds: formData.getAll("leistung").filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 40)),
      datum: text(formData, "datum", 10),
      uhrzeit: text(formData, "uhrzeit", 5),
      name: text(formData, "name", 120),
      email: text(formData, "email", 160).toLowerCase(),
      telefon: text(formData, "telefon", 40),
      kennzeichen: text(formData, "kennzeichen", 16),
      fahrzeug: text(formData, "fahrzeug", 120),
      notiz: text(formData, "notiz", 1500),
      fahrzeugId: text(formData, "fahrzeug_id", 40) || undefined,
      scheinPfad: text(formData, "schein", 80) || undefined,
    };
    const konto = await aktuellesKonto();

    const fehler: Record<string, string> = {};
    if (!eingabe.leistungIds.length) fehler.zeit = "Bitte zuerst eine Leistung wählen.";
    if (!eingabe.name) fehler.name = "Bitte Ihren Namen angeben.";
    if (!istTelefon(eingabe.telefon)) fehler.telefon = "Bitte eine Telefonnummer angeben, unter der wir Sie erreichen.";
    if (!istEmail(eingabe.email)) fehler.email = "Bitte eine gültige E-Mail-Adresse angeben. Dorthin schicken wir die Bestätigung.";
    // Bewusst großzügig: auch ausländische und Saisonkennzeichen sollen durchgehen.
    if (!/^[\p{L}\d][\p{L}\d -]{1,14}$/u.test(eingabe.kennzeichen) || !/\d/.test(eingabe.kennzeichen)) {
      fehler.kennzeichen = "Bitte das Kennzeichen angeben, z. B. OF-AB 123.";
    }
    if (!istDatum(eingabe.datum) || !/^\d{2}:\d{2}$/.test(eingabe.uhrzeit)) fehler.zeit ??= "Bitte einen Termin auswählen.";
    // Fahrzeugschein: Pflicht, außer angemeldet mit einem eigenen Fahrzeug, das schon alle Angaben hat
    if (await scheinNoetig(konto?.kunde.id, eingabe.fahrzeugId)) {
      if (!eingabe.scheinPfad) fehler.schein = "Bitte ein Foto oder PDF Ihres Fahrzeugscheins hochladen.";
      else if (!(await scheinImEingang(eingabe.scheinPfad))) fehler.schein = "Der Fahrzeugschein ist nicht angekommen. Bitte noch einmal hochladen.";
    }
    if (Object.keys(fehler).length) return { status: "fehler", fehler, werte: werteAus(formData), versuch: Date.now() };

    // Nie still verwerfen: Hat ein Passwort-Manager die Falle gefüllt, glaubte ein echter Kunde sonst, er habe einen
    // Termin. Das Formular baut sich neu auf, die Falle ist dann leer und das nächste Absenden geht durch.
    if (istSpam(formData)) return { status: "fehler", meldung: "Ihre Anfrage ist noch nicht abgeschickt. Bitte tippen Sie noch einmal auf „Termin anfragen“.", werte: werteAus(formData), versuch: Date.now() };
    const limit = await imLimit("termin");
    if (limit !== "ok") {
      return {
        status: "fehler",
        meldung: limit === "limit" ? "Zu viele Anfragen in kurzer Zeit. Bitte rufen Sie uns an." : "Die Anfrage konnte gerade nicht geprüft werden. Bitte noch einmal versuchen.",
        werte: werteAus(formData),
        versuch: Date.now(),
      };
    }

    try {
      const termin = await anfrageStellen({ ...eingabe, kontoKundeId: konto?.kunde.id });
      return {
        status: "ok",
        daten: { token: termin.token, leistung: termin.leistung_name, wann: `${datumLangText(termin.beginn)}, ${zeit(termin.beginn)} Uhr`, email: eingabe.email, frei: termin.wunschzeit_frei !== false },
      };
    } catch (error) {
      if (error instanceof TerminFehler) return { status: "fehler", meldung: error.message, fehler: { zeit: error.message }, werte: werteAus(formData), versuch: Date.now() };
      throw error;
    }
  }, true);
}
