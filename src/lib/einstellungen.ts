import "server-only";
import { cache } from "react";
import { ENV, KONFIGURIERT } from "./env";
import { db, DbFehler, dbRoh } from "./supabase/admin";
import { fehlerMelden } from "./fehler";
import { firmenAdresse } from "./mail/adressen";
import type { MailTexteEinstellung } from "./email/texte";
import { WHATSAPP_STANDARD, type WhatsappVorlage } from "./whatsapp";
import { type Stufe, STUFEN_STANDARD } from "./treue/regeln";

/** Zeitfenster als „HH:MM“, z. B. ["08:30", "13:00"]. */
export type Fenster = [string, string];

/** Wochentag 1 = Montag … 7 = Sonntag. */
export type Oeffnungszeiten = Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", Fenster[]>;

export type Einstellungen = {
  firma: {
    name: string;
    inhaber: string;
    titel: string;
    rechtsform: string;
    kammer: string;
    strasse: string;
    plz: string;
    ort: string;
    telefon: string;
    whatsapp: string;
    email: string;
    instagram: string;
    hinweisAnfahrt: string;
    googleBewertungLink: string;
    googleNote: string;
    googleAnzahl: string;
    /** Wann Note und Anzahl zuletzt geändert wurden („YYYY-MM-DD“, setzt `firmaSpeichern`), steht als Stand auf der Startseite */
    googleStand: string;
    steuernummer: string;
    ustId: string;
    iban: string;
    bic: string;
    bank: string;
  };
  oeffnungszeiten: Oeffnungszeiten;
  buchung: {
    aktiv: boolean;
    /** Wie viele Fahrzeuge gleichzeitig bearbeitet werden können */
    kapazitaet: number;
    pufferMin: number;
    rasterMin: number;
    /** Mindestabstand einer Anfrage zum Termin */
    vorlaufStd: number;
    /** So weit im Voraus ist eine Anfrage möglich */
    maxTage: number;
    /** So lange hält eine unbestätigte Anfrage ihren Slot */
    haltenStd: number;
    /** Bis so kurz vorher geht die Absage über den Kundenlink; danach ruft er an (eine Reservierung ist immer kostenfrei absagbar, AGB § 10) */
    stornoFristStd: number;
    /**
     * Online-Anfrage nur mit Fahrzeugschein (Foto oder PDF). Ausgenommen: angemeldete Kunden, deren gewähltes
     * Fahrzeug schon alle Pflichtangaben hat (src/lib/fahrzeug-daten.ts).
     */
    scheinPflicht: boolean;
    /** Hinweis zu Festpreisen bei der Buchung, auf der Preistafel, in Bestätigung und Zahlungslink */
    mehrkostenHinweis: string;
  };
  /** Kundenkonto auf der Website (/konto), Anmeldung mit Code per Mail */
  kundenkonto: { aktiv: boolean };
  /** Treueprogramm, nur für Kunden mit Konto und ab dessen Anlage */
  treue: {
    aktiv: boolean;
    /** Punkte je Euro einer bezahlten Rechnung */
    punkteJeEuro: number;
    /** Punkte verfallen so viele Jahre nach der Gutschrift (0 = nie) */
    verfallJahre: number;
    stufen: Stufe[];
  };
  /**
   * Anzahlung bei Online-Terminen (Zahlungslink nach der Bestätigung). Wirkt nur, wenn zusätzlich der
   * Zahlungsanbieter eingerichtet ist (STRIPE_SECRET_KEY, src/lib/services/zahlung.ts).
   */
  anzahlung: {
    aktiv: boolean;
    /** Standard je Leistung, an der Leistung abweichend einstellbar */
    standardCent: number;
    /** So lange nach der Bestätigung hat der Kunde Zeit zu zahlen, sonst verfällt der Termin */
    zahlungsfristStd: number;
    /** Absage bis so viele Stunden vorher: Anzahlung zurück; später oder nicht erschienen: einbehalten (nie in der Widerrufsfrist, siehe zahlung/regeln.ts) */
    erstattungFristStd: number;
  };
  /** Formulare am Auftrag (Achsvermessung, AU …): Arten und ob sie der Kunde standardmäßig sieht */
  formulare: { arten: { name: string; fuerKunde: boolean }[] };
  rechnung: {
    zahlungszielTage: number;
    fusstext: string;
    einleitung: string;
    /** Stundensätze netto je Lohnart. Der erste ist der Standard für neue Lohnzeilen. */
    stundensaetze: { name: string; netto_cent: number }[];
    /** Standard-Aufschlag auf den Teile-Einkaufspreis in Prozent, je Position änderbar */
    aufschlagProzent: number;
  };
  kostenvoranschlag: {
    /** So lange gilt ein Kostenvoranschlag ab dem Abschließen */
    gueltigTage: number;
    einleitung: string;
    fusstext: string;
  };
  /** Werkstattauftrag: Texte auf dem PDF, das der Kunde unterschreibt oder online erteilt */
  auftrag: {
    einleitung: string;
    fusstext: string;
  };
  /** Einstempeln in der Team-App nur in der Nähe der Werkstatt, Ausstempeln von weiter weg mit Bestätigung (Standort des Handys) */
  standort: {
    /** Einstempeln nur vor Ort */
    nurVorOrt: boolean;
    /** Ausstempeln außerhalb nur mit Bestätigung und Mitteilung an den Inhaber (eigener Schalter; aus = überall ohne Rückfrage) */
    ausNurVorOrt: boolean;
    lat: number | null;
    lng: number | null;
    /** Erlaubter Abstand zur Werkstatt in Metern */
    radiusM: number;
  };
  benachrichtigung: {
    /** Empfänger für „Neue Anfrage“, „Neue Bewerbung“; leer = Firmen-E-Mail */
    emails: string[];
  };
  /**
   * Automatische Mails an Kunden (Einstellungen → Automatische Mails) und DATEV-Versand (Buchhaltung). Werbliche
   * Mails (Bewertung, Saison, HU, Service) gehen nur an Kunden mit Einwilligung in Erinnerungen.
   */
  automatik: {
    /** „Anfrage erhalten“ gleich nach einer Online-Anfrage */
    eingang: { aktiv: boolean };
    erinnerung: { aktiv: boolean; stundenVorher: number };
    bewertung: { aktiv: boolean; stundenNach: number };
    saison: { aktiv: boolean; fruehjahr: string; herbst: string };
    /** So viele Tage vor dem 1. des HU-Monats (am Fahrzeug `hu_faellig`) */
    hu: { aktiv: boolean; tageVorher: number };
    /** So viele Monate nach dem letzten erledigten Termin des Fahrzeugs („es kann sein, dass …“) */
    inspektion: { aktiv: boolean; monateNach: number };
    datev: {
      aktiv: boolean;
      email: string;
      beraterNr: string;
      mandantNr: string;
      sachkontenlaenge: number;
      erloeskonto19: string;
      kasse: string;
      bank: string;
      debitorSammel: string;
    };
  };
  module: {
    karriere: boolean;
    einlagerung: boolean;
    zeiterfassung: boolean;
    bewertungen: boolean;
    /** Geräteverwaltung (Verwaltung, Werkstatt-App, Team-App). Partner und Eingangsrechnungen bleiben immer. */
    geraete: boolean;
  };
  /** App-Nutzung erfassen (Einstellungen → App-Nutzung): Seiten, Klicks, Ladezeiten, ohne Inhalte. */
  nutzung: { aktiv: boolean };
  /** Geräteverwaltung: gespeichert unter Geräte → Einrichtung (Recht „geraete“), nicht in den Einstellungen. */
  geraete: {
    /** Unterweisungen an Geräten mit Nachweis in der Team-App */
    unterweisung: boolean;
    /** So viele Tage vor einer Fälligkeit (Prüfung, Kündigungsfrist, Garantieende) kommt die Erinnerung */
    vorlaufTage: number;
    /** Konten für DATEV (SKR03-Vorschlag). Mit dem Steuerberater abgleichen. */
    konten: {
      /** Kreditoren-Sammelkonto, wenn beim Partner kein eigenes steht */
      kreditorSammel: string;
      anlagenSonstige: string;
      gwg: string;
      sammelposten: string;
      afa: string;
      afaGwg: string;
      afaSammelposten: string;
      sofort: string;
      wartung: string;
      reparatur: string;
      teile: string;
      lizenz: string;
      miete: string;
      leasing: string;
      versicherung: string;
      sonstiges: string;
      /** Verlust aus dem Abgang (Restbuchwert) und Erlös aus dem Verkauf */
      abgangRestbuchwert: string;
      abgangErloes: string;
    };
  };
  texte: {
    ueberTitel: string;
    ueberText: string;
    karriereText: string;
  };
  medien: {
    heroBild: string;
    heroVideo: string;
    ueberBild: string;
  };
  /** Vorausgefüllte WhatsApp-Nachrichten der Werkstatt-App, je Anlass ein Text mit Platzhaltern. */
  whatsapp: Record<WhatsappVorlage, string>;
  /** Texte der automatischen Mails (Einstellungen → Automatische Mails); nur Abweichungen vom Standard */
  mailTexte: MailTexteEinstellung;
  /** Postfächer in der Anwendung (Einstellungen → E-Mail). Die Domain kommt aus MAIL_FROM (bei Resend verifiziert). */
  mail: {
    /** Name im Absender, leer = Firmenname */
    absenderName: string;
    /** Teil vor dem @ für Systemmails und neue Mails aus dem Firmenpostfach, leer = Adresse aus MAIL_FROM */
    standardAdresse: string;
    /** Adressen (Teil vor dem @), die im Posteingang des Firmenpostfachs ankommen; andere landen in „Sonstige“ */
    firmenAdressen: string[];
    /** Wer das Firmenpostfach sieht (Profil-ids); null = Inhaber und Büro. Der Inhaber sieht es immer. */
    zugriff: string[] | null;
    /** Wer bei neuen Mails im Firmenpostfach einen Push bekommt; null = alle mit Zugriff */
    push: string[] | null;
    signatur: {
      gruss: string;
      logo: boolean;
      oeffnungszeiten: boolean;
      website: boolean;
      pflichtangaben: boolean;
    };
    /** Textbausteine für das Schreibfenster (HTML aus dem Editor) */
    vorlagen: { id: string; name: string; html: string }[];
  };
  rechtstexte: {
    datenschutzUrl: string;
    agbUrl: string;
    datenschutzText: string;
    agbText: string;
  };
};

export const STANDARD: Einstellungen = {
  firma: {
    name: "FLC Automotive",
    inhaber: "Flavio Ciurli",
    // Gesetzliche Bezeichnung für das Impressum (§ 5 Abs. 1 Nr. 5 DDG), „Kfz-Meister“ ist nur die Kurzform
    titel: "Kraftfahrzeugtechnikermeister",
    rechtsform: "Einzelunternehmen",
    kammer: "Handwerkskammer Frankfurt-Rhein-Main",
    strasse: "Siemensstraße 15",
    plz: "63128",
    ort: "Dietzenbach",
    telefon: "+49 176 40384963",
    whatsapp: "4917640384963",
    email: "service@flcautomotive.de",
    instagram: "flcautomotive",
    hinweisAnfahrt: "Der Eingang liegt in der Karl-Benz-Straße. Fahren Sie durch das große Metalltor.",
    googleBewertungLink: "https://www.google.com/maps?cid=10779731825307987908",
    googleNote: "5,0",
    googleAnzahl: "28",
    googleStand: "",
    // Wie auf den bisherigen Rechnungen (Word-Vorlage bis Nr. 0136)
    steuernummer: "028 809 61487",
    ustId: "",
    iban: "DE62 5085 2651 0148 0241 93",
    bic: "HELADEF1DIE",
    bank: "Sparkasse Dieburg",
  },
  oeffnungszeiten: {
    "1": [["08:30", "13:00"], ["14:00", "18:00"]],
    "2": [["08:30", "13:00"], ["14:00", "18:00"]],
    "3": [["08:30", "13:00"], ["14:00", "18:00"]],
    "4": [["08:30", "13:00"], ["14:00", "18:00"]],
    "5": [["08:30", "13:00"], ["14:00", "18:00"]],
    "6": [["09:00", "13:00"]],
    "7": [],
  },
  buchung: {
    aktiv: true,
    kapazitaet: 2,
    pufferMin: 15,
    rasterMin: 30,
    vorlaufStd: 2,
    maxTage: 42,
    haltenStd: 48,
    stornoFristStd: 24,
    scheinPflicht: true,
    mehrkostenHinweis:
      "Der Festpreis gilt verbindlich für die beschriebene Leistung. Zeigt sich bei der Arbeit, dass zusätzlich etwas nötig ist (zum Beispiel festgerostete Schrauben oder verschlissene Teile), nennen wir Ihnen vorher den Preis. Ohne Ihre Zustimmung berechnen wir nichts zusätzlich.",
  },
  kundenkonto: { aktiv: true },
  treue: { aktiv: true, punkteJeEuro: 1, verfallJahre: 3, stufen: STUFEN_STANDARD },
  anzahlung: { aktiv: false, standardCent: 2000, zahlungsfristStd: 24, erstattungFristStd: 24 },
  formulare: {
    arten: [
      { name: "Achsvermessung", fuerKunde: true },
      { name: "Abgasuntersuchung", fuerKunde: true },
      { name: "Fehlerspeicher", fuerKunde: true },
      { name: "Bremsenprüfung", fuerKunde: true },
      { name: "Klimaservice", fuerKunde: true },
      { name: "Interne Checkliste", fuerKunde: false },
      { name: "Sonstiges", fuerKunde: false },
    ],
  },
  rechnung: {
    zahlungszielTage: 14,
    einleitung: "vielen Dank für Ihren Auftrag. Wir berechnen Ihnen folgende Leistungen:",
    fusstext: "Alle Arbeiten unter Meisterverantwortung. Gewährleistung nach unseren AGB.",
    stundensaetze: [
      { name: "Mechanik", netto_cent: 7500 },
      { name: "Elektrik/Diagnose", netto_cent: 8500 },
    ],
    aufschlagProzent: 30,
  },
  kostenvoranschlag: {
    gueltigTage: 30,
    einleitung: "vielen Dank für Ihre Anfrage. Für die gewünschten Arbeiten bieten wir Ihnen an:",
    fusstext: "Zeigt sich bei der Arbeit, dass mehr zu tun ist, melden wir uns vorher bei Ihnen. Ohne Ihre Zustimmung wird nichts zusätzlich berechnet.",
  },
  auftrag: {
    einleitung: "Sie beauftragen uns mit den folgenden Arbeiten an Ihrem Fahrzeug:",
    fusstext:
      "Es gelten unsere Allgemeinen Geschäftsbedingungen. Mit einer Kostengrenze führen wir Arbeiten darüber hinaus erst nach Rücksprache aus. Für Wertsachen im Fahrzeug übernehmen wir keine Haftung.",
  },
  standort: { nurVorOrt: false, ausNurVorOrt: false, lat: null, lng: null, radiusM: 150 },
  benachrichtigung: { emails: [] },
  automatik: {
    eingang: { aktiv: true },
    erinnerung: { aktiv: true, stundenVorher: 24 },
    bewertung: { aktiv: true, stundenNach: 3 },
    saison: { aktiv: true, fruehjahr: "03-15", herbst: "10-01" },
    hu: { aktiv: true, tageVorher: 28 },
    inspektion: { aktiv: true, monateNach: 12 },
    datev: {
      aktiv: false,
      email: "",
      beraterNr: "",
      mandantNr: "",
      sachkontenlaenge: 4,
      erloeskonto19: "8400",
      kasse: "1000",
      bank: "1200",
      debitorSammel: "10000",
    },
  },
  module: { karriere: true, einlagerung: true, zeiterfassung: true, bewertungen: true, geraete: true },
  nutzung: { aktiv: true },
  geraete: {
    unterweisung: true,
    vorlaufTage: 30,
    konten: {
      kreditorSammel: "70000",
      anlagenSonstige: "0490",
      gwg: "0480",
      sammelposten: "0485",
      afa: "4830",
      afaGwg: "4855",
      afaSammelposten: "4862",
      sofort: "4985",
      wartung: "4800",
      reparatur: "4800",
      teile: "4980",
      lizenz: "4964",
      miete: "4960",
      leasing: "4810",
      versicherung: "4360",
      sonstiges: "4900",
      abgangRestbuchwert: "2310",
      abgangErloes: "8820",
    },
  },
  texte: {
    ueberTitel: "Über die Werkstatt",
    ueberText:
      "FLC Automotive ist ein inhabergeführter Reifen- und Kfz-Servicebetrieb in Dietzenbach. Inhaber und Betriebsleiter ist Flavio Ciurli, Kfz-Meister. Er ist persönlich für alle technischen Abläufe, die Qualität und jedes Fahrzeug verantwortlich, das bei uns auf der Bühne steht.\n\nUnsere Schwerpunkte sind Reifenservice, Ölservice und Reparatur. Die Preise stehen vorher fest, und wir sagen Ihnen ehrlich, was Ihr Auto braucht und was nicht.",
    karriereText: "Kleiner Betrieb, kurze Wege, ein Meister, der selbst mit anpackt. Bewerben geht in zwei Minuten, ein Lebenslauf ist kein Muss.",
  },
  medien: { heroBild: "", heroVideo: "", ueberBild: "" },
  whatsapp: WHATSAPP_STANDARD,
  mailTexte: { vorlagen: {} },
  mail: {
    absenderName: "",
    standardAdresse: "service",
    firmenAdressen: ["service", "info"],
    zugriff: null,
    push: null,
    signatur: { gruss: "Mit freundlichen Grüßen", logo: true, oeffnungszeiten: true, website: true, pflichtangaben: true },
    vorlagen: [],
  },
  rechtstexte: { datenschutzUrl: "", agbUrl: "", datenschutzText: "", agbText: "" },
};

type Tief<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : Tief<T[K]>) : T[K] };

/** Gespeicherte Werte über die Standardwerte legen. Arrays (z. B. Öffnungszeiten eines Tages) ersetzen. */
export function zusammenfuehren<T>(basis: T, ueber: Tief<T> | undefined): T {
  if (!ueber || typeof ueber !== "object") return basis;
  const ergebnis: Record<string, unknown> = { ...(basis as Record<string, unknown>) };
  for (const [schluessel, wert] of Object.entries(ueber)) {
    const alt = ergebnis[schluessel];
    if (wert === undefined) continue;
    ergebnis[schluessel] =
      alt && typeof alt === "object" && !Array.isArray(alt) && wert && typeof wert === "object" && !Array.isArray(wert)
        ? zusammenfuehren(alt, wert as Tief<typeof alt>)
        : wert;
  }
  return ergebnis as T;
}

/** Einstellungen mit Standardwerten. Ohne Datenbank (lokale Vorschau) gelten nur die Standardwerte. */
export const einstellungen = cache(async (): Promise<Einstellungen> => {
  if (!KONFIGURIERT.supabaseAdmin) return STANDARD;
  const { data, error } = await dbRoh().from("einstellungen").select("daten").eq("id", 1).maybeSingle();
  if (error) {
    // Ohne Einstellungen gelten die Standardwerte (Website bleibt erreichbar), der Fehler soll aber auffallen.
    await fehlerMelden(new DbFehler(error, { tabelle: "einstellungen" }), "Einstellungen laden");
    return STANDARD;
  }
  const e = zusammenfuehren(STANDARD, (data?.daten ?? {}) as Tief<Einstellungen>);
  // Eine Adresse für alles: Website, Belege und Antworten nennen das Firmenpostfach. Als eigenes Feld unter „Firma“
  // lief sie auseinander, die Website zeigte eine Adresse, die es nicht gab (Fehlerbuch).
  return { ...e, firma: { ...e.firma, email: firmenAdresse(e.mail.standardAdresse, ENV.mailFrom) || e.firma.email } };
});

/** Speichert einen Bereich der Einstellungen (z. B. „buchung“). */
export async function einstellungenSpeichern<K extends keyof Einstellungen>(bereich: K, wert: Einstellungen[K]) {
  const { data } = await db().from("einstellungen").select("daten").eq("id", 1).single();
  const daten = { ...((data?.daten as Record<string, unknown>) ?? {}), [bereich]: wert };
  const { error } = await db().from("einstellungen").update({ daten }).eq("id", 1);
  if (error) throw new DbFehler(error);
}

export const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
