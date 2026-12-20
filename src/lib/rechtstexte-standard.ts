import type { Einstellungen } from "./einstellungen";
import { ENV } from "./env";

/**
 * Mitgelieferte Rechtstexte, übernommen von der früheren Website (Stand März 2026). Sie gelten, wenn weder ein
 * Rechtstexte-Dienst noch ein Ersatztext in den Einstellungen hinterlegt ist, damit die Pflichtseiten nie leer
 * sind. Anschrift und Kontakt kommen aus den Einstellungen, sonst stünde nach einem Umzug die alte Adresse hier.
 *
 * An die neue Website angepasst: kein Google Analytics und keine eingebettete Karte mehr (nur Verweise),
 * Terminanfragen landen in der eigenen Verwaltung statt per WhatsApp, Datenbank und Mailversand sind genannt.
 * Wer hier einen Dienst ergänzt (Analyse, Karte, Video), muss die Erklärung und den Cookie-Hinweis mitziehen.
 */

type Firma = Einstellungen["firma"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function anschrift(f: Firma, mitInhaber: boolean): string {
  return `<p>${esc(f.name)}<br />${mitInhaber ? `${esc(f.inhaber)}<br />` : ""}${esc(f.strasse)}<br />${esc(f.plz)} ${esc(f.ort)}</p>`;
}

function kontakt(f: Firma): string {
  return `<p>Telefon: ${esc(f.telefon)}<br />E-Mail: <a href="mailto:${esc(f.email)}">${esc(f.email)}</a></p>`;
}

const link = (url: string) => `<a href="${url}" rel="noopener noreferrer">${url}</a>`;

export function datenschutzStandard(f: Firma): string {
  return `
<h2>1. Datenschutz auf einen Blick</h2>
<h3>Allgemeine Hinweise</h3>
<p>Die folgenden Hinweise geben einen einfachen Überblick darüber, was mit Ihren personenbezogenen Daten passiert, wenn Sie diese Website besuchen. Personenbezogene Daten sind alle Daten, mit denen Sie persönlich identifiziert werden können. Ausführliche Informationen zum Thema Datenschutz entnehmen Sie unserer nachfolgend aufgeführten Datenschutzerklärung.</p>
<h3>Datenerfassung auf dieser Website</h3>
<p><strong>Wer ist verantwortlich für die Datenerfassung auf dieser Website?</strong><br />Die Datenverarbeitung auf dieser Website erfolgt durch den Websitebetreiber. Dessen Kontaktdaten können Sie dem Abschnitt „Hinweis zur verantwortlichen Stelle“ in dieser Datenschutzerklärung entnehmen.</p>
<p><strong>Wie erfassen wir Ihre Daten?</strong><br />Ihre Daten werden zum einen dadurch erhoben, dass Sie uns diese mitteilen. Hierbei kann es sich z. B. um Daten handeln, die Sie in unser Buchungsformular eingeben. Andere Daten werden automatisch beim Besuch der Website durch unsere IT-Systeme erfasst. Das sind vor allem technische Daten (z. B. Internetbrowser, Betriebssystem oder Uhrzeit des Seitenaufrufs). Die Erfassung dieser Daten erfolgt automatisch, sobald Sie diese Website betreten.</p>
<p><strong>Wofür nutzen wir Ihre Daten?</strong><br />Ein Teil der Daten wird erhoben, um eine fehlerfreie Bereitstellung der Website zu gewährleisten. Andere Daten werden zur Bearbeitung Ihrer Anfragen und Terminbuchungen verwendet. Wir setzen keine Analyse- oder Werbedienste ein.</p>
<p><strong>Welche Rechte haben Sie bezüglich Ihrer Daten?</strong><br />Sie haben jederzeit das Recht, unentgeltlich Auskunft über Herkunft, Empfänger und Zweck Ihrer gespeicherten personenbezogenen Daten zu erhalten. Sie haben außerdem ein Recht, die Berichtigung oder Löschung dieser Daten zu verlangen. Wenn Sie eine Einwilligung zur Datenverarbeitung erteilt haben, können Sie diese Einwilligung jederzeit für die Zukunft widerrufen. Außerdem haben Sie das Recht, unter bestimmten Umständen die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen. Des Weiteren steht Ihnen ein Beschwerderecht bei der zuständigen Aufsichtsbehörde zu.</p>

<h2>2. Hosting und Datenbank</h2>
<h3>Vercel</h3>
<p>Wir hosten unsere Website bei Vercel. Anbieter ist die Vercel Inc., 340 S Lemon Ave #4133, Walnut, CA 91789, USA (nachfolgend „Vercel“).</p>
<p>Wenn Sie unsere Website besuchen, werden Ihre personenbezogenen Daten auf den Servern von Vercel verarbeitet. Hierbei können auch personenbezogene Daten an den Sitz der Vercel Inc. in die USA übermittelt werden. Die Datenübermittlung in die USA wird auf die EU-Standardvertragsklauseln gestützt. Details finden Sie hier: ${link("https://vercel.com/legal/privacy-policy")}.</p>
<p>Die Verwendung von Vercel erfolgt auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO. Wir haben ein berechtigtes Interesse an einer möglichst zuverlässigen Darstellung unserer Website.</p>
<h3>Supabase</h3>
<p>Terminanfragen und die Daten unserer Kundenverwaltung speichern wir in einer Datenbank bei Supabase. Anbieter ist Supabase; Anschrift und Kontakt stehen in der unten verlinkten Datenschutzerklärung von Supabase. Die Datenbank liegt in einem Rechenzentrum in Irland (EU). Soweit Supabase für Betrieb und Support dennoch Daten in Drittländer wie die USA übermittelt, wird dies auf die EU-Standardvertragsklauseln gestützt. Details finden Sie hier: ${link("https://supabase.com/privacy")}.</p>
<p>Die Verwendung erfolgt auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO (Vertragsanbahnung und -erfüllung) sowie Art. 6 Abs. 1 lit. f DSGVO. Wir haben ein berechtigtes Interesse an einer sicheren und zuverlässigen Speicherung.</p>
<p><strong>Auftragsverarbeitung</strong><br />Wir haben mit den oben genannten Anbietern Verträge über Auftragsverarbeitung (AVV) geschlossen. Hierbei handelt es sich um datenschutzrechtlich vorgeschriebene Verträge, die gewährleisten, dass die Anbieter die personenbezogenen Daten unserer Websitebesucher nur nach unseren Weisungen und unter Einhaltung der DSGVO verarbeiten.</p>

<h2>3. Allgemeine Hinweise und Pflichtinformationen</h2>
<h3>Datenschutz</h3>
<p>Die Betreiber dieser Seiten nehmen den Schutz Ihrer persönlichen Daten sehr ernst. Wir behandeln Ihre personenbezogenen Daten vertraulich und entsprechend den gesetzlichen Datenschutzvorschriften sowie dieser Datenschutzerklärung.</p>
<p>Wir weisen darauf hin, dass die Datenübertragung im Internet (z. B. bei der Kommunikation per E-Mail) Sicherheitslücken aufweisen kann. Ein lückenloser Schutz der Daten vor dem Zugriff durch Dritte ist nicht möglich.</p>
<h3>Hinweis zur verantwortlichen Stelle</h3>
<p>Die verantwortliche Stelle für die Datenverarbeitung auf dieser Website ist:</p>
${anschrift(f, true)}
${kontakt(f)}
<p>Verantwortliche Stelle ist die natürliche oder juristische Person, die allein oder gemeinsam mit anderen über die Zwecke und Mittel der Verarbeitung von personenbezogenen Daten (z. B. Namen, E-Mail-Adressen o. Ä.) entscheidet.</p>
<h3>Speicherdauer</h3>
<p>Soweit innerhalb dieser Datenschutzerklärung keine speziellere Speicherdauer genannt wurde, verbleiben Ihre personenbezogenen Daten bei uns, bis der Zweck für die Datenverarbeitung entfällt. Wenn Sie ein berechtigtes Löschersuchen geltend machen oder eine Einwilligung zur Datenverarbeitung widerrufen, werden Ihre Daten gelöscht, sofern wir keine anderen rechtlich zulässigen Gründe für die Speicherung Ihrer personenbezogenen Daten haben (z. B. steuer- oder handelsrechtliche Aufbewahrungsfristen); im letztgenannten Fall erfolgt die Löschung nach Fortfall dieser Gründe.</p>
<h3>Allgemeine Hinweise zu den Rechtsgrundlagen der Datenverarbeitung auf dieser Website</h3>
<p>Sofern Sie in die Datenverarbeitung eingewilligt haben, verarbeiten wir Ihre personenbezogenen Daten auf Grundlage von Art. 6 Abs. 1 lit. a DSGVO bzw. Art. 9 Abs. 2 lit. a DSGVO, sofern besondere Datenkategorien nach Art. 9 Abs. 1 DSGVO verarbeitet werden. Im Falle einer ausdrücklichen Einwilligung in die Übertragung personenbezogener Daten in Drittstaaten erfolgt die Datenverarbeitung außerdem auf Grundlage von Art. 49 Abs. 1 lit. a DSGVO. Sofern die Datenverarbeitung zur Erfüllung eines Vertrags oder zur Durchführung vorvertraglicher Maßnahmen erforderlich ist, verarbeiten wir Ihre Daten auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO. Des Weiteren verarbeiten wir Ihre Daten, sofern diese zur Erfüllung einer rechtlichen Verpflichtung erforderlich sind, auf Grundlage von Art. 6 Abs. 1 lit. c DSGVO. Die Datenverarbeitung kann ferner auf Grundlage unseres berechtigten Interesses nach Art. 6 Abs. 1 lit. f DSGVO erfolgen.</p>
<h3>Widerruf Ihrer Einwilligung zur Datenverarbeitung</h3>
<p>Viele Datenverarbeitungsvorgänge sind nur mit Ihrer ausdrücklichen Einwilligung möglich. Sie können eine bereits erteilte Einwilligung jederzeit widerrufen. Die Rechtmäßigkeit der bis zum Widerruf erfolgten Datenverarbeitung bleibt vom Widerruf unberührt.</p>
<h3>Widerspruchsrecht gegen die Datenerhebung in besonderen Fällen (Art. 21 DSGVO)</h3>
<p>WENN DIE DATENVERARBEITUNG AUF GRUNDLAGE VON ART. 6 ABS. 1 LIT. E ODER F DSGVO ERFOLGT, HABEN SIE JEDERZEIT DAS RECHT, AUS GRÜNDEN, DIE SICH AUS IHRER BESONDEREN SITUATION ERGEBEN, GEGEN DIE VERARBEITUNG IHRER PERSONENBEZOGENEN DATEN WIDERSPRUCH EINZULEGEN. DIE JEWEILIGE RECHTSGRUNDLAGE, AUF DENEN EINE VERARBEITUNG BERUHT, ENTNEHMEN SIE DIESER DATENSCHUTZERKLÄRUNG. WENN SIE WIDERSPRUCH EINLEGEN, WERDEN WIR IHRE BETROFFENEN PERSONENBEZOGENEN DATEN NICHT MEHR VERARBEITEN, ES SEI DENN, WIR KÖNNEN ZWINGENDE SCHUTZWÜRDIGE GRÜNDE FÜR DIE VERARBEITUNG NACHWEISEN, DIE IHRE INTERESSEN, RECHTE UND FREIHEITEN ÜBERWIEGEN, ODER DIE VERARBEITUNG DIENT DER GELTENDMACHUNG, AUSÜBUNG ODER VERTEIDIGUNG VON RECHTSANSPRÜCHEN (WIDERSPRUCH NACH ART. 21 ABS. 1 DSGVO).</p>
<h3>Beschwerderecht bei der zuständigen Aufsichtsbehörde</h3>
<p>Im Falle von Verstößen gegen die DSGVO steht den Betroffenen ein Beschwerderecht bei einer Aufsichtsbehörde zu, insbesondere in dem Mitgliedstaat ihres gewöhnlichen Aufenthalts, ihres Arbeitsplatzes oder des Orts des mutmaßlichen Verstoßes. Das Beschwerderecht besteht unbeschadet anderweitiger verwaltungsrechtlicher oder gerichtlicher Rechtsbehelfe.</p>
<p>Die für uns zuständige Aufsichtsbehörde ist:</p>
<p>Der Hessische Beauftragte für Datenschutz und Informationsfreiheit<br />Postfach 3163<br />65021 Wiesbaden<br />Telefon: +49 611 1408-0<br />E-Mail: <a href="mailto:poststelle@datenschutz.hessen.de">poststelle@datenschutz.hessen.de</a><br />Website: ${link("https://datenschutz.hessen.de")}</p>
<h3>Recht auf Datenübertragbarkeit</h3>
<p>Sie haben das Recht, Daten, die wir auf Grundlage Ihrer Einwilligung oder in Erfüllung eines Vertrags automatisiert verarbeiten, an sich oder an einen Dritten in einem gängigen, maschinenlesbaren Format aushändigen zu lassen. Sofern Sie die direkte Übertragung der Daten an einen anderen Verantwortlichen verlangen, erfolgt dies nur, soweit es technisch machbar ist.</p>
<h3>Auskunft, Berichtigung und Löschung</h3>
<p>Sie haben im Rahmen der geltenden gesetzlichen Bestimmungen jederzeit das Recht auf unentgeltliche Auskunft über Ihre gespeicherten personenbezogenen Daten, deren Herkunft und Empfänger und den Zweck der Datenverarbeitung und ggf. ein Recht auf Berichtigung oder Löschung dieser Daten. Hierzu sowie zu weiteren Fragen zum Thema personenbezogene Daten können Sie sich jederzeit an uns wenden.</p>
<h3>Recht auf Einschränkung der Verarbeitung</h3>
<p>Sie haben das Recht, die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen. Hierzu können Sie sich jederzeit an uns wenden. Das Recht auf Einschränkung der Verarbeitung besteht in folgenden Fällen:</p>
<ul>
<li>Wenn Sie die Richtigkeit Ihrer bei uns gespeicherten personenbezogenen Daten bestreiten, benötigen wir in der Regel Zeit, um dies zu überprüfen. Für die Dauer der Prüfung haben Sie das Recht, die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen.</li>
<li>Wenn die Verarbeitung Ihrer personenbezogenen Daten unrechtmäßig geschah/geschieht, können Sie statt der Löschung die Einschränkung der Datenverarbeitung verlangen.</li>
<li>Wenn wir Ihre personenbezogenen Daten nicht mehr benötigen, Sie sie jedoch zur Ausübung, Verteidigung oder Geltendmachung von Rechtsansprüchen benötigen, haben Sie das Recht, statt der Löschung die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen.</li>
<li>Wenn Sie einen Widerspruch nach Art. 21 Abs. 1 DSGVO eingelegt haben, muss eine Abwägung zwischen Ihren und unseren Interessen vorgenommen werden. Solange noch nicht feststeht, wessen Interessen überwiegen, haben Sie das Recht, die Einschränkung der Verarbeitung Ihrer personenbezogenen Daten zu verlangen.</li>
</ul>

<h2>4. Datenerfassung auf dieser Website</h2>
<h3>Cookies und lokale Speicherung</h3>
<p>Unsere Internetseiten verwenden ausschließlich technisch notwendige Cookies und Speichereinträge. Cookies sind kleine Datenpakete und richten auf Ihrem Endgerät keinen Schaden an. Sie werden entweder vorübergehend für die Dauer einer Sitzung (Session-Cookies) oder dauerhaft (permanente Cookies) auf Ihrem Endgerät gespeichert.</p>
<p>Im Einzelnen sind das: ein Eintrag im Speicher Ihres Browsers, der sich merkt, dass Sie den Cookie-Hinweis gelesen haben, sowie Anmelde-Cookies für den Mitarbeiterbereich, die nur nach einer Anmeldung gesetzt werden. Cookies von Drittanbietern, Analyse- oder Werbe-Cookies setzen wir nicht ein.</p>
<p>Die Speicherung erfolgt auf Grundlage von § 25 Abs. 2 Nr. 2 TDDDG und Art. 6 Abs. 1 lit. f DSGVO. Wir haben ein berechtigtes Interesse an der technisch fehlerfreien Bereitstellung unserer Dienste. Eine Einwilligung ist für technisch notwendige Speicherung nicht erforderlich.</p>
<p>Sie können Ihren Browser so einstellen, dass Sie über das Setzen von Cookies informiert werden und Cookies nur im Einzelfall erlauben, die Annahme von Cookies für bestimmte Fälle oder generell ausschließen sowie das automatische Löschen der Cookies beim Schließen des Browsers aktivieren. Bei der Deaktivierung von Cookies kann die Funktionalität dieser Website eingeschränkt sein.</p>
<h3>Server-Log-Dateien</h3>
<p>Der Provider der Seiten erhebt und speichert automatisch Informationen in so genannten Server-Log-Dateien, die Ihr Browser automatisch an uns übermittelt. Dies sind:</p>
<ul>
<li>Browsertyp und Browserversion</li>
<li>verwendetes Betriebssystem</li>
<li>Referrer URL</li>
<li>Hostname des zugreifenden Rechners</li>
<li>Uhrzeit der Serveranfrage</li>
<li>IP-Adresse</li>
</ul>
<p>Eine Zusammenführung dieser Daten mit anderen Datenquellen wird nicht vorgenommen. Die Erfassung dieser Daten erfolgt auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO. Der Websitebetreiber hat ein berechtigtes Interesse an der technisch fehlerfreien Darstellung und der Optimierung seiner Website – hierzu müssen die Server-Log-Dateien erfasst werden.</p>
<h3>Anfrage per E-Mail oder Telefon</h3>
<p>Wenn Sie uns per E-Mail oder Telefon kontaktieren, wird Ihre Anfrage inklusive aller daraus hervorgehenden personenbezogenen Daten (Name, Anfrage) zum Zwecke der Bearbeitung Ihres Anliegens bei uns gespeichert und verarbeitet. Diese Daten geben wir nicht ohne Ihre Einwilligung weiter.</p>
<p>Die Verarbeitung dieser Daten erfolgt auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO, sofern Ihre Anfrage mit der Erfüllung eines Vertrags zusammenhängt oder zur Durchführung vorvertraglicher Maßnahmen erforderlich ist. In allen übrigen Fällen beruht die Verarbeitung auf unserem berechtigten Interesse an der effektiven Bearbeitung der an uns gerichteten Anfragen (Art. 6 Abs. 1 lit. f DSGVO) oder auf Ihrer Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), sofern diese abgefragt wurde.</p>
<p>Die von Ihnen an uns per Kontaktanfragen übersandten Daten verbleiben bei uns, bis Sie uns zur Löschung auffordern, Ihre Einwilligung zur Speicherung widerrufen oder der Zweck für die Datenspeicherung entfällt. Zwingende gesetzliche Bestimmungen – insbesondere gesetzliche Aufbewahrungsfristen – bleiben unberührt.</p>

<h2>5. Terminbuchung und WhatsApp</h2>
<h3>Terminbuchung über das Buchungsformular</h3>
<p>Wenn Sie über unser Buchungsformular einen Termin anfragen, werden die von Ihnen eingegebenen Daten (Name, Telefonnummer, E-Mail-Adresse, Kennzeichen, Fahrzeug, gewünschte Leistung, Terminwunsch und Ihre Nachricht) zum Zwecke der Terminvereinbarung und Vertragsanbahnung in unserer Kundenverwaltung gespeichert und verarbeitet. Die Verarbeitung erfolgt auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO (vorvertragliche Maßnahmen bzw. Vertragserfüllung).</p>
<h3>Werkstattauftrag, Fahrzeugannahme und Rechnung</h3>
<p>Für Ihren Auftrag speichern wir Ihre Kontaktdaten, Anschrift, Fahrzeugdaten (Kennzeichen, Marke, Modell, Fahrgestellnummer, Kilometerstand, Erstzulassung), die vereinbarten Arbeiten und Preise, die Fahrzeugannahme mit Fotos von Vorschäden, Ihre Unterschrift oder Ihre Online-Erteilung und unsere Belege. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Vertrag). Rechnungen und Buchungsbelege bewahren wir nach § 147 AO und § 257 HGB bis zu zehn Jahre auf (Art. 6 Abs. 1 lit. c DSGVO); dafür geben wir sie auch an unseren Steuerberater weiter.</p>
<h3>Persönliche Links und Kundenbildschirm</h3>
<p>Zu Termin, Kostenvoranschlag und Rechnung bekommen Sie einen persönlichen Link, über den Sie ohne Anmeldung zusagen, absagen oder Unterlagen abrufen können. Bitte geben Sie ihn nicht weiter. In unserem Büro können Sie Ihre Daten an einem Kundenbildschirm selbst eintragen oder ändern und den Auftrag dort unterschreiben. Gespeicherte Daten zeigt der Bildschirm nur teilweise an.</p>
<h3>Fahrzeugschein</h3>
<p>Für Online-Termine bitten wir Neukunden um ein Foto oder PDF des Fahrzeugscheins (Zulassungsbescheinigung Teil I), damit wir die richtigen Teile bestellen. Wir brauchen daraus nur die Fahrzeugdaten; Name und Anschrift des Halters dürfen Sie abdecken. Wir übertragen Fahrgestellnummer, Schlüsselnummern und Motorkennbuchstaben in unsere Kundenverwaltung und löschen die Datei danach, spätestens nach 90 Tagen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (vorvertragliche Maßnahmen bzw. Vertrag).</p>
<h3>Widerruf über die Website</h3>
<p>Widerrufen Sie einen Vertrag über unsere Widerrufsfunktion („Vertrag widerrufen“), speichern wir Ihren Namen, die Angaben zum Vertrag, Ihre E-Mail-Adresse und den Zeitpunkt des Eingangs, schicken Ihnen die gesetzlich vorgeschriebene Eingangsbestätigung und wickeln den Widerruf ab. Rechtsgrundlage ist Art. 6 Abs. 1 lit. c DSGVO in Verbindung mit § 356a BGB sowie Art. 6 Abs. 1 lit. b DSGVO. Die Angaben bewahren wir als Nachweis bis zum Ende der Verjährungsfrist auf (in der Regel drei Jahre zum Jahresende).</p>
<h3>Kundenkonto</h3>
<p>Sie können freiwillig ein Kundenkonto anlegen. Angemeldet wird ohne Passwort mit einem Code, den wir an Ihre E-Mail-Adresse schicken. Haben wir Sie unter dieser Adresse schon als Kunden gespeichert, verbinden wir das Konto damit; Sie sehen dann Ihre Termine, Kostenvoranschläge, Rechnungen, Fahrzeuge und eingelagerten Räder. Für die Anmeldung setzen wir ein technisch notwendiges Cookie. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO. Das Konto löschen wir auf Ihren Wunsch; Rechnungen bleiben für die gesetzlichen Fristen gespeichert.</p>
<h3>Treueprogramm</h3>
<p>Mit einem Kundenkonto nehmen Sie an unserem Treueprogramm teil: Wir zählen Ihre Besuche und schreiben Punkte für bezahlte Rechnungen gut, die Sie gegen Prämien eintauschen können. Dafür speichern wir Ihre Punktebuchungen und Einlösungen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Teilnahmebedingungen). Punkte verfallen nach der in den <a href="/teilnahmebedingungen">Teilnahmebedingungen</a> genannten Frist.</p>
<h3>Anzahlung und Online-Zahlung</h3>
<p>Für einige Online-Termine bitten wir um eine Anzahlung, bei Festpreisen können Sie auch vorab vollständig bezahlen. Die Zahlung läuft über den Zahlungsdienst Stripe (Stripe Payments Europe, Ltd., 1 Grand Canal Street Lower, Dublin 2, Irland), an den wir Betrag, Termin und Ihre E-Mail-Adresse übermitteln; Ihre Karten- oder Kontodaten gibt Stripe nicht an uns weiter. Stripe kann Daten auch in den USA verarbeiten; die Übermittlung stützt sich auf die EU-Standardvertragsklauseln. Details: ${link("https://stripe.com/de/privacy")}. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.</p>
<h3>Erinnerungen und Bitte um eine Bewertung</h3>
<p>Wenn Sie es uns erlaubt haben, erinnern wir Sie per E-Mail oder WhatsApp an Termine (z. B. HU oder Reifenwechsel) und bitten nach einem Besuch um eine Bewertung. Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 7 Abs. 2 UWG). Sie können sie jederzeit widerrufen, über den Abmeldelink in jeder solchen Mail, per E-Mail oder telefonisch. Die Erinnerung am Tag vor einem vereinbarten Termin gehört zum Vertrag und braucht keine Einwilligung.</p>
<h3>WhatsApp</h3>
<p>Wir bieten Ihnen die Möglichkeit, uns direkt über WhatsApp zu kontaktieren. Von uns aus schreiben wir Sie über WhatsApp nur an, wenn Sie es uns erlaubt haben. WhatsApp ist ein Dienst der Meta Platforms Ireland Limited, 4 Grand Canal Square, Grand Canal Harbour, Dublin 2, Irland (für Nutzer im Europäischen Wirtschaftsraum). Bei der Nutzung von WhatsApp werden personenbezogene Daten (z. B. Ihre Telefonnummer, Ihr Name, Nachrichteninhalte) an Meta übermittelt und auf Servern verarbeitet, die sich auch außerhalb der EU/des EWR befinden können (insbesondere in den USA). Auf unserer Website ist WhatsApp nur verlinkt; Daten werden erst übertragen, wenn Sie den Link anklicken.</p>
<p>Die Nutzung von WhatsApp erfolgt auf Grundlage unseres berechtigten Interesses an einer schnellen und effizienten Kommunikation mit Kunden und Interessenten (Art. 6 Abs. 1 lit. f DSGVO) sowie auf Grundlage Ihrer Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), sofern Sie uns über WhatsApp kontaktieren. Sie können diese Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen.</p>
<p>Die Datenübermittlung in die USA wird auf die EU-Standardvertragsklauseln der EU-Kommission gestützt. Weitere Informationen finden Sie in der Datenschutzrichtlinie von WhatsApp: ${link("https://www.whatsapp.com/legal/privacy-policy")}.</p>

<h2>6. Externe Dienste und Inhalte</h2>
<h3>Google Maps</h3>
<p>Auf unserer Website sind Links zu Google Maps eingebunden (Anfahrt und Bewertungen). Anbieter ist die Google Ireland Limited („Google“), Gordon House, Barrow Street, Dublin 4, Irland. Es ist keine Karte eingebettet: Daten werden erst an Google übertragen, wenn Sie einen solchen Link anklicken. Mehr Informationen zum Umgang mit Nutzerdaten finden Sie in der Datenschutzerklärung von Google: ${link("https://policies.google.com/privacy")}.</p>
<h3>Instagram</h3>
<p>Auf unserer Website sind Links zum sozialen Netzwerk Instagram eingebunden. Anbieter ist die Meta Platforms Ireland Limited, 4 Grand Canal Square, Grand Canal Harbour, Dublin 2, Irland. Wenn Sie einen Instagram-Link anklicken, werden Sie auf unsere Instagram-Seite weitergeleitet. Instagram verarbeitet dabei Daten über Ihr Nutzungsverhalten. Weitere Informationen finden Sie in der Datenschutzrichtlinie von Instagram/Meta: ${link("https://privacycenter.instagram.com/policy")}.</p>
<p>Die Verlinkung erfolgt auf Grundlage unseres berechtigten Interesses an einer Präsenz in sozialen Netzwerken nach Art. 6 Abs. 1 lit. f DSGVO. Es werden durch die bloße Verlinkung (kein eingebettetes Plugin) keine Daten an Instagram übertragen, solange Sie den Link nicht aktiv anklicken.</p>
<h3>Schriftarten</h3>
<p>Die Schriftarten dieser Website liegen auf unserem eigenen Server. Beim Aufruf der Seiten wird keine Verbindung zu Google Fonts oder anderen Schriftanbietern aufgebaut.</p>

<h2>7. E-Mail</h2>
<p>Wenn Sie über unser Buchungsformular eine Terminanfrage stellen oder einen Auftrag erteilen, erhalten Sie Bestätigungs-, Termin- und Auftragsmails an die von Ihnen angegebene E-Mail-Adresse. Versand und Empfang unserer E-Mails laufen über den E-Mail-Dienstleister Resend (Resend, Inc., USA); auch Mails, die Sie an uns schreiben, gehen über Resend in unser Postfach. Die Datenübermittlung in die USA wird auf die EU-Standardvertragsklauseln gestützt. Details finden Sie hier: ${link("https://resend.com/legal/privacy-policy")}. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, bei sonstigen Anfragen Art. 6 Abs. 1 lit. f DSGVO. Geschäftliche E-Mails bewahren wir als Handels- und Geschäftsbriefe sechs Jahre auf (§ 257 HGB, § 147 AO, Art. 6 Abs. 1 lit. c DSGVO) und löschen sie danach.</p>

<h2>8. Bewerbungen</h2>
<p>Wenn Sie sich bei uns bewerben, verarbeiten wir Ihre Angaben und Unterlagen (z. B. Lebenslauf) für das Bewerbungsverfahren (§ 26 BDSG, Art. 6 Abs. 1 lit. b DSGVO). Zugriff haben nur die Personen, die über die Einstellung entscheiden. Kommt es nicht zu einer Einstellung, löschen wir Ihre Daten sechs Monate nach Abschluss des Verfahrens; so lange brauchen wir sie, um uns gegen Ansprüche etwa nach dem AGG verteidigen zu können. Werden Sie eingestellt, kommen die Daten in Ihre Personalakte.</p>

<h2>9. Lieferanten und Geschäftspartner</h2>
<p>Von Lieferanten, Herstellern, Servicefirmen, Prüfern, Software-, Leasing- und Versicherungspartnern speichern wir Firmendaten und die Kontaktdaten der Ansprechpartner (Name, Funktion, Telefon, E-Mail), dazu Verträge, Rechnungen und den Mailverkehr. Das dient der Durchführung der Verträge und der Buchhaltung (Art. 6 Abs. 1 lit. b und c DSGVO). Rechnungen bewahren wir nach den handels- und steuerrechtlichen Fristen auf (bis zu zehn Jahre) und geben sie an unseren Steuerberater weiter.</p>

<h2>10. Schnittstellen</h2>
<p>Einzelne Abläufe (z. B. Benachrichtigungen oder Auswertungen) können wir über Schnittstellen an weitere Dienste weitergeben, die wir für uns einsetzen. Das geschieht nur an Dienstleister, mit denen wir einen Vertrag über Auftragsverarbeitung geschlossen haben, und nur soweit es für den jeweiligen Zweck nötig ist (Art. 6 Abs. 1 lit. b und f DSGVO).</p>

<h2>11. Kontakt</h2>
<p>Bei Fragen zum Datenschutz können Sie sich jederzeit an uns wenden:</p>
${kontakt(f)}
<p>Stand: Dezember 2026</p>
`.trim();
}

export function agbStandard(f: Firma): string {
  return `
<p>Stand: Dezember 2026<br />Gültig für: ${esc(f.name)}</p>

<h2>§ 1 Geltungsbereich</h2>
<p>(1) Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für alle Verträge zwischen ${esc(f.name)} (nachfolgend „Werkstatt“ genannt) und dem Kunden über Reparatur-, Wartungs- und sonstige Dienstleistungen an Kraftfahrzeugen.</p>
<p>(2) Abweichende, entgegenstehende oder ergänzende Allgemeine Geschäftsbedingungen des Kunden werden nicht Vertragsbestandteil, es sei denn, ihrer Geltung wird ausdrücklich schriftlich zugestimmt.</p>
<p>(3) Gegenüber Unternehmern gelten diese AGB auch für künftige Verträge gleicher Art, ohne dass sie erneut einbezogen werden müssen.</p>

<h2>§ 2 Vertragsschluss</h2>
<p>(1) Der Vertrag kommt durch die Annahme des Auftrags durch die Werkstatt zustande. Die Annahme kann mündlich, schriftlich, per E-Mail oder durch Beginn der Arbeiten erfolgen.</p>
<p>(2) Eine Terminanfrage über die Website ist eine unverbindliche Reservierung und noch kein Vertrag. Die Werkstatt bestätigt den reservierten Termin per E-Mail. Der Vertrag über die Arbeiten kommt erst mit der Erteilung des Werkstattauftrags zustande: in der Werkstatt (in der Regel bei Abgabe des Fahrzeugs), online über den Link zum Werkstattauftrag oder durch Annahme eines Kostenvoranschlags.</p>
<p>(3) Kostenvoranschläge sind unverbindlich, sofern nicht ausdrücklich als verbindlich bezeichnet. Arbeiten, die über einen Kostenvoranschlag oder eine vereinbarte Kostengrenze hinausgehen, führt die Werkstatt nur nach vorheriger Zustimmung des Kunden aus.</p>
<p>(4) Verbraucher, die den Vertrag ausschließlich über Fernkommunikationsmittel schließen (online, per E-Mail oder Telefon), haben ein gesetzliches Widerrufsrecht. Einzelheiten stehen in der <a href="/widerruf">Widerrufsbelehrung</a>.</p>

<h2>§ 3 Leistungsumfang und Ausführung</h2>
<p>(1) Die Werkstatt führt die vereinbarten Arbeiten fachgerecht und mit qualifizierten Mitarbeitern aus.</p>
<p>(2) Der Kunde ist verpflichtet, die Werkstatt über alle ihm bekannten Mängel und Besonderheiten des Fahrzeugs zu informieren.</p>
<p>(3) Die Werkstatt ist berechtigt, zur Durchführung der Arbeiten Subunternehmer einzusetzen.</p>
<p>(4) Änderungen oder Erweiterungen des Auftrags bedürfen der Zustimmung beider Vertragsparteien.</p>

<h2>§ 4 Preise und Zahlungsbedingungen</h2>
<p>(1) Es gelten die zum Zeitpunkt der Auftragserteilung gültigen Preise der Werkstatt. Die auf der Website und in der Preisliste genannten Preise enthalten die gesetzliche Mehrwertsteuer.</p>
<p>(2) Die Rechnung ist bei Abholung des Fahrzeugs bzw. bei Fertigstellung der Arbeiten fällig und ohne Abzug zahlbar.</p>
<p>(3) Die Werkstatt kann Abschlagszahlungen in Höhe des Werts der bereits erbrachten und nach dem Vertrag geschuldeten Leistungen verlangen (§ 632a BGB).</p>
<p>(4) Ein Festpreis gilt verbindlich für die beschriebene Leistung. Zeigt sich bei der Arbeit, dass darüber hinaus etwas nötig ist (z. B. festgerostete Schrauben, die ausgebohrt werden müssen, oder zusätzlich verschlissene Teile), ist das eine zusätzliche Leistung: Die Werkstatt nennt dem Kunden vorher den Preis und führt sie nur mit seiner Zustimmung aus (§ 2 Abs. 3). Ohne Zustimmung bleibt es beim Festpreis. Online vorab gezahlte Beträge werden mit der Rechnung verrechnet.</p>
<p>(5) Bei Zahlungsverzug gelten die gesetzlichen Regelungen. Die Werkstatt ist berechtigt, Verzugszinsen in Höhe von 5 Prozentpunkten über dem Basiszinssatz (bei Verbrauchern) bzw. 9 Prozentpunkten über dem Basiszinssatz (bei Unternehmern) zu berechnen.</p>

<h2>§ 5 Eigentumsvorbehalt und Zurückbehaltungsrecht</h2>
<p>(1) Eingebaute Ersatzteile bleiben bis zur vollständigen Bezahlung Eigentum der Werkstatt.</p>
<p>(2) Die Werkstatt ist berechtigt, das Fahrzeug und ausgebaute Teile bis zur vollständigen Begleichung aller Forderungen aus dem Auftrag zurückzubehalten (Werkunternehmerpfandrecht gem. § 647 BGB, Zurückbehaltungsrecht gem. § 273 BGB).</p>
<p>(3) Ausgebaute Altteile gibt die Werkstatt dem Kunden auf Wunsch bei der Abholung mit. Möchte er sie nicht haben, entsorgt oder verwertet die Werkstatt sie fachgerecht. Gehört ein Altteil im Austausch zum Neuteil (Altteilpfand), weist die Werkstatt vorher darauf hin.</p>

<h2>§ 6 Termine und Fristen</h2>
<p>(1) Ein Fertigstellungstermin ist verbindlich, wenn er als verbindlich vereinbart wurde. Sonst nennt die Werkstatt einen voraussichtlichen Termin.</p>
<p>(2) Bei nicht verschuldeten Verzögerungen (z. B. Lieferschwierigkeiten bei Ersatzteilen, höhere Gewalt) verlängern sich die Fristen angemessen.</p>
<p>(3) Der Kunde wird über wesentliche Verzögerungen unverzüglich informiert.</p>

<h2>§ 7 Gewährleistung</h2>
<p>(1) Für die ausgeführten Arbeiten und eingebauten Teile gelten die gesetzlichen Gewährleistungsrechte.</p>
<p>(2) Die Gewährleistungsfrist beträgt 2 Jahre, beginnend mit der Abnahme bzw. Ablieferung des Fahrzeugs.</p>
<p>(3) Bei gebrauchten Ersatzteilen kann die Gewährleistungsfrist auf 1 Jahr verkürzt werden, sofern dies vor Vertragsschluss gesondert und ausdrücklich vereinbart wurde.</p>
<p>(4) Mängel sind nach Feststellung möglichst zeitnah anzuzeigen. Bei berechtigter Mängelrüge hat die Werkstatt das Recht zur Nacherfüllung innerhalb angemessener Frist.</p>
<p>(5) Gewährleistungsansprüche bestehen nicht für Mängel, die auf unsachgemäße Behandlung, eigenmächtige Änderungen oder Reparaturen durch Dritte ohne Zustimmung der Werkstatt zurückzuführen sind.</p>

<h2>§ 8 Haftung</h2>
<p>(1) Die Werkstatt haftet unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie bei Verletzung von Leben, Körper oder Gesundheit und nach dem Produkthaftungsgesetz.</p>
<p>(2) Bei leichter Fahrlässigkeit haftet die Werkstatt nur bei Verletzung wesentlicher Vertragspflichten (Kardinalpflichten). In diesem Fall ist die Haftung auf den vertragstypischen, vorhersehbaren Schaden begrenzt.</p>
<p>(3) Im Übrigen ist die Haftung für leicht fahrlässig verursachte Schäden ausgeschlossen. Dies gilt insbesondere für im Fahrzeug zurückgelassene Gegenstände, die der Werkstatt nicht ausdrücklich zur Verwahrung übergeben wurden. Die Werkstatt empfiehlt, Wertgegenstände nicht im Fahrzeug zu belassen.</p>

<h2>§ 9 Probefahrten und Verwahrung</h2>
<p>(1) Die Werkstatt ist berechtigt, im Rahmen der Auftragsausführung notwendige Probefahrten durchzuführen.</p>
<p>(2) Das Fahrzeug wird während der Reparatur mit der üblichen Sorgfalt verwahrt. Eine besondere Bewachung erfolgt nicht.</p>
<p>(3) Die Werkstatt haftet nicht für Schäden durch höhere Gewalt, Diebstahl oder Vandalismus, es sei denn, die Werkstatt hat ihre Sorgfaltspflichten verletzt.</p>

<h2>§ 10 Terminabsage und Stornierung</h2>
<p>(1) Reservierte Termine ohne Anzahlung können jederzeit kostenfrei abgesagt werden, online über den Link in der Terminbestätigung, im Kundenkonto oder telefonisch. Wir bitten darum, möglichst frühzeitig abzusagen, damit wir den Termin anderweitig vergeben können. Für Termine mit Anzahlung gilt Absatz 3.</p>
<p>(2) Kündigt der Kunde einen bereits erteilten Werkstattauftrag, werden bereits begonnene Arbeiten nach Aufwand berechnet. Das gesetzliche Widerrufsrecht für Verbraucher bleibt unberührt.</p>
<p>(3) Für einige Online-Termine bittet die Werkstatt nach der Bestätigung um eine Anzahlung; Höhe und Zahlungsfrist stehen in der Zahlungsaufforderung. Wird sie nicht fristgerecht gezahlt, wird die Reservierung frei. Die Anzahlung wird mit der Rechnung verrechnet. Mit der Zahlung kommt ein Vertrag zustande, den Verbraucher innerhalb von 14 Tagen widerrufen können (<a href="/widerruf">Widerrufsbelehrung</a>); eine Absage in dieser Frist gilt als Widerruf, die Anzahlung wird dann vollständig erstattet. Ebenso erstattet die Werkstatt sie vollständig, wenn der Kunde bis zu der in der Zahlungsaufforderung genannten Frist vor dem Termin absagt. Sagt der Kunde erst nach Ablauf der Widerrufsfrist und später als zu der genannten Frist ab oder erscheint er ohne Absage nicht, behält die Werkstatt die Anzahlung als pauschale Entschädigung für den freigehaltenen Termin ein; dem Kunden bleibt der Nachweis offen, dass kein oder ein geringerer Schaden entstanden ist. Einbehalten wird höchstens die Anzahlung; wer vorab mehr gezahlt hat, bekommt den Rest zurück. Sagt die Werkstatt den Termin ab, wird alles Gezahlte erstattet.</p>

<h2>§ 11 Datenschutz</h2>
<p>(1) Die Werkstatt verarbeitet personenbezogene Daten des Kunden zur Vertragsabwicklung gemäß der Datenschutz-Grundverordnung (DSGVO).</p>
<p>(2) Weitere Informationen zur Datenverarbeitung finden Sie in unserer <a href="/datenschutz">Datenschutzerklärung</a>.</p>

<h2>§ 12 Salvatorische Klausel</h2>
<p>Sollten einzelne Bestimmungen dieser AGB unwirksam sein oder werden, berührt dies die Wirksamkeit der übrigen Bestimmungen nicht. An die Stelle der unwirksamen Bestimmung treten die gesetzlichen Vorschriften.</p>

<h2>§ 13 Anwendbares Recht und Gerichtsstand</h2>
<p>(1) Für alle Rechtsbeziehungen zwischen der Werkstatt und dem Kunden gilt ausschließlich deutsches Recht unter Ausschluss des UN-Kaufrechts. Bei Verbrauchern gilt diese Rechtswahl nur, soweit dadurch nicht zwingende Bestimmungen des Rechts des Staates, in dem der Verbraucher seinen gewöhnlichen Aufenthalt hat, entzogen werden.</p>
<p>(2) Gerichtsstand für alle Streitigkeiten aus diesem Vertragsverhältnis ist bei Verträgen mit Kaufleuten, juristischen Personen des öffentlichen Rechts oder öffentlich-rechtlichen Sondervermögen der Sitz der Werkstatt.</p>
<p>(3) Für Verbraucher gelten die gesetzlichen Gerichtsstandsregelungen.</p>

<h2>§ 14 Verbraucherstreitbeilegung</h2>
<p>Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>

<h2>Kontakt</h2>
${anschrift(f, false)}
${kontakt(f)}
`.trim();
}

/**
 * Widerrufsbelehrung für Dienstleistungen nach dem gesetzlichen Muster (Anlage 1 zu Art. 246a § 1 Abs. 2 EGBGB),
 * mit Muster-Widerrufsformular (Anlage 2) und dem Hinweis auf die Widerrufsfunktion (§ 356a BGB, src/lib/widerruf.ts). Gilt für Verbraucher, die online über den Terminlink oder den Link des
 * Kostenvoranschlags, per E-Mail oder Telefon beauftragen (Fernabsatz). Wer in der Werkstatt unterschreibt, hat kein
 * gesetzliches Widerrufsrecht. Der Wortlaut bleibt beim Muster, sonst entfällt dessen Schutz (Art. 246a § 1 Abs. 2
 * S. 2 EGBGB); er steht deshalb nicht in den änderbaren AGB, sondern immer hier (Seite /widerruf, Bestätigungsmail).
 * Eine Quelle für HTML und Text, damit Seite und Mail nie auseinanderlaufen.
 */
export type WiderrufAbschnitt = { titel: string; absaetze: string[] };

export function widerrufAbschnitte(f: Firma): WiderrufAbschnitt[] {
  const wir = `${f.name}, ${f.inhaber}, ${f.strasse}, ${f.plz} ${f.ort}, Telefon ${f.telefon}, E-Mail ${f.email}`;
  return [
    {
      titel: "Für wen gilt das?",
      absaetze: [
        "Verbraucher haben ein Widerrufsrecht, wenn sie den Vertrag ausschließlich über Fernkommunikationsmittel geschlossen haben, also online über den Link zu ihrem Termin oder Kostenvoranschlag, mit einer Anzahlung oder Vorauszahlung auf unserer Website, per E-Mail oder per Telefon. Für Aufträge, die Sie bei uns in der Werkstatt erteilen, besteht kein gesetzliches Widerrufsrecht. Eine Terminanfrage über unsere Website ohne Zahlung ist nur eine unverbindliche Reservierung und noch kein Vertrag. Zahlen Sie für den Termin eine Anzahlung, ist das ein Vertrag, den Sie widerrufen können; eine Absage innerhalb der Widerrufsfrist gilt als Widerruf.",
      ],
    },
    {
      titel: "Widerrufsbelehrung",
      absaetze: [
        "Widerrufsrecht",
        "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.",
        "Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.",
        `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${wir}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.`,
        // Gestaltungshinweis 3 in der Fassung ab 19.06.2026 (Widerrufsfunktion, § 356a BGB). Der amtliche Wortlaut
        // war beim Einbau nicht abrufbar; Satz gegen Anlage 1 zu Art. 246a EGBGB (BGBl. 2026 I Nr. 28) prüfen und
        // dann wörtlich übernehmen, sonst entfällt der Schutz des Musters (siehe FEHLERBUCH, Widerrufsbutton).
        `Sie können Ihr Widerrufsrecht auch über unsere Widerrufsfunktion „Vertrag widerrufen“ unter ${ENV.siteUrl}/vertrag-widerrufen ausüben. Machen Sie von dieser Möglichkeit Gebrauch, so werden wir Ihnen unverzüglich auf einem dauerhaften Datenträger (z. B. per E-Mail) eine Bestätigung über den Eingang Ihres Widerrufs mit seinem Inhalt sowie Datum und Uhrzeit des Eingangs übermitteln.`,
        "Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.",
        "Folgen des Widerrufs",
        "Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.",
        "Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.",
        "Ende der Widerrufsbelehrung",
      ],
    },
    {
      titel: "Vorzeitiges Erlöschen",
      absaetze: [
        "Das Widerrufsrecht erlischt, wenn wir die Dienstleistung vollständig erbracht haben und mit der Ausführung erst begonnen haben, nachdem Sie dazu Ihre ausdrückliche Zustimmung gegeben und gleichzeitig Ihre Kenntnis davon bestätigt haben, dass Sie Ihr Widerrufsrecht bei vollständiger Vertragserfüllung durch uns verlieren.",
      ],
    },
    {
      titel: "Muster-Widerrufsformular",
      absaetze: [
        "(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)",
        `An ${f.name}, ${f.inhaber}, ${f.strasse}, ${f.plz} ${f.ort}, E-Mail ${f.email}:`,
        "Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*)",
        "Bestellt am (*)/erhalten am (*)",
        "Name des/der Verbraucher(s)",
        "Anschrift des/der Verbraucher(s)",
        "Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)",
        "Datum",
        "(*) Unzutreffendes streichen.",
      ],
    },
  ];
}

export function widerrufHtml(f: Firma): string {
  return widerrufAbschnitte(f)
    .map((a) => `<h2>${esc(a.titel)}</h2>\n${a.absaetze.map((p) => `<p>${esc(p)}</p>`).join("\n")}`)
    .join("\n");
}

export function widerrufText(f: Firma): string {
  return widerrufAbschnitte(f)
    .map((a) => `${a.titel.toUpperCase()}\n\n${a.absaetze.join("\n\n")}`)
    .join("\n\n");
}

type Treue = Einstellungen["treue"];

/** Teilnahmebedingungen des Treueprogramms (Seite /teilnahmebedingungen), mit den Werten aus den Einstellungen. */
export function teilnahmeStandard(f: Firma, t: Treue, anzahlungAktiv: boolean): string {
  const stufen = [...t.stufen]
    .sort((a, b) => a.ab - b.ab)
    .map((s) => {
      const vorteile = [s.ohneAnzahlung && anzahlungAktiv ? "keine Anzahlung bei Online-Terminen" : "", s.rabattProzent ? `${s.rabattProzent} % Rabatt auf Arbeitslohn` : ""].filter(Boolean).join(", ");
      return `<li>${esc(s.name)} ab ${s.ab} Besuchen${vorteile ? `: ${esc(vorteile)}` : ""}</li>`;
    })
    .join("");
  return `
<h2>1. Teilnahme</h2>
<p>Am Treueprogramm von ${esc(f.name)} nimmt teil, wer ein Kundenkonto auf unserer Website hat. Die Teilnahme ist kostenlos und freiwillig. Es zählt nur, was nach dem Anlegen des Kontos geschieht.</p>
<h2>2. Punkte</h2>
<p>Für jeden Euro einer bezahlten Rechnung (brutto) erhalten Sie ${t.punkteJeEuro === 1 ? "einen Punkt" : `${t.punkteJeEuro} Punkte`}. Die Punkte werden gutgeschrieben, sobald die Rechnung vollständig bezahlt ist. Wird eine Rechnung storniert oder korrigiert, passen wir die Punkte an. Punkte verfallen ${t.verfallJahre} Jahre nach ihrer Gutschrift; eingelöst werden zuerst die ältesten Punkte. Punkte sind nicht übertragbar und werden nicht ausgezahlt.</p>
<h2>3. Prämien</h2>
<p>Punkte lösen Sie im Kundenkonto gegen die dort angebotenen Prämien ein. Sie erhalten einen Code, den Sie bei der Terminanfrage oder der Abgabe des Fahrzeugs nennen. Eine nicht genutzte Prämie können wir stornieren; die Punkte kommen dann zurück. Das Angebot an Prämien kann sich ändern.</p>
<h2>4. Stufen</h2>
<p>Jeder erledigte Termin seit dem Anlegen des Kontos zählt als Besuch. Erscheinen Sie zu einem vereinbarten Termin ohne Absage nicht, beginnt die Zählung von vorn.</p>
<ul>${stufen}</ul>
<p>Der Rabatt gilt auf Arbeitslohn, nicht auf Teile, Material und Reifen, und nicht zusätzlich zu einem laufenden Angebot.</p>
<h2>5. Änderung und Ende</h2>
<p>Wir können das Programm mit einer Frist von einem Monat ändern oder beenden. Bis dahin gesammelte Punkte können Sie noch drei Monate einlösen. Bei Missbrauch können wir Punkte streichen.</p>
<h2>Kontakt</h2>
${anschrift(f, false)}
${kontakt(f)}
`.trim();
}
