/**
 * Texte der automatischen Mails (Einstellungen → Automatische Mails). Ohne Abhängigkeiten, damit Standardtexte und
 * Füllen getestet sind. Die Mails gehen als schlichte Textmail raus, wie von Hand geschrieben: Termin, Betrag,
 * Nummer und Fahrzeug stehen über Platzhalter im Fließtext. Links, Anhänge und Pflichtangaben (Widerruf, AGB,
 * Abmelden, E-Rechnung) setzt die App selbst, damit sie nie fehlen.
 */

export type MailVorlage =
  | "termin_eingang"
  | "termin_eingang_eng"
  | "termin_gegenvorschlag"
  | "termin_bestaetigt"
  | "termin_verschoben"
  | "termin_abgelehnt"
  | "termin_zeit_abgelehnt"
  | "termin_zeit_abgesagt"
  | "termin_storniert"
  | "termin_erinnerung"
  | "termin_abholung"
  | "termin_anzahlung"
  | "zahlung_eingang"
  | "widerruf_eingang"
  | "fahrzeugschein_anfrage"
  | "konto_code"
  | "konto_mitarbeiter"
  | "auftrag_freigabe"
  | "auftrag_kopie"
  | "auftrag_bestaetigung"
  | "zusatz_anfrage"
  | "zusatz_bestaetigung"
  | "kostenvoranschlag"
  | "rechnung"
  | "rechnung_korrektur"
  | "rechnung_storno"
  | "rechnung_erinnerung"
  | "bewertung"
  | "radwechsel"
  | "hu"
  | "inspektion"
  | "bewerbung"
  | "datev"
  | "intern_anfrage"
  | "intern_absage"
  | "intern_vorschlag_ja"
  | "intern_vorschlag_nein"
  | "intern_bewerbung"
  | "intern_krank"
  | "intern_antrag"
  | "intern_widerruf";

/** Was sich je Mail anpassen lässt. Felder, die der Standard nicht hat, gibt es bei dieser Mail nicht. */
export type MailText = { betreff: string; text?: string; schluss?: string };

/** Gespeichert unter `mailTexte`: nur Abweichungen vom Standard, leer heißt Standard. */
/** Den Gruß bringt die Signatur mit (Einstellungen → E-Mail → Signatur), deshalb hier keiner. */
export type MailTexteEinstellung = { vorlagen: Partial<Record<MailVorlage, Partial<MailText>>> };

export const MAIL_GRUPPEN = ["Termine", "Werkstattauftrag", "Belege", "Erinnerungen", "Karriere", "Steuerberater", "Hinweise ans Büro"] as const;

/**
 * Wie eine Mail ausgelöst wird (Einstellungen → Automatische Mails):
 * - `automatisch`: geht von selbst raus, abschaltbar über den Schalter in `automatik` (siehe `schalter`)
 * - `ablauf`: geht raus, wenn im Büro etwas passiert (bestätigen, verschieben, absagen); der Kunde muss es wissen
 * - `pflicht`: gesetzlich oder für die Anmeldung nötig, immer
 * - `knopf`: nur, wenn jemand auf Senden klickt
 * - `intern`: an Büro, Bewerber oder Steuerberater, nicht an Kunden
 */
export type MailAusloeser = "automatisch" | "ablauf" | "pflicht" | "knopf" | "intern";

/** Schalter in `Einstellungen.automatik` für Mails, die von selbst rausgehen. */
export type MailSchalter = "eingang" | "erinnerung" | "bewertung" | "saison" | "hu" | "inspektion";

/** Reihenfolge, Name und Anlass je Mail, für die Einstellungen. */
export const MAIL_VORLAGEN: { schluessel: MailVorlage; titel: string; wann: string; gruppe: (typeof MAIL_GRUPPEN)[number]; wie: MailAusloeser; schalter?: MailSchalter }[] = [
  { schluessel: "termin_eingang", titel: "Anfrage erhalten", wann: "Kunde fragt online einen Termin an, Wunschzeit frei", gruppe: "Termine", wie: "automatisch", schalter: "eingang" },
  { schluessel: "termin_eingang_eng", titel: "Anfrage erhalten, Zeit knapp", wann: "Kunde fragt online an, Wunschzeit ist schon belegt", gruppe: "Termine", wie: "automatisch", schalter: "eingang" },
  { schluessel: "termin_gegenvorschlag", titel: "Gegenvorschlag", wann: "Büro schlägt eine andere Zeit vor", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_bestaetigt", titel: "Termin bestätigt", wann: "Anfrage angenommen oder Auftrag eingeplant (mit Kalenderdatei)", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_verschoben", titel: "Termin verschoben", wann: "Bestätigter Termin bekommt eine neue Zeit", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_abgelehnt", titel: "Anfrage abgelehnt", wann: "Büro lehnt eine Anfrage ab", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_zeit_abgelehnt", titel: "Zeit abgelehnt, Auftrag bleibt", wann: "Zeit für einen erteilten Auftrag klappt nicht", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_zeit_abgesagt", titel: "Termin abgesagt, Auftrag bleibt", wann: "Nur der Termin wird abgesagt, der Auftrag bleibt", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_storniert", titel: "Termin abgesagt", wann: "Termin wird abgesagt", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "termin_erinnerung", titel: "Erinnerung am Vortag", wann: "Am Tag vor dem Termin", gruppe: "Termine", wie: "automatisch", schalter: "erinnerung" },
  { schluessel: "termin_abholung", titel: "Abholtermin", wann: "Auto ist fertig, Büro oder Inhaber schickt die Zeit zum Abholen (mit Kalenderdatei)", gruppe: "Termine", wie: "knopf" },
  { schluessel: "termin_anzahlung", titel: "Anzahlung", wann: "Steht in der Bestätigung eines Online-Termins, wenn eine Anzahlung verlangt ist (Einstellungen → Anzahlung)", gruppe: "Termine", wie: "ablauf" },
  { schluessel: "zahlung_eingang", titel: "Zahlung erhalten", wann: "Kunde hat online angezahlt oder vorab bezahlt (AGB und Widerrufsbelehrung hängt die App an)", gruppe: "Termine", wie: "pflicht" },
  { schluessel: "widerruf_eingang", titel: "Widerruf erhalten", wann: "Kunde widerruft über „Vertrag widerrufen“ auf der Website (Inhalt und Eingangszeit hängt die App an)", gruppe: "Termine", wie: "pflicht" },
  { schluessel: "fahrzeugschein_anfrage", titel: "Bitte um den Fahrzeugschein", wann: "Büro klickt am Fahrzeug auf „Fahrzeugschein anfordern“", gruppe: "Termine", wie: "knopf" },
  { schluessel: "konto_code", titel: "Anmeldecode Kundenkonto", wann: "Kunde meldet sich im Kundenkonto an", gruppe: "Termine", wie: "pflicht" },
  { schluessel: "konto_mitarbeiter", titel: "Kundenkonto mit Mitarbeiteradresse", wann: "Jemand fordert einen Kundenkonto-Code für eine Adresse aus dem Team an", gruppe: "Termine", wie: "pflicht" },
  { schluessel: "auftrag_freigabe", titel: "Auftrag zur Freigabe", wann: "Werkstattauftrag an den Kunden, noch nicht erteilt", gruppe: "Werkstattauftrag", wie: "knopf" },
  { schluessel: "auftrag_kopie", titel: "Auftrag (Kopie)", wann: "Erteilter Werkstattauftrag wird erneut gesendet", gruppe: "Werkstattauftrag", wie: "knopf" },
  { schluessel: "auftrag_bestaetigung", titel: "Auftragsbestätigung", wann: "Kunde hat den Auftrag erteilt", gruppe: "Werkstattauftrag", wie: "pflicht" },
  { schluessel: "zusatz_anfrage", titel: "Zusatzarbeiten zur Freigabe", wann: "Beim Arbeiten ist etwas aufgefallen, der Kunde soll entscheiden", gruppe: "Werkstattauftrag", wie: "knopf" },
  { schluessel: "zusatz_bestaetigung", titel: "Zusatzarbeiten bestätigt", wann: "Kunde hat Zusatzarbeiten genehmigt", gruppe: "Werkstattauftrag", wie: "pflicht" },
  { schluessel: "kostenvoranschlag", titel: "Kostenvoranschlag", wann: "Kostenvoranschlag wird gesendet", gruppe: "Belege", wie: "knopf" },
  { schluessel: "rechnung", titel: "Rechnung", wann: "Rechnung wird gesendet", gruppe: "Belege", wie: "knopf" },
  { schluessel: "rechnung_korrektur", titel: "Berichtigte Rechnung", wann: "Korrektur einer Rechnung wird gesendet", gruppe: "Belege", wie: "knopf" },
  { schluessel: "rechnung_storno", titel: "Stornorechnung", wann: "Stornorechnung wird gesendet", gruppe: "Belege", wie: "knopf" },
  { schluessel: "rechnung_erinnerung", titel: "Zahlungserinnerung", wann: "Rechnung ist überfällig und jemand klickt an der Rechnung auf „Zahlungserinnerung senden“", gruppe: "Belege", wie: "knopf" },
  { schluessel: "bewertung", titel: "Bitte um Bewertung", wann: "Nach einem erledigten Termin, einmal im Jahr, nur mit Einwilligung", gruppe: "Erinnerungen", wie: "automatisch", schalter: "bewertung" },
  { schluessel: "radwechsel", titel: "Radwechsel", wann: "Zu Saisonbeginn an Kunden mit eingelagerten Rädern, nur mit Einwilligung", gruppe: "Erinnerungen", wie: "automatisch", schalter: "saison" },
  { schluessel: "hu", titel: "HU steht an", wann: "Vor dem Monat, in dem die Hauptuntersuchung fällig ist (am Fahrzeug eingetragen), nur mit Einwilligung", gruppe: "Erinnerungen", wie: "automatisch", schalter: "hu" },
  { schluessel: "inspektion", titel: "Service vielleicht fällig", wann: "Eine Weile nach dem letzten erledigten Termin des Fahrzeugs, wenn nichts Neues geplant ist, nur mit Einwilligung", gruppe: "Erinnerungen", wie: "automatisch", schalter: "inspektion" },
  { schluessel: "bewerbung", titel: "Bewerbung erhalten", wann: "An Bewerber nach dem Absenden", gruppe: "Karriere", wie: "intern" },
  { schluessel: "datev", titel: "Monatsversand", wann: "Am Monatsanfang an den Steuerberater (Einstellungen → Buchhaltung)", gruppe: "Steuerberater", wie: "intern" },
  { schluessel: "intern_anfrage", titel: "Neue Anfrage", wann: "Kunde fragt einen Termin an", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_absage", titel: "Kunde hat abgesagt", wann: "Kunde sagt über seinen Link ab", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_vorschlag_ja", titel: "Vorschlag angenommen", wann: "Kunde nimmt den Gegenvorschlag an", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_vorschlag_nein", titel: "Vorschlag abgelehnt", wann: "Kunde lehnt den Gegenvorschlag ab", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_bewerbung", titel: "Neue Bewerbung", wann: "Bewerbung über die Website", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_krank", titel: "Krankmeldung", wann: "Mitarbeiter meldet sich in der Team-App krank", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_antrag", titel: "Urlaubsantrag", wann: "Mitarbeiter beantragt Urlaub oder frei", gruppe: "Hinweise ans Büro", wie: "intern" },
  { schluessel: "intern_widerruf", titel: "Widerruf eingegangen", wann: "Kunde widerruft über die Website", gruppe: "Hinweise ans Büro", wie: "intern" },
];

export const MAIL_STANDARD: Record<MailVorlage, MailText> = {
  termin_eingang: {
    betreff: "Ihre Terminanfrage für {leistung}",
    text: "Hallo {name},\n\nvielen Dank für Ihre Anfrage. Wir haben sie erhalten und halten Ihnen den Termin für {leistung} ({fahrzeug}) frei: Abgabe am {datum} um {uhrzeit} Uhr.\n\nSobald wir den Termin bestätigt haben, bekommen Sie eine zweite Mail von uns, meistens noch am selben Tag.",
  },
  termin_eingang_eng: {
    betreff: "Ihre Terminanfrage für {leistung}",
    text: "Hallo {name},\n\nvielen Dank für Ihre Anfrage für {leistung} mit Abgabe am {datum} um {uhrzeit} Uhr. Zu dieser Zeit ist es bei uns leider schon eng.\n\nWir schauen, ob es trotzdem klappt, und melden uns meistens noch am selben Tag bei Ihnen, entweder mit einer Zusage oder mit einem anderen Terminvorschlag.",
  },
  termin_gegenvorschlag: {
    betreff: "Terminvorschlag: {datum}, {uhrzeit} Uhr",
    text: "Hallo {name},\n\n{wunschzeit} klappt es bei uns leider nicht. Wir können Ihnen aber {datum} um {uhrzeit} Uhr als Abgabe für {leistung} anbieten und halten Ihnen den Termin {frei_bis} frei.",
    schluss: "Sie können uns auch gerne anrufen: {telefon}",
  },
  termin_bestaetigt: {
    betreff: "Ihr Termin: Abgabe am {datum} um {uhrzeit} Uhr",
    text: "Hallo {name},\n\nIhr Termin für {leistung} ({fahrzeug}) ist bestätigt. Bitte bringen Sie Ihr Auto am {datum} um {uhrzeit} Uhr zu uns. Sobald es fertig ist, melden wir uns mit einer Zeit zum Abholen. Die Kalenderdatei hängt an dieser Mail.\n\nSie finden uns in der {adresse}. {anfahrt}",
    schluss: "Bis {frist} Stunden vorher können Sie kostenlos absagen.",
  },
  termin_verschoben: {
    betreff: "Ihr Termin ist verschoben: {datum}, {uhrzeit} Uhr",
    text: "Hallo {name},\n\nwir haben Ihren Termin für {leistung} verschoben. Bitte bringen Sie Ihr Auto jetzt am {datum} um {uhrzeit} Uhr zu uns. Die aktualisierte Kalenderdatei hängt an dieser Mail.",
  },
  termin_abgelehnt: {
    betreff: "Ihre Terminanfrage für {leistung}",
    text: "Hallo {name},\n\nleider können wir Ihre Anfrage für {leistung} am {datum} um {uhrzeit} Uhr nicht annehmen.",
    schluss: "Oder rufen Sie uns einfach an: {telefon}",
  },
  termin_zeit_abgelehnt: {
    betreff: "Ihr Termin für {leistung}",
    text: "Hallo {name},\n\nden Termin am {datum} um {uhrzeit} Uhr können wir leider nicht einrichten. Ihr Auftrag bleibt aber bestehen, wir melden uns mit einem neuen Termin bei Ihnen.",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  termin_zeit_abgesagt: {
    betreff: "Ihr Termin am {datum} ist abgesagt",
    text: "Hallo {name},\n\nIhr Termin am {datum} um {uhrzeit} Uhr für {leistung} ist abgesagt. Ihr Auftrag bleibt aber bestehen, wir melden uns mit einem neuen Termin bei Ihnen.",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  termin_storniert: {
    betreff: "Ihr Termin am {datum} ist abgesagt",
    text: "Hallo {name},\n\nIhr Termin am {datum} um {uhrzeit} Uhr für {leistung} ist abgesagt.",
  },
  termin_erinnerung: {
    betreff: "Erinnerung: Abgabe Ihres Autos {tag} um {uhrzeit} Uhr",
    text: "Hallo {name},\n\nwir möchten Sie kurz an Ihren Termin erinnern: Am {datum} um {uhrzeit} Uhr bringen Sie Ihr Auto für {leistung} zu uns.\n\nSie finden uns in der {adresse}. {anfahrt}",
  },
  termin_abholung: {
    betreff: "Ihr Auto ist fertig: Abholung {abholung}",
    text: "Hallo {name},\n\nIhr Auto ({fahrzeug}) ist fertig. Sie können es {abholung} bei uns abholen. Die Kalenderdatei hängt an dieser Mail.\n\nSie finden uns in der {adresse}.",
    schluss: "Passt Ihnen die Zeit nicht, rufen Sie uns einfach an: {telefon}",
  },
  termin_anzahlung: {
    betreff: "Ihr Termin: Abgabe am {datum} um {uhrzeit} Uhr",
    text: "Damit der Termin fest für Sie reserviert bleibt, bitten wir um eine Anzahlung von {betrag} bis {zahlbar_bis}. Sie wird mit der Rechnung verrechnet. Sagen Sie bis {frist} Stunden vorher ab, bekommen Sie sie vollständig zurück, ebenso bei jeder Absage oder jedem Widerruf innerhalb von 14 Tagen nach der Zahlung. Sagen Sie danach kurzfristig ab oder kommen Sie nicht, behalten wir die Anzahlung als Ausfallgebühr ein.",
    schluss: "Kommt die Anzahlung nicht rechtzeitig, geben wir den Termin wieder frei.",
  },
  zahlung_eingang: {
    betreff: "Zahlung erhalten: {leistung} am {datum}",
    text: "Hallo {name},\n\nvielen Dank, Ihre Zahlung von {betrag} für {leistung} ({fahrzeug}) ist bei uns eingegangen. Wir verrechnen sie mit der Rechnung. Bitte bringen Sie Ihr Auto am {datum} um {uhrzeit} Uhr zu uns.",
  },
  widerruf_eingang: {
    betreff: "Ihr Widerruf ist bei uns eingegangen",
    text: "Hallo {name},\n\nvielen Dank, Ihr Widerruf ist bei uns eingegangen. Was Sie uns bereits gezahlt haben, erstatten wir Ihnen wie in der Widerrufsbelehrung beschrieben spätestens binnen 14 Tagen. Ist noch etwas zu klären, melden wir uns bei Ihnen.",
  },
  fahrzeugschein_anfrage: {
    betreff: "Ihr Fahrzeugschein {fuer_fahrzeug}",
    text: "Hallo {name},\n\nfür Ihr Fahrzeug ({fahrzeug}) fehlen uns noch ein paar Angaben aus dem Fahrzeugschein, zum Beispiel die Motorkennbuchstaben. Damit wir beim nächsten Mal gleich die richtigen Teile bestellen können, schicken Sie uns bitte ein Foto davon.",
    schluss: "Das Foto löschen wir, sobald wir die Angaben übernommen haben.",
  },
  konto_code: {
    betreff: "Ihr Anmeldecode: {code}",
    text: "Hallo,\n\nIhr Code für die Anmeldung im Kundenkonto bei {firma} lautet {code}. Er gilt eine Stunde.\n\nWenn Sie sich nicht anmelden wollten, können Sie diese Mail einfach löschen.",
  },
  konto_mitarbeiter: {
    betreff: "Anmeldung bei {firma}",
    text: "Hallo,\n\nfür diese Adresse wurde ein Code für das Kundenkonto angefordert. Sie gehört aber zu einem Konto im Team, und das meldet sich nicht per Code an, sondern mit Passwort in der Verwaltung.\n\nWenn Sie das nicht waren, können Sie diese Mail einfach löschen.",
  },
  auftrag_freigabe: {
    betreff: "Werkstattauftrag {nummer} zur Freigabe",
    text: "Hallo {name},\n\nanbei erhalten Sie den Werkstattauftrag {nummer} {fuer_fahrzeug}. Die Arbeiten kosten voraussichtlich {betrag}. {grenze_satz} {termin_satz}\n\nBitte schauen Sie sich den Auftrag an und erteilen Sie ihn uns mit einem Klick.",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  auftrag_kopie: {
    betreff: "Ihr Werkstattauftrag {nummer}",
    text: "Hallo {name},\n\nanbei erhalten Sie Ihren Werkstattauftrag {nummer} {fuer_fahrzeug} als PDF. {termin_satz}",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  auftrag_bestaetigung: {
    betreff: "Auftragsbestätigung {nummer}",
    text: "Hallo {name},\n\nvielen Dank für Ihren Auftrag {nummer} {fuer_fahrzeug}. {erteilt} Eine Kopie hängt als PDF an dieser Mail.\n\nDie Arbeiten kosten voraussichtlich {betrag}. {grenze_satz} {termin_satz}",
  },
  zusatz_anfrage: {
    betreff: "Rückfrage zu Ihrem Fahrzeug {fahrzeug}",
    text: "Hallo {name},\n\nbeim Arbeiten an Ihrem Fahrzeug {fahrzeug} ist uns noch etwas aufgefallen: {arbeiten}. Alles zusammen würde {betrag} kosten.\n\nSagen Sie uns bitte kurz, was wir gleich miterledigen sollen. Ohne Ihre Zusage machen wir nichts davon.",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  zusatz_bestaetigung: {
    betreff: "Zusatzarbeiten zu Ihrem Auftrag {nummer}",
    text: "Hallo {name},\n\nvielen Dank für Ihre Antwort. Wir erledigen zusätzlich {fuer_fahrzeug}: {arbeiten}.\n\nDas sind {betrag} mehr, der ganze Auftrag {nummer} kostet damit voraussichtlich {gesamt}.",
  },
  kostenvoranschlag: {
    betreff: "Ihr Kostenvoranschlag {nummer}",
    text: "Hallo {name},\n\nvielen Dank für Ihre Anfrage. Anbei erhalten Sie unseren Kostenvoranschlag {nummer} {fuer_fahrzeug} über {betrag}. {gueltig_satz}\n\nWenn alles passt, können Sie den Kostenvoranschlag mit einem Klick annehmen. {danach}",
    schluss: "Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  rechnung: {
    betreff: "Ihre Rechnung {nummer}",
    text: "Hallo {name},\n\nvielen Dank für Ihren Auftrag. Anbei erhalten Sie unsere Rechnung {nummer} über {betrag} {fuer_fahrzeug}.\n\n{zahlung}",
  },
  rechnung_korrektur: {
    betreff: "Ihre berichtigte Rechnung {nummer}",
    text: "Hallo {name},\n\nanbei erhalten Sie die berichtigte Rechnung {nummer} über {betrag}. {ersetzt}\n\n{zahlung}",
  },
  rechnung_storno: {
    betreff: "Stornorechnung {nummer}",
    text: "Hallo {name},\n\nanbei erhalten Sie die Stornorechnung {nummer}. {storniert}",
  },
  rechnung_erinnerung: {
    betreff: "Zahlungserinnerung zur Rechnung {nummer}",
    text: "Hallo {name},\n\nvielleicht ist es im Alltag untergegangen: Unsere Rechnung {nummer} {fuer_fahrzeug} war am {faellig} fällig, offen sind noch {offen}.\n\n{zahlung}",
    schluss: "Falls Sie in den letzten Tagen schon bezahlt haben, betrachten Sie diese Mail bitte als erledigt. Bei Fragen erreichen Sie uns unter {telefon}.",
  },
  bewertung: {
    betreff: "Wie war's bei {firma}?",
    text: "Hallo {name},\n\nvielen Dank für Ihren Besuch bei uns. Wir hoffen, mit {leistung} ist alles in Ordnung.\n\nWenn Sie zufrieden waren, würden wir uns sehr über eine kurze Bewertung bei Google freuen. Das dauert nur eine Minute.",
    schluss: "Und falls etwas nicht gepasst hat, antworten Sie einfach auf diese Mail. Dann kümmern wir uns darum.",
  },
  radwechsel: {
    betreff: "Zeit für die {reifen}",
    text: "Hallo {name},\n\nbald ist es wieder Zeit für die {reifen}. Ihre {raeder} {fuer_fahrzeug} liegen bei uns bereit.",
  },
  hu: {
    betreff: "Im {hu_monat} steht die HU an",
    text: "Hallo {name},\n\nbei Ihrem Fahrzeug ({fahrzeug}) ist laut unseren Unterlagen im {hu_monat} die Hauptuntersuchung fällig. Damit es bei der Prüfung keine Überraschung gibt, schauen wir uns Ihr Auto gerne vorher an und bringen es in Ordnung.",
    schluss: "Oder rufen Sie uns einfach an: {telefon}",
  },
  inspektion: {
    betreff: "Ist bei Ihrem Auto bald ein Service fällig?",
    text: "Hallo {name},\n\nIhr letzter Besuch bei uns war {letzter_besuch}. Es kann sein, dass bei Ihrem Fahrzeug ({fahrzeug}) bald eine Inspektion oder ein Ölwechsel fällig ist. Genau steht es im Serviceheft oder in der Anzeige im Auto.",
    schluss: "War Ihr Auto inzwischen schon zum Service, ist diese Mail einfach erledigt.",
  },
  bewerbung: {
    betreff: "Ihre Bewerbung bei {firma}",
    text: "Hallo {name},\n\nvielen Dank für Ihre Bewerbung als {stelle}. Wir haben sie erhalten und melden uns in den nächsten Tagen telefonisch bei Ihnen.",
  },
  datev: {
    betreff: "{firma}: Rechnungen {monat}",
    text: "Guten Tag,\n\nanbei erhalten Sie den DATEV-Buchungsstapel und die {anzahl} Rechnungen von {firma} für {monat}.",
  },
  intern_anfrage: { betreff: "Neue Anfrage: {leistung} {belegt}" },
  intern_absage: { betreff: "Kunde hat abgesagt: {leistung}" },
  intern_vorschlag_ja: { betreff: "Vorschlag angenommen: {leistung}" },
  intern_vorschlag_nein: { betreff: "Vorschlag passt dem Kunden nicht: {leistung}" },
  intern_bewerbung: { betreff: "Neue Bewerbung: {name} ({stelle})" },
  intern_krank: { betreff: "{person} ist krank gemeldet" },
  intern_antrag: { betreff: "{person} beantragt {art}" },
  intern_widerruf: { betreff: "Widerruf von {name}" },
};

/** Platzhalter für die Hilfe in den Einstellungen. Welche bei einer Mail gefüllt sind, sagt `MAIL_PLATZHALTER_JE`. */
export const MAIL_PLATZHALTER: [string, string][] = [
  ["name", "Name des Kunden (bei Hinweisen ans Büro: des Kunden oder Bewerbers)"],
  ["firma", "Firmenname"],
  ["inhaber", "Name des Inhabers"],
  ["telefon", "Telefon der Werkstatt"],
  ["adresse", "Adresse der Werkstatt"],
  ["anfahrt", "Hinweis zur Anfahrt (Einstellungen → Firma)"],
  ["leistung", "Leistungen des Termins"],
  ["datum", "Tag des Termins, z. B. „Montag, 1. Dezember“"],
  ["uhrzeit", "Uhrzeit des Termins (Abgabe des Autos)"],
  ["fahrzeug", "Marke, Modell und Kennzeichen"],
  ["fuer_fahrzeug", "„für Ihr Fahrzeug …“ mit Marke, Modell und Kennzeichen"],
  ["wunschzeit", "„am … um … Uhr“ oder „zu Ihrer Wunschzeit“"],
  ["frei_bis", "„bis …“, solange der Vorschlag gehalten wird"],
  ["abholung", "„am … ab … Uhr“, ab wann das fertige Auto abgeholt werden kann"],
  ["frist", "Stunden, bis zu denen kostenlos abgesagt werden kann"],
  ["nummer", "Nummer von Auftrag, Kostenvoranschlag oder Rechnung"],
  ["betrag", "Betrag von Auftrag, Kostenvoranschlag oder Rechnung"],
  ["arbeiten", "Zusatzarbeiten, um die es geht"],
  ["gesamt", "Summe des ganzen Auftrags mit den Zusatzarbeiten"],
  ["grenze_satz", "Satz zur Kostengrenze, falls eine vereinbart ist"],
  ["termin_satz", "Satz zum Termin des Auftrags (oder dass er noch vereinbart wird)"],
  ["erteilt", "Satz, wann und wie der Auftrag erteilt wurde"],
  ["gueltig_satz", "Satz, bis wann der Kostenvoranschlag gilt"],
  ["danach", "Was nach dem Annehmen passiert (Auftrag erteilt oder Termin wählen)"],
  ["zahlung", "Zahlungsaufforderung mit Frist und Bankverbindung, bereits Bezahltes; leer, wenn nichts offen ist"],
  ["faellig", "Tag, an dem die Rechnung fällig war"],
  ["offen", "Noch offener Betrag der Rechnung"],
  ["ersetzt", "Satz, welche Rechnung die berichtigte ersetzt (mit Storno und Grund)"],
  ["storniert", "Satz, welche Rechnung storniert wird"],
  ["reifen", "Winterreifen oder Sommerreifen"],
  ["raeder", "Winterräder oder Sommerräder"],
  ["hu_monat", "Monat der Hauptuntersuchung, z. B. „März 2027“"],
  ["letzter_besuch", "Wann der letzte erledigte Termin war, z. B. „im Dezember 2025“"],
  ["tag", "„heute“, „morgen“, „übermorgen“ oder „am Montag, 1. Dezember“, vom Versand aus gesehen"],
  ["stelle", "Stelle der Bewerbung"],
  ["monat", "Monat des Versands an den Steuerberater"],
  ["anzahl", "Anzahl der Rechnungen im Monat"],
  ["belegt", "„(Wunschzeit belegt)“, wenn die Zeit schon voll ist"],
  ["person", "Name des Mitarbeiters"],
  ["zahlbar_bis", "Bis wann die Anzahlung eingehen soll, z. B. „Mittwoch, 3. Dezember, 18:00 Uhr“"],
  ["code", "Sechsstelliger Anmeldecode"],
  ["art", "Urlaub oder frei"],
];

const ALLGEMEIN = ["firma", "inhaber", "telefon", "adresse"];
const TERMIN = ["name", "leistung", "datum", "uhrzeit", "fahrzeug", "fuer_fahrzeug", "anfahrt", ...ALLGEMEIN];
const AUFTRAG = ["name", "nummer", "betrag", "fahrzeug", "fuer_fahrzeug", "grenze_satz", "termin_satz", ...ALLGEMEIN];
const BELEG = ["name", "nummer", "betrag", "fahrzeug", "fuer_fahrzeug", ...ALLGEMEIN];

/** Welche Platzhalter je Mail gefüllt werden (Hilfe unter dem Feld). */
export const MAIL_PLATZHALTER_JE: Record<MailVorlage, string[]> = {
  termin_eingang: TERMIN,
  termin_eingang_eng: TERMIN,
  termin_gegenvorschlag: [...TERMIN, "wunschzeit", "frei_bis"],
  termin_bestaetigt: [...TERMIN, "frist"],
  termin_verschoben: TERMIN,
  termin_abgelehnt: TERMIN,
  termin_zeit_abgelehnt: TERMIN,
  termin_zeit_abgesagt: TERMIN,
  termin_storniert: TERMIN,
  termin_erinnerung: [...TERMIN, "tag"],
  termin_abholung: [...TERMIN, "abholung"],
  termin_anzahlung: [...TERMIN, "betrag", "zahlbar_bis", "frist"],
  zahlung_eingang: [...TERMIN, "betrag"],
  widerruf_eingang: ["name", ...ALLGEMEIN],
  fahrzeugschein_anfrage: ["name", "fahrzeug", "fuer_fahrzeug", ...ALLGEMEIN],
  konto_code: ["code", ...ALLGEMEIN],
  konto_mitarbeiter: ALLGEMEIN,
  auftrag_freigabe: AUFTRAG,
  auftrag_kopie: AUFTRAG,
  auftrag_bestaetigung: [...AUFTRAG, "erteilt"],
  zusatz_anfrage: ["name", "nummer", "fahrzeug", "fuer_fahrzeug", "arbeiten", "betrag", ...ALLGEMEIN],
  zusatz_bestaetigung: ["name", "nummer", "fahrzeug", "fuer_fahrzeug", "arbeiten", "betrag", "gesamt", ...ALLGEMEIN],
  kostenvoranschlag: [...BELEG, "gueltig_satz", "danach"],
  rechnung: [...BELEG, "zahlung"],
  rechnung_korrektur: [...BELEG, "zahlung", "ersetzt"],
  rechnung_storno: [...BELEG, "storniert"],
  rechnung_erinnerung: [...BELEG, "faellig", "offen", "zahlung"],
  bewertung: ["name", "leistung", ...ALLGEMEIN],
  radwechsel: ["name", "reifen", "raeder", "fuer_fahrzeug", ...ALLGEMEIN],
  hu: ["name", "fahrzeug", "fuer_fahrzeug", "hu_monat", ...ALLGEMEIN],
  inspektion: ["name", "fahrzeug", "fuer_fahrzeug", "letzter_besuch", ...ALLGEMEIN],
  bewerbung: ["name", "stelle", ...ALLGEMEIN],
  datev: ["monat", "anzahl", ...ALLGEMEIN],
  intern_anfrage: ["leistung", "belegt", "name", "datum", "uhrzeit", "firma"],
  intern_absage: ["leistung", "name", "datum", "uhrzeit", "firma"],
  intern_vorschlag_ja: ["leistung", "name", "datum", "uhrzeit", "firma"],
  intern_vorschlag_nein: ["leistung", "name", "datum", "uhrzeit", "firma"],
  intern_bewerbung: ["name", "stelle", "firma"],
  intern_krank: ["person", "firma"],
  intern_antrag: ["person", "art", "firma"],
  intern_widerruf: ["name", "firma"],
};

export const MAIL_FELDER: { feld: keyof MailText; titel: string; zeilen: number }[] = [
  { feld: "betreff", titel: "Betreff", zeilen: 1 },
  { feld: "text", titel: "Text", zeilen: 7 },
  { feld: "schluss", titel: "Satz nach dem Link", zeilen: 2 },
];

/**
 * Setzt die Werte in den Text. Unbekannte oder leere Platzhalter fallen weg, damit kein „{grenze}“ beim Kunden
 * ankommt; dabei entstehende doppelte Leerzeichen werden zusammengezogen.
 */
export function platzhalterFuellen(vorlage: string, werte: Record<string, string | undefined>): string {
  return vorlage
    .replace(/\{(\w+)\}/g, (_, k: string) => werte[k]?.trim() ?? "")
    // Klammern, deren Platzhalter leer blieb („für Ölwechsel ()“)
    .replace(/[ \t]*\([ \t]*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!?:)])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^\s+/, "");
}

export type GefuellterMailText = { betreff: string; text: string; schluss: string };

/**
 * Die geltenden Texte einer Mail, gefüllt: Gespeichertes geht vor, ein leeres Feld nimmt den Standard.
 * Zeilenumbrüche im Betreff fallen weg, im Text bleiben höchstens eine Leerzeile zwischen Absätzen.
 */
export function mailTexte(
  e: { mailTexte: MailTexteEinstellung; firma: { name: string; inhaber: string; telefon: string; strasse: string; plz: string; ort: string; hinweisAnfahrt: string } },
  schluessel: MailVorlage,
  werte: Record<string, string | undefined>,
): GefuellterMailText {
  const standard = MAIL_STANDARD[schluessel];
  const eigen = e.mailTexte.vorlagen[schluessel] ?? {};
  const f = e.firma;
  const alle = { firma: f.name, inhaber: f.inhaber, telefon: f.telefon, adresse: `${f.strasse}, ${f.plz} ${f.ort}`, anfahrt: f.hinweisAnfahrt, ...werte };
  const feld = (k: keyof MailText) => {
    const roh = standard[k] === undefined ? "" : eigen[k]?.trim() ? eigen[k]! : (standard[k] ?? "");
    return platzhalterFuellen(roh, alle)
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  };
  return {
    betreff: feld("betreff").replace(/\s*\n\s*/g, " "),
    text: feld("text"),
    schluss: feld("schluss"),
  };
}

type FahrzeugAngabe = { kennzeichen?: string | null; marke_modell?: string | null; marke?: string | null; modell?: string | null } | null | undefined;

/** Marke und Modell aus Termin (`marke_modell`) oder Beleg (`marke`, `modell`). */
const markeModell = (f: FahrzeugAngabe) => (f?.marke_modell ?? [f?.marke, f?.modell].filter((x) => x?.trim()).join(" ")).trim();

/** Für `{fahrzeug}`: „VW Golf, OF-AB 123“, eines von beiden oder leer (steht im Text oft schon in Klammern). */
export function fahrzeugAngabe(f: FahrzeugAngabe): string {
  return [markeModell(f), f?.kennzeichen?.trim()].filter(Boolean).join(", ");
}

/** Für `{fuer_fahrzeug}`: „für Ihr Fahrzeug VW Golf (OF-AB 123)“ oder leer. */
export function fuerFahrzeug(f: FahrzeugAngabe): string {
  const mm = markeModell(f);
  const kz = f?.kennzeichen?.trim();
  const was = mm && kz ? `${mm} (${kz})` : mm || kz;
  return was ? `für Ihr Fahrzeug ${was}` : "";
}
