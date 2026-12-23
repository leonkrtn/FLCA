# Fehlerbuch

Jeder gefundene und behobene Fehler steht hier mit Ursache und Muster. Das Muster ist das Wichtige: Wer etwas
anderes bearbeitet, sieht vorher hier nach, ob derselbe Fehler dort auch stecken kann, und prüft das gleich mit.
So findet man nach und nach alle Stellen, nicht nur die eine, an der es aufgefallen ist.

Die Tabelle `fehlerprotokoll` (Einstellungen → Fehler) ist etwas anderes: Sie sammelt Laufzeitfehler aus dem
Betrieb. Hier stehen Fehler im Code und in der Gestaltung.

## So wird es geführt

- **Neuer Fehler gefunden:** Eintrag oben unter „Einträge“ anlegen, auch wenn er noch nicht behoben ist (dann
  Stand „offen“). Lieber ein Eintrag zu viel.
- **Vor jeder Änderung:** die Muster unten mit den Dateien abgleichen, die man ohnehin anfasst. Trifft eines zu,
  mitbeheben und beim Eintrag unter „Weitere Stellen“ ergänzen.
- **Jeder Eintrag** hat: Datum, Stand (offen / behoben), Wo, Was man sah, Ursache, Behebung, **Muster** (woran man
  dieselbe Ursache anderswo erkennt) und Weitere Stellen (geprüft, mitbehoben oder bewusst gelassen).

## Einträge

### 2026-12-23 · Apps: Rundung unter dem schwarzen Kopf scrollt weg

- **Stand:** behoben
- **Wo:** `MobilKopf` (`src/components/mobil/teile.tsx`), Gerüst, Kundenkonto, Suche und PDF-Anzeiger
- **Was man sah:** (vom Betreiber gemeldet) Oben hatte der Kopf runde Ecken, beim Scrollen wurde er eckig.
- **Ursache:** Die Ecken hingen am Teil, der wegscrollt, nur die Leiste darüber klebt.
- **Behebung:** `.kopf-rundung` (globals.css) klebt als eigener Streifen unter der Leiste. Suche und PDF-Anzeiger haben ihn auch.
- **Muster:** Zierde eines klebenden Kopfs an einem Element, das nicht klebt.
- **Weitere Stellen:** Leisten der Mail bekamen oben Platz für den Streifen. In der Verwaltung klebt der Bogen schon.

### 2026-12-23 · PDF-Anzeiger: „zurück“ und „Teilen“ kleben am Bildschirmrand

- **Stand:** behoben
- **Wo:** `src/components/mobil/pdf-anzeige.tsx`
- **Was man sah:** (nebenbei bemerkt) Die Knöpfe im Kopf hatten keinen Abstand zum Rand.
- **Ursache:** `kopfleiste` hat keinen eigenen Seitenrand, den gibt sonst `voll-breit`; der Anzeiger hängt außerhalb der App-Hülle.
- **Behebung:** `px-4`.
- **Muster:** `kopfleiste` ohne `voll-breit` und ohne eigenen Seitenrand.
- **Weitere Stellen:** Kundenkonto hat `px-4`, alle übrigen `voll-breit`.

### 2026-12-23 · Website: Mit fremder Telefonnummer oder fremdem Kennzeichen ließ sich ein Kundenkonto übernehmen

- **Stand:** behoben
- **Wo:** `anfrageStellen`, `kvKontakt` (`src/lib/termine.ts`)
- **Was man sah:** (beim Belastungs- und Angriffstest gefunden, wie die folgenden Einträge) Eine Terminanfrage mit der Telefonnummer
  eines Kunden überschrieb Name und E-Mail in der Kartei. Wer sich danach mit dieser E-Mail unter `/konto` anmeldete,
  sah Anschrift, Fahrzeuge und Belege des Kunden. Mit einem fremden Kennzeichen wanderte das Auto samt FIN zum Anfragenden.
  `%` und `_` in der E-Mail wirkten als Platzhalter und trafen andere Kunden.
- **Ursache:** Angaben von der Website galten so viel wie Angaben aus dem Büro. Das Konto hängt an der E-Mail der Kartei,
  also ist sie ein Schlüssel. `ilike` bekam die Eingabe ungeschützt.
- **Behebung:** `kundeAusAnfrage` (Treffer nur über dieselbe E-Mail, ergänzt nur Leeres) und `fahrzeugAusAnfrage` (Auto bleibt beim
  Halter, wird nur verknüpft). Was abweicht, steht als Hinweis in der internen Notiz und in der Mail ans Büro. Einen
  vorhandenen Fahrzeugschein ersetzt nur der angemeldete Halter. `genau()` maskiert `ilike`.
- **Muster:** Ohne Anmeldung eingegebene Daten ändern einen bestehenden Datensatz, gefunden über etwas, das Fremde kennen
  (Telefon, Kennzeichen). `ilike` mit Eingabe ohne Maskieren.
- **Weitere Stellen:** **Offen:** Am Kundenbildschirm kann, wer davorsteht und fremde Nummer oder Kennzeichen eintippt, die E-Mail eines
  Kunden ohne Konto ändern (`src/lib/kundenbildschirm/daten.ts`). Das geht nur in der Werkstatt, und das Büro bekommt einen
  Hinweis; wer eine geänderte E-Mail sieht, sollte kurz nachfragen.

### 2026-12-23 · Gleichzeitige Klicks: drei Stornorechnungen, Prämie fünfmal eingelöst

- **Stand:** behoben
- **Wo:** `stornieren` (`src/lib/rechnung/rechnungen.ts`), `punkteStand` (`src/lib/treue/regeln.ts`), `erstatten`/`einbehalten`
  (`src/lib/zahlung/daten.ts`)
- **Was man sah:** Drei Klicks auf „Stornieren“ zur selben Zeit stellten drei Stornorechnungen mit eigenen Nummern, die sich nicht
  mehr löschen lassen. Fünf gleichzeitige Einlösungen gaben fünf Gutscheine für Punkte, die für einen reichten. Punkte, die nach
  dem Einlösen zurückgebucht wurden, fehlten nirgends.
- **Ursache:** Erst lesen und prüfen, dann schreiben. Der Punktestand wurde bei 0 abgeschnitten, deshalb sah die Prüfung nach dem
  Einlösen keine Überziehung.
- **Behebung:** Das Storno belegt zuerst das Original (`update … eq("status", …)`), scheitert der Rest, wird es zurückgenommen. Der
  Punktestand darf unter 0 gehen, spätere Gutschriften gleichen ihn aus. Erstattungen tragen einen festen Schlüssel je Zahlung,
  damit Stripe nur einmal zahlt (vorsorglich, ein doppelter Betrag trat im Test nicht auf).
- **Muster:** Prüfen und Schreiben in zwei Schritten, besonders vor etwas Endgültigem (Nummer, Geld, Mail). `Math.max(0, …)` auf einem
  Stand, den danach jemand auf Überziehung prüft.
- **Weitere Stellen:** Unter gleichzeitigen Klicks geprüft und in Ordnung: Termin buchen, Rechnung stellen und aus Termin, Kostenvoranschlag
  annehmen, Zusatzarbeiten entscheiden, Termin absagen, Zahlungs-Webhook, Einstempeln.

### 2026-12-23 · Auftrag erteilt zu einem Preis, den der Kunde nicht gesehen hat

- **Stand:** behoben
- **Wo:** Terminlink (`auftragOnlineErteilen`), Kundenbildschirm (`amBildschirmUnterschreiben`)
- **Was man sah:** Änderte das Büro den Auftrag, während der Kunde die Seite offen hatte, erteilte sein Klick den neuen Preis.
- **Ursache:** Die Aktion bekam nur die Kennung des Auftrags, nicht den gezeigten Stand.
- **Behebung:** Das Formular schickt `auftragFassung` mit; passt sie nicht mehr, soll der Kunde noch einmal prüfen.
- **Muster:** Eine Zusage im Browser zu etwas, das andere inzwischen ändern können, ohne Stand im Formular.
- **Weitere Stellen:** Kostenvoranschlag und Zusatzarbeiten sind beim Kunden eingefroren, in Ordnung.

### 2026-12-23 · „Einstempeln“ stempelt auf einer veralteten Seite aus

- **Stand:** behoben
- **Wo:** `stempeln`, `pauseUmschalten` (`src/lib/aktionen/team.ts`)
- **Was man sah:** Wer schon eingestempelt war (zweites Gerät, zweiter Tipp) und auf „Einstempeln“ tippte, war ausgestempelt.
- **Ursache:** Die Aktion schaltet um, statt zu tun, was auf dem Knopf steht.
- **Behebung:** Das Formular schickt `will` mit, bei anderem Stand kommt nur ein Hinweis.
- **Muster:** Umschalten auf dem Server ohne die gewünschte Richtung.
- **Weitere Stellen:** `punktUmschalten` (Ablaufplan) schickt den gewünschten Stand schon mit, in Ordnung.

### 2026-12-23 · Extreme Eingaben: technische Fehlermeldung statt Hinweis

- **Stand:** behoben, zwei Stellen bewusst gelassen
- **Wo:** `text()` (`src/lib/forms.ts`), `src/lib/rechnung/eingabe.ts`, `eingangsrechnungen.ts`, `eingangLaden` (`src/lib/services/email.ts`),
  `db()` (`src/lib/supabase/admin.ts`), `abwesenheitMelden`
- **Was man sah:** Ein Emoji genau an der Längengrenze, ein Nullzeichen aus einem PDF oder eine riesige Menge ergaben eine
  Datenbankmeldung. Eine Mail mit Nullzeichen konnte nicht abgelegt werden. Ab der 101. Position fehlten Zeilen ohne Hinweis. Ein fester
  Rabatt über der Summe ergab eine Rechnung mit negativem Betrag. „Krank bis 9999“ gab alle Termine ab. Ein abgeschnittener Link
  auf einen Datensatz zeigte die Fehlerseite. Wer als Zweiter „Stellen“ tippte, las `FALSCHER_STATUS`.
- **Ursache:** `slice` teilt Emojis in der Mitte, Grenzen fehlten, und eine Kennung, die keine ist, galt als Datenbankfehler.
- **Behebung:** `sauber`/`kuerzen` in `forms.ts`, Obergrenzen mit Meldung, `rabattZuHoch` beim Stellen, höchstens rund drei Jahre
  Abwesenheit. `db()` behandelt eine kaputte Kennung beim Lesen eines Datensatzes wie „nicht gefunden“.
- **Muster:** `.slice(0, n)` auf Text, der in die Datenbank geht; `.slice(0, n)` auf Zeilen, die jemand eingegeben hat.
- **Weitere Stellen:** Alle 206 Seiten in allen Rollen aufgerufen, am Rechner und am Handy. Bewusst gelassen, weil nur von Hand
  herstellbar: doppelte Suchangabe in der Adresse (`?q=a&q=b`) und ein kaputtes `%` in `/leistungen/…` zeigen die Fehlerseite.

### 2026-12-23 · Werkstatt-App: Im Kalender (Tag) verschiebt Wischen Termine, statt zu scrollen

- **Stand:** behoben
- **Wo:** `KalenderTag` (`src/components/admin/kalender-tag.tsx`), Tagesansicht im Kalender (App und Verwaltung mit Touch)
- **Was man sah:** (gemeldet nur als „Fehler beim Scrollen“ in der App, beim Nachstellen gefunden) Begann der Wisch auf einem Termin,
  blieb die Seite stehen, senkrecht wie seitlich zu den anderen Personen. Stattdessen wanderte der Termin mit und beim
  Loslassen kam „Termin auf 08:00 Uhr verschieben? Der Kunde bekommt eine Mail …“; unbestätigte Anfragen wurden ohne
  Rückfrage verschoben.
- **Ursache:** Die Termine trugen `touch-none` und das Ziehen startete bei jedem Zeiger, auch beim Finger. Gedacht war es
  laut Kommentar nur für die Maus.
- **Behebung:** Gezogen wird nur noch mit der Maus (`pointerType`), `touch-none` ist weg. Antippen öffnet wie vorgesehen
  die Auswahl für Person und Uhrzeit.
- **Muster:** `touch-none` oder `onPointerDown` zum Ziehen auf etwas, das den größten Teil einer scrollbaren Fläche füllt.
- **Weitere Stellen:** Unterschrift und Bild-Zoom haben `touch-none` zu Recht (eigene kleine Fläche). Wischen in der
  Mailliste lässt senkrechtes Scrollen durch.

### 2026-12-23 · Mail: Leiste mit „Antworten“ und „Archivieren“ verschwindet beim Scrollen hinter dem Kopf

- **Stand:** behoben
- **Wo:** `src/components/mail/lesen.tsx`, `liste.tsx` (Leiste „n gewählt“), in den Apps und in der Verwaltung unter `lg`
- **Was man sah:** (bei der Suche nach dem Fehler oben gefunden) Die Leiste soll beim Lesen stehen bleiben, war nach dem
  Scrollen aber weg.
- **Ursache:** `sticky top-0`, genau wie der schwarze Kopf darüber (`z-30`), der sie verdeckt. Unter `lg` klebte sie in der
  Verwaltung gar nicht, weil ihre Spalte `overflow-y-auto` hatte, ohne selbst zu scrollen.
- **Behebung:** `unterKopf` (`src/components/mail/ansicht.ts`) lässt sie unter dem Kopf stehen; die Spalte scrollt erst ab `lg`.
- **Muster:** `sticky top-0` auf einer Seite, deren Kopf selbst klebt; `overflow-y-auto` ohne feste Höhe um etwas Klebendes.
- **Weitere Stellen:** Tabellenkopf in `faehigkeiten.tsx` steht in `quer-scrollen` und klebt deshalb nie (harmlos, offen gelassen).

### 2026-12-23 · Handy-Apps: Sprung mitten im Schwung kurz nach einem Seitenwechsel

- **Stand:** behoben (Zeitpunkt im Browser gemessen, Wirkung am iPhone nicht nachgestellt)
- **Wo:** `src/components/nach-tastatur.tsx`
- **Was man sah:** (bei derselben Suche gefunden) 350 ms nach jedem Seitenwechsel und nach jedem Wachsen des Fensters springt
  die Seite einen Pixel hin und zurück, auch während man scrollt. WebKit beendet dabei den Schwung.
- **Ursache:** Das Gegenmittel für die iPhone-Tastatur prüfte nicht, ob gerade gescrollt wird. Seit Seiten vorgeladen sind,
  scrollt man schon innerhalb dieser Zeit; in Safari ändert auch die Adressleiste die Fensterhöhe.
- **Behebung:** Der Sprung wartet, bis die Seite 200 ms stillsteht.
- **Muster:** `scrollTo`/`scrollIntoView` aus einem Timer, ohne auf laufendes Scrollen zu achten.
- **Weitere Stellen:** Übrige Aufrufe folgen direkt auf einen Tipp oder eine Meldung, in Ordnung.

### 2026-12-23 · Falsche E-Mail-Adresse auf der ganzen Website

- **Stand:** behoben
- **Wo:** Fuß der Website, Impressum, Datenschutz, AGB, Widerruf, Belege und „Antworten an“ der automatischen Mails
- **Was man sah:** (vom Betreiber gemeldet) Überall stand `info@flc-automotive.de`, eine Adresse auf einer fremden Domain.
  Das Firmenpostfach ist `service@flcautomotive.de`.
- **Ursache:** Die Adresse gab es zweimal: als Textfeld unter Einstellungen → Firma und als Absender unter Einstellungen →
  E-Mail. Nur die zweite war gepflegt.
- **Behebung:** Es gibt nur noch die zweite. `einstellungen()` setzt `firma.email` aus `firmenAdresse`
  (`src/lib/mail/adressen.ts`, getestet), das Feld unter Firma ist weg und zeigt stattdessen den Weg dorthin.
- **Muster:** Dieselbe Angabe steht in zwei Einstellungen. Eine davon veraltet unbemerkt.
- **Weitere Stellen:** Telefon steht bei Person und Firma absichtlich getrennt (Signatur). Ersatztexte unter
  Rechtstexte sind freier Text; steht dort eine Adresse, ändert sie sich nicht mit.

### 2026-12-23 · Am Handy eingetragener Termin fehlte oder stand am falschen Tag

- **Stand:** behoben
- **Wo:** `Formular` (`src/components/admin/formular.tsx`), also „Termin eintragen“ und alle Formulare der Verwaltung und
  der Apps, die einen Fehler melden können; `terminEintragen` (`src/lib/termine.ts`); Terminanfrage der Website
- **Was man sah:** (vom Betreiber gemeldet) Am Handy trägt man einen Termin ein, und er ist nachher nicht da. Nachgestellt:
  1. Ist der Mitarbeiter belegt oder die Werkstatt voll, lehnt der Server ab. Dabei sprang das Datum still auf heute,
     Leistung, Dauer, Notiz und Mitarbeiter waren leer. Wer dann „auch eintragen, wenn …“ ankreuzte, speicherte den
     Termin unter dem falschen Tag. 2. Die Meldung stand am Handy unterhalb des Bilds: Es sah aus wie gespeichert.
  3. Ohne Empfang ersetzte die Fehlerseite das Formular, alles Eingetragene war weg.
- **Ursache:** React setzt ein `<form action>` nach jeder Aktion auf die Startwerte zurück, auch nach einem Fehler.
  Der Kommentar an `Formular` versprach das Gegenteil, geprüft hatte es niemand. Und eine Server Action ohne Antwort
  wirft; das fing niemand ab.
- **Behebung:** `Formular` hält nach einem Fehler das Zurücksetzen auf (`reset`-Ereignis) und holt die Meldung ins Bild.
  `abgesichert` (`src/lib/verbindung.ts`, getestet) macht aus einer fehlenden Antwort eine Meldung und behält die
  Eingaben. Kam der erste Versuch doch an, führt der zweite zum vorhandenen Termin (`ebenEingetragen`). „Werkstatt
  voll“ und „Mitarbeiter belegt“ bieten beim Eintragen jetzt auch „Trotzdem speichern“ an.
- **Muster:** (1) `<form action={…}>` mit `defaultValue`, das nach einem Fehler weder `zustand.werte` einsetzt noch das
  Zurücksetzen aufhält. (2) Eine Meldung am Ende eines langen Formulars, ohne sie ins Bild zu holen. (3) Eine Server
  Action aus dem Browser ohne Abfangen, wenn keine Antwort kommt. (4) Eine Absendung still verwerfen.
- **Weitere Stellen:** mitbehoben: alle `useActionState` auf der Website, im Kundenkonto, Beleg-Editor, „Kunde anlegen“ und
  Unterschrift laufen über `abgesichert`, ebenso Ziehen im Tageskalender und „anderen Kunden wählen“. Die
  Terminanfrage verwarf eine Anfrage mit gefülltem Spamschutz-Feld ohne jede Meldung; jetzt bittet sie um einen zweiten
  Tipp. Bewusst gelassen: Bewerbung und Widerruf (Spam bekommt dort dieselbe Antwort), Anmeldung, Kundenbildschirm und
  Nummernkreis, Datenübernahme, Kunde löschen (kurze Dialoge, nichts Getipptes geht verloren).

### 2026-12-23 · Hochgeladener Fahrzeugschein war nach einem Eingabefehler weg

- **Stand:** behoben
- **Wo:** `src/components/site/schein-upload.tsx`, benutzt in `/termin` und im Kundenkonto („Auto hinzufügen“)
- **Was man sah:** (beim Umbau bemerkt) Foto hochgeladen, dann zum Beispiel ein falsches Kennzeichen abgeschickt: Die Texte
  standen noch da, das Foto fehlte ohne Hinweis. In der Terminanfrage kam danach „Bitte ein Foto … hochladen“, im
  Konto wurde das Auto ohne Schein angelegt.
- **Ursache:** Die Formulare bauen sich nach jedem Absenden neu auf (`key={zustand.versuch}`) und füllen sich aus
  `zustand.werte`. `ScheinUpload` merkte sich die Datei nur im eigenen Zustand, der dabei verloren geht.
- **Behebung:** `vorher` gibt den schon hochgeladenen Pfad aus `zustand.werte` zurück; der Server prüft ihn wie zuvor.
- **Muster:** Baustein mit eigenem `useState` in einem Formular mit `key={zustand.versuch}`, der seinen Wert nicht aus
  `zustand.werte` wieder aufnimmt.
- **Weitere Stellen:** Bewerbung nicht betroffen (die Datei steht dort außerhalb des Formulars). Kostenvoranschlag und
  „Fahrzeugschein senden“ haben keinen `key` und behalten das Foto.

### 2026-12-23 · Handy-Apps: Jeder Seitenwechsel dauert mindestens eine Drittelsekunde

- **Stand:** behoben
- **Wo:** `src/app/app`, `src/app/team` (alle Seiten), `src/lib/auth.ts`, `vercel.json`
- **Was man sah:** (vom Nutzer gemeldet) Seitenwechsel am Handy fühlten sich sehr lang an. Nach dem Tippen stand sofort das
  Ladegerüst da, der Inhalt aber fast immer erst nach rund 330 ms, auch wenn der Server viel früher fertig war.
- **Ursache:** (1) React tauscht ein einmal gezeigtes Ladegerüst frühestens 300 ms später gegen den Inhalt
  (`FALLBACK_THROTTLE_MS`). Vorgeladen wurde nur bis zum Gerüst, also traf das jede Seite. (2) Der Server lief in
  Frankfurt, die Datenbank steht in Irland, und Anmeldung, Profil und Einstellungen wurden nacheinander abgefragt.
- **Behebung:** `<Vorladen>` in den Layouts beider Apps lädt Tabs, „zurück“ und die ersten sichtbaren Datensätze ganz vor,
  alles andere beim Berühren (Regeln in `src/lib/vorladen.ts`, getestet). Beim Prüfen fiel auf, dass Next die Frist von
  30 s beim Öffnen neu zählt, Daten also bis zu 60 s alt wurden: Ist die geöffnete Seite älter als 10 s, frischt sie sich
  jetzt sofort im Hintergrund auf (`alterBeimAbruf`, `zuAlt`).
  Server in Dublin (`dub1`), Profil und Einstellungen laufen neben der Anmeldeprüfung.
- **Muster:** Ein schnelleres Laden bringt nichts, solange vorher ein Gerüst erscheint; der Inhalt muss vor dem Tippen da
  sein. Und: `await` hintereinander, obwohl die zweite Abfrage das Ergebnis der ersten nicht braucht.
- **Weitere Stellen:** Verwaltung am Rechner und Kundenkonto laden weiter nur bis zum Gerüst vor (bewusst gelassen, gefragt
  war das Handy der Werkstatt).

### 2026-12-23 · Neue Entwürfe und umgelegte Schalter fehlen kurz in schon geladenen Seiten

- **Stand:** behoben
- **Wo:** `rechnungAusTermin`, `belegAnlegen`, `spracheUebernehmen`, `einlagern`, `pushThemaSchalten`, `mailPushSchalten`
- **Was man sah:** (beim Prüfen des Vorladens gefunden) Bis zu 30 s lang konnte eine vorher besuchte Liste ohne den neuen
  Entwurf erscheinen, ein Push-Schalter nach „zurück“ wieder auf dem alten Stand.
- **Ursache:** Die Aktionen schreiben in die Datenbank, rufen aber kein `revalidatePath` auf. Nur das leert den
  Zwischenspeicher im Browser.
- **Behebung:** `revalidatePath` ergänzt.
- **Muster:** Server Action, die etwas ändert und nur `redirect()` aufruft oder `{ ok: true }` zurückgibt.
- **Weitere Stellen:** Alle Aktionsdateien durchgesehen. Offen gelassen: `whatsappVermerken` (nur ein Eintrag im Verlauf,
  erscheint nach spätestens 30 s) und `pushAbonnieren`/`pushAbmelden` (den Stand liest der Browser selbst).

### 2026-12-23 · „•••“-Menü am Rechner: Inhalt der Seite scheint durch

- **Stand:** behoben
- **Wo:** `src/components/admin/kopf.tsx` (`KopfVerwaltung`)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot) Im offenen Menü am Termin standen Texte und Linien der Seite über
  „Kundenakte“ und „Termin löschen“.
- **Ursache:** Der Kopf hat `isolate`, aber keinen `z-index`. Sein Menü (`z-40`) gilt damit nur innerhalb des Kopfs, und
  positionierte Teile des Inhalts, die im HTML später kommen, malen sich darüber.
- **Behebung:** Der Kopf liegt mit `z-15` über dem Inhalt und unter der Suchleiste (`z-20`).
- **Muster:** `isolate` (auch `transform`, `opacity`) am Elternteil eines Aufklappmenüs ohne eigenen `z-index`.
- **Weitere Stellen:** Übrige Aufklappmenüs geprüft (Suche, Mail, Einstellungen-Suche, Benutzermenü): stehen in Leisten mit
  eigener Ebene oder ohne `isolate`, in Ordnung.

### 2026-12-23 · Terminliste: Zeilen und Spalten springen beim Wechsel der Reiter

- **Stand:** behoben
- **Wo:** `Tabelle` (`src/components/admin/ui.tsx`), alle Listen mit Reitern
- **Was man sah:** (vom Nutzer gemeldet, Screenshot) Unter „Aufträge“ war die Zeile höher als unter „Kommend“, weil unter
  der Marke noch die Auftragsnummer steht; auch die Spalten standen je Reiter woanders.
- **Ursache:** Zeilenhöhe (52 px) reichte nicht für zwei Zeilen Text, die Spaltenbreiten rechnete der Browser aus dem Inhalt.
- **Behebung:** Zeilen fest 56 px (eine oder zwei Zeilen passen), Spalten fest über `breiten`, zu lange Texte gekürzt.
- **Muster:** Liste, deren Höhe oder Spalten vom Inhalt abhängen, unter einem Umschalter.
- **Weitere Stellen:** Rechnungen, Kostenvoranschläge, Aufträge, Einlagerung, Ablaufpläne, Eingangsrechnungen, Partner,
  Kunden und Geräte haben jetzt feste Spalten.

### 2026-12-23 · Verwaltung auf breitem Bildschirm: Suche nicht bündig mit der Überschrift

- **Stand:** behoben
- **Wo:** `src/app/admin/(panel)/layout.tsx` (Kopfleiste mit der Suche)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot) Das Suchfeld begann weit links von der Überschrift darunter.
- **Ursache:** Ab etwa 1580 px Fensterbreite steht der Inhalt als Spalte von 1280 px mittig, die Suchleiste nahm weiter die
  ganze Breite. Geprüft worden war nur bis 1440 px, dort fallen beide Kanten zusammen.
- **Behebung:** Eine gemeinsame Breite `--inhalt-b` für Suchleiste und Inhalt (`none` bei Seiten mit `.vollbreite`).
- **Muster:** Ein klebendes oder festes Element außerhalb der mittigen Spalte ohne deren `max-w-*`. Gestaltung auch bei
  1920 px und breiter ansehen.
- **Weitere Stellen:** Übersicht, Kalender, Rechnungen, Kundenakte, Einstellungen, Mitarbeiter bei 1100 bis 2560 px
  nachgemessen, bündig. In der Mail stand die Suche 20 px neben „Neue Mail“, mitbehoben (`--suche-rand`).
  Bis 1024 px (Menü als Schublade) endete die Suche rechts vor dem Inhalt und war 4 px flacher als der Menüknopf (vom
  Nutzer gemeldet): Sie füllt dort jetzt die Zeile, Höhe aus `--knopf-h`. Kanten immer links **und** rechts prüfen.
  Ebenso Suchfeld und Reiter über den Listen (`Suchfeld`, `Reiter`): zwischen 768 und 1024 px füllen sie jetzt die Zeile.

### 2026-12-23 · Werkstatt-App: Suche fühlt sich wie eine eigene Seite an, Rahmen des Felds oben abgeschnitten

- **Stand:** behoben
- **Wo:** `src/components/mobil/app-suche.tsx`, früher `/app/suche`; `.kopfband` in `src/app/globals.css`
- **Was man sah:** (vom Nutzer gemeldet, Screenshot iPhone) Die Lupe wechselte auf eine fast leere Seite „Suche“ mit
  „zurück“ und Erklärtext. Der weiße Rahmen des Felds war oben abgeschnitten.
- **Ursache:** Die Suche war eine Route statt eines Fensters über der Seite. Der Rahmen lag außerhalb des Felds und damit
  unter der klebenden Kopfleiste, die 1 px überlappt.
- **Behebung:** Die Lupe öffnet das Feld im Kopf, die Seite bleibt dahinter stehen, Treffer klappen darunter auf. Der
  Cursor wird noch im Tipp gesetzt (`flushSync`), sonst öffnet das iPhone die Tastatur nicht. `/app/suche` leitet auf
  „Heute“ um. Felder im Kopfband haben den Rahmen innen.
- **Muster:** Eine eigene Seite für etwas, das man nur kurz aufmacht; Fokusrahmen als Schatten nach außen direkt an einem
  klebenden Element; Fokus erst nach einem Seitenwechsel oder `useEffect`.
- **Weitere Stellen:** „+“ und „•••“ sind schon Fenster über der Seite. Im Kopfband steht
  zurzeit kein weiteres Feld, die Regel in globals.css gilt auch für neue.

### 2026-12-23 · Dieselbe Rechnung: in der Liste „Überfällig“, in der Kundenakte „Offen“

- **Stand:** behoben
- **Wo:** Kundenakte, Rechnungsseite (Verwaltung und App), Rechnung am Termin, Suche
- **Ursache:** „Überfällig“ ist kein gespeicherter Stand. Nur die Rechnungslisten rechneten ihn aus, alle anderen Seiten
  zeigten `RECHNUNG_STATUS` direkt.
- **Behebung:** Text und Farbe kommen aus `rechnungStand` (`src/lib/rechnung/korrektur.ts`, getestet).
- **Muster:** `RECHNUNG_STATUS[…]` oder ein anderer Statustext direkt in der Oberfläche, obwohl der angezeigte Stand auch
  vom Datum abhängt.
- **Weitere Stellen:** alle Stellen mit `RECHNUNG_STATUS` umgestellt. Kostenvoranschläge (`kvStatusText`) und
  Eingangsrechnungen haben dafür schon je eine gemeinsame Funktion.

### 2026-12-23 · Kalender: fast alle Mitarbeiter ohne Farbe

- **Stand:** behoben
- **Wo:** `src/app/globals.css` (`--color-person-1` bis `-8`), benutzt über `farbeVon`
- **Was man sah:** Nur die erste Person hatte im Kalender ihre Farbe, die Termine aller anderen standen auf Weiß.
- **Ursache:** Der Code setzt den Namen der Variable zur Laufzeit zusammen (`var(--color-person-${n})`). Tailwind liefert aus
  `@theme` nur Werte aus, deren Namen es ausgeschrieben findet, die übrigen sieben fehlten im Browser.
- **Behebung:** Die Personenfarben stehen in `@theme static`, das liefert alle aus.
- **Muster:** Klassen- oder Variablennamen von Tailwind, die mit `${…}` zusammengesetzt werden.
- **Weitere Stellen:** nach `--color-${`, `bg-${`, `text-${` und `grid-cols-${` gesucht: keine weitere.

### 2026-12-23 · Lange Texte schieben den Stand aus der Karte

- **Stand:** behoben
- **Wo:** Listen aus `<li>` mit Raster (`.liste`, `.kasten > ul.divide-y`), aufgefallen bei Partner → Eingangsrechnungen
- **Was man sah:** Betrag oder „offen“ standen halb außerhalb der weißen Karte, wenn der Text links gekürzt werden sollte.
- **Ursache:** Eine Rasterspalte ohne Angabe ist mindestens so breit wie ihr Inhalt; `truncate` zählt dabei mit voller Länge.
- **Behebung:** `grid-template-columns: minmax(0, 1fr)` zentral in globals.css.
- **Muster:** `truncate` in einem `grid` ohne `minmax(0,1fr)` bzw. in `flex` ohne `min-w-0`.
- **Weitere Stellen:** alle Seiten von Verwaltung, Werkstatt-, Team-App und Konto mit einem Messlauf auf überstehende
  Elemente geprüft (320, 390, 820, 1180, 1280 und 1440 px): keine weitere.

### 2026-12-23 · Knopf im Formular schmaler als der Link daneben

- **Stand:** behoben
- **Wo:** `.aktionszeile` in `src/app/globals.css`, Anfragen in der Werkstatt-App
- **Was man sah:** „Annehmen“ war 16 px schmaler als „Anrufen“ und „Öffnen“, auf dem kleinen iPhone war das Wort abgeschnitten.
- **Ursache:** `flex: 1 1 0` verteilt nur den Platz nach Abzug des Innenabstands. Der Link hat selbst welchen, die Hülle des
  Formulars um den anderen Knopf nicht.
- **Behebung:** Grundbreite größer als der Innenabstand (`flex: 1 1 1.25rem`), dann sind alle gleich breit.
- **Muster:** `flex-1` auf Elementen mit unterschiedlichem Innenabstand, die gleich breit sein sollen; besser ein Raster.
- **Weitere Stellen:** Knopfgruppen und Listen auf 170 Seiten nachgemessen, keine weitere Abweichung.

### 2026-12-23 · Wörter in großen Titeln brechen mitten im Wort um

- **Stand:** behoben
- **Wo:** Kundenbildschirm („WERKSTATTAUFTRA|G WA-2026-0003“), Leistungen in der Verwaltung
- **Ursache:** `break-words` rettet lange Wörter vor dem Überlaufen, trennt aber an beliebiger Stelle.
- **Behebung:** Trennstelle im Text (`Werkstatt\u00adauftrag`), Nummer in `whitespace-nowrap`; bei Leistungen breitere Kacheln.
- **Muster:** lange deutsche Wörter in `.schmal`-Überschriften oder schmalen Spalten; Belegnummern mit Bindestrich in Titeln
  und Tabellenspalten ohne `whitespace-nowrap`.
- **Weitere Stellen:** Nummernspalten bei Rechnungen und Kostenvoranschlägen brachen auf dem iPad um, mitbehoben.

### 2026-12-22 · Kundenakte in der App: sechs Knöpfe in drei Zeilen

- **Stand:** behoben
- **Wo:** `src/components/admin/kopf.tsx` (Kopf in der App), Kundenakte, Fahrzeugakte, Kalender, Wochenplan, Rechnung
- **Was man sah:** (vom Nutzer gemeldet, Screenshot iPhone) Unter dem Namen standen Anrufen, Notiz, Termin eintragen,
  Kostenvoranschlag, Rechnung ohne Termin und Löschen ungleich breit in drei Zeilen. Im Kalender ebenso: Umschalter und
  vier Knöpfe. Listen mit mehr als drei Reitern liefen rechts aus dem Bild und mussten geschoben werden.
- **Ursache:** Der Kopf der Verwaltung reichte alle Knöpfe in eine Zeile mit `flex-wrap` durch. Am Rechner passen sie
  nebeneinander, am Handy brechen sie beliebig um.
- **Behebung:** `Kopf` nimmt höchstens zwei Knöpfe als Inhalt, der Rest geht als `mehr` hinein: am Rechner daneben, in
  der App hinter „•••“ in einem Blatt von unten (`Aktionen`). Kalender und Wochenplan nutzen `Blaettern` (zwei feste
  Zeilen). Mehr als drei Reiter, die Bereiche einer Akte und der Mitarbeiterfilter sind am Handy ein Auswahlfeld
  (`ReiterWahl`). `.knopfreihe` ist in den Handy-Apps ein Raster: zwei gleich breite Knöpfe je Zeile, was nicht in die
  Hälfte passt, bekommt die ganze Zeile.
- **Muster:** Mehr als zwei Knöpfe im `Kopf` oder in `flex flex-wrap` auf einer Seite, die in der App erreichbar ist;
  Reiter, Chips oder Knöpfe in einer Leiste zum seitlichen Schieben. Verwandt: „Kundenkonto am Handy“ (2026-12-20).
- **Weitere Stellen:** Alle Seiten mit `Kopf` und alle Gruppen ab drei Knöpfen durchgesehen. Mit umgestellt: Notiz
  („Erledigt“ über die ganze Breite), Meldungen aus der Werkstatt, Fahrzeuge in der Kundenakte; die XML einer Rechnung
  steht in der App bei „E-Rechnung“. Tabellen und das Kalenderraster schieben weiter quer, das sind keine Knöpfe.

### 2026-12-22 · Werkstatt-App: „zurück“ von einer Rechnung des Kunden führt zu „Rechnungen“

- **Stand:** behoben
- **Wo:** `src/lib/herkunft.ts`, `src/components/mobil/zurueck.tsx`, alle Unterseiten der Werkstatt-App und der Team-App
- **Was man sah:** Kundenakte geöffnet, dort eine Rechnung, dann „zurück“: Man stand unter „Rechnungen“ statt beim
  Kunden. Gemeldet vom Betreiber.
- **Ursache:** Gemerkt wurde nur die zuletzt offene Liste aus einer festen Aufzählung, nie eine Akte. Kam man von Kunde,
  Fahrzeug oder Termin, blieb der feste Ersatz der Seite. Unterseiten ohne `herkunft` hatten ohnehin ein festes Ziel.
- **Behebung:** `VerlaufMerken` im Layout merkt jede besuchte Seite samt Filter, „zurück“ geht einen Schritt zurück.
  Formulare und gelöschte Datensätze werden übersprungen, ein Tab der Leiste beginnt neu. Das feste Ziel gilt nur noch
  für direkt geöffnete Seiten (Push, Link).
- **Muster:** wie im Eintrag „Kalender: Zurück, Eintragen und Löschen landeten bei ‚Termine‘“ (2026-11-22), dazu: eine
  Aufzählung der Seiten, für die eine Regel gilt. Was darin fehlt, fällt still auf den Ersatz zurück.
- **Weitere Stellen:** mitbehoben: alle Unterseiten in `/app` und `/team` (ein Auftrag aus „Woche“ führte zu „Heute“) und
  „Entwurf löschen“ bei Rechnung und Kostenvoranschlag (landete in der Liste). Gelassen: Verwaltung am Rechner, dort
  nennt der Link sein Ziel („← Rechnungen“).

### 2026-12-22 · Seiten der Verwaltung führen aus der Werkstatt-App hinaus

- **Stand:** behoben
- **Wo:** geteilte Seiten und Bausteine (`src/app/admin/(panel)`, `src/components`), Server Actions mit `redirect`, Login
- **Was man sah:** (beim Umbau „eine App für alles“) Eine Seite der Verwaltung sieht in der App richtig aus, aber der
  nächste Tipp, die Suche oder das Speichern landet auf `/admin/…`. Nach dem Login am Handy blieb `/admin` in der
  Adresszeile stehen, obwohl die App zu sehen war.
- **Ursache:** Feste Adressen `/admin/…` an vier Stellen: `next/link`, `router.push`, `redirect()` in Server Actions
  und `<form action="/admin/…">` bei Suchfeldern. Beim Login folgt Next der Umleitung einer Server Action selbst, die
  Umleitung im Proxy ändert dann die Adresszeile nicht.
- **Behebung:** `appPfad` als einzige Zuordnung, dazu `OrtLink`, `useOrt().ziel`, `amOrt`, `startAmGeraet`; Suchfelder
  ohne `action` (bleiben auf der eigenen Seite). ESLint verbietet `next/link` in geteilten Ordnern.
- **Muster:** Eine Seite, die unter zwei Adressen läuft, mit fest eingetragenem Pfad; und eine Umleitung im Proxy, auf
  die eine Server Action zeigt.
- **Weitere Stellen:** Alle Links, 18 Dateien mit `redirect`, beide Suchfelder (Preisliste, gemerkte Preise)
  umgestellt. Links auf Dateien (PDF, Export) bleiben auf `/admin/…` und gehen über `DateiKnopf`.

### 2026-12-22 · Werkstatt-App: Rechnungsliste zeigt den vollen statt den offenen Betrag, Summe kann abweichen

- **Stand:** behoben
- **Wo:** `src/app/app/rechnungen/page.tsx`
- **Was man sah:** (beim Durchsehen, nicht im Betrieb) Bei einer gestellten Rechnung mit Anzahlung oder Korrektur
  steht in der Zeile `summe_brutto_cent`, im Kopf rechnet die Summe mit `offenerBetrag`. Zeilen und Kopf passen dann
  nicht zusammen. Außerdem zieht ein Storno „zu erstatten“ von der Summe ab (die Übersicht der Verwaltung lässt es
  weg), und geladen werden nur die 100 neuesten Entwürfe und offenen Rechnungen zusammen: Ab der 101. fehlen gerade
  die ältesten, am ehesten überfälligen, in Liste und Summe.
- **Ursache:** Die Liste lädt und rechnet selbst, statt wie die Übersicht `geldLaden` zu nehmen.
- **Behebung:** `offenerBetrag` je Zeile, Entwürfe und offene Rechnungen vollständig über `alle()` (älteste Fälligkeit
  zuerst), was an Kunden zurückgeht, steht getrennt unter „Zu erstatten“ und nicht in der Summe.
- **Muster:** Summe über eine Liste mit `.limit(…)`, und `euro(r.summe_brutto_cent)` bei Rechnungen, die noch offen sind.
- **Weitere Stellen:** `src/app/app/termine/[id]/page.tsx` und die Verwaltung (`termine/[id]`, `kunden/[id]`,
  `rechnungen`) zeigen `summe_brutto_cent` als Rechnungsbetrag, nicht als „offen“: gelassen.

### 2026-12-22 · Push am Handy öffnet die Verwaltung, obwohl es die Seite in der Werkstatt-App gibt

- **Stand:** behoben
- **Wo:** `stoerungAnlegen` (`src/lib/aktionen/geraete.ts`), `src/lib/geraete/erinnerung.ts`, `ablaufAbschliessen`
  (`src/lib/aktionen/ablauf.ts`)
- **Was man sah:** (beim Durchsehen) Push zu Gerät defekt, Geräteprüfung fällig und „Ablaufplan erledigt“ führen auf
  `/admin/geraete/…` bzw. `/admin/ablaufplaene/…`. In der App vom Home-Bildschirm fehlt dort die Tab-Leiste.
- **Ursache:** Die Adressen stammen aus der Verwaltung; `/app/geraete/[id]` und `/app/ablaufplaene/[id]` gibt es.
- **Behebung:** Ziele auf `/app/…` umgestellt. Zuständige für ein Gerät können Mitarbeiter sein: `urlTeam` in
  `PushNachricht` führt sie nach `/team/geraete/…` (getestet in `push.test.ts`).
- **Muster:** `pushSenden(…, { url: "/admin/…" })`. Push kommt fast immer am Handy an.
- **Weitere Stellen:** mitbehoben: Urlaubsantrag, Antrag zurückgezogen, „Termine ohne Mitarbeiter“, „will außerhalb
  einstempeln“ (neue Seite `/app/team`). Bewusst gelassen: Bewerbung, Systemcheck und Widerruf ohne Termin, dafür
  gibt es in der App keine Seite.

### 2026-12-22 · Werkstatt-App: „zurück“ am Termin führt immer zu „Heute“

- **Stand:** behoben
- **Wo:** `src/app/app/termine/[id]/page.tsx` (`zurueck="/app"`), `src/app/app/kunden/[id]/page.tsx`
- **Was man sah:** (beim Durchsehen) Aus Anfragen, „Ohne Termin“ oder einem anderen Tag (`/app?tag=…`) einen Termin
  geöffnet, dann „zurück“: man ist auf dem heutigen Tag und muss die Liste neu suchen.
- **Ursache:** Festes Ziel, die Herkunft reist nicht mit.
- **Behebung:** Listen merken sich als Herkunft (`HerkunftMerken`), „zurück“ und „Termin löschen“ führen dorthin
  (`MobilKopf herkunft`, erlaubte Ziele in `src/lib/herkunft.ts`).
- **Muster:** wie im Eintrag „Kalender: Zurück, Eintragen und Löschen landeten bei ‚Termine‘“ (2026-11-22).
- **Weitere Stellen:** mitbehoben: Kunde, Rechnung und Kostenvoranschlag. Eine Rechnung mit Termin führte auch dann
  zum Termin, wenn man sie aus der Rechnungsliste geöffnet hatte; jetzt zurück in die Liste. Übrige `zurueck=` unter
  `src/app/app` führen zur eigenen Liste, in Ordnung.

### 2026-12-22 · Schulung: Hochformat-Videos klein in einem Querformat-Rahmen

- **Stand** behoben
- **Wo** `VideoRahmen` (`src/components/schulung/lektion.tsx`), Team-App und Vorschau im Editor.
- **Was man sah** Ein YouTube Short wurde angenommen, stand aber winzig zwischen zwei schwarzen Balken.
- **Ursache** Der Rahmen war fest 16:9. `videoErkennen` kannte Shorts-Links, gab das Format aber nicht weiter.
- **Behebung** `videoErkennen` liefert `hoch` (Link mit `/shorts/`), der Rahmen ist dann 9:16 und passt ganz auf den
  Bildschirm; der Editor zeigt „Erkannt: YouTube, Hochformat“. Bei `youtu.be/…` verrät der Link das Format nicht, dort
  bleibt es bei 16:9.
- **Muster** Eine Eingabe wird in mehreren Formen angenommen, die Anzeige rechnet aber nur mit einer.
- **Weitere Stellen** Videos werden nur hier eingebettet. Das Startvideo der Website ist eine eigene Datei.

### 2026-12-22 · Terminanfrage am Handy: Nach dem Absenden sieht man nur den Seitenfuß

- **Stand** behoben
- **Wo** alle längeren Formulare der Website, aufgefallen auf `/termin` (`src/components/site/buchung.tsx`).
- **Was man sah** Nach „Anfrage senden“ standen am Handy nur Öffnungszeiten, Kontakt und Impressum im Bild. Die Bestätigung
  „Anfrage ist da.“ steht weiter oben, wer nicht hochscrollt, weiß nicht, ob es geklappt hat.
- **Ursache** Die kurze Bestätigung ersetzt das lange Formular. Die Seite wird dadurch viel kürzer, die Scrollposition
  bleibt aber unten.
- **Behebung** `useAntwortInsBild` (`src/components/site/ins-bild.ts`) holt den Bereich mit der Antwort nach dem Absenden
  unter die Kopfleiste. Das gilt auch, wenn die Aktion die Seite neu lädt: Dann verschwindet das Formular samt seiner
  Meldung, und die Antwort steht im neuen Stand der Seite.
- **Muster** Ein langes Formular wird nach dem Absenden an Ort und Stelle durch eine kurze Meldung ersetzt, ohne zu ihr zu
  scrollen.
- **Weitere Stellen** am Handy nachgestellt und mitbehoben: Bewerbung, Widerruf, Auftrag erteilen, Zusatzarbeiten,
  Kostenvoranschlag annehmen und Termin dazu wählen, Gegenvorschlag, Absage, Kundenkonto (Termin verschieben, Fahrzeug
  anlegen). Fahrzeugschein-Link ebenso, dort nicht einzeln nachgestellt. Kundenbildschirm: Der Knopf nach dem
  Unterschreiben bekommt den Fokus und holt die Meldung damit selbst ins Bild.

### 2026-12-22 · Zeiten: „Saldo gesamt“ stimmt nicht, sobald man in einen früheren Monat blättert

- **Stand** behoben
- **Wo** `zeitkonto` (`src/lib/mitarbeiter.ts`), angezeigt in der Team-App unter „Zeiten“ und auf der Personenseite
  unter „Zeiterfassung“.
- **Was man sah** Im laufenden Monat Saldo gesamt +0:55 h, einen Monat zurückgeblättert −51:00 h, obwohl sich an den
  Zeiten nichts geändert hat.
- **Ursache** Die Stempelzeiten werden nur bis zum Ende des angezeigten Monats geladen (`lt("beginn", monatsende)`), das
  Soll für „gesamt“ läuft aber immer bis gestern. In früheren Monaten fehlt deshalb alles Gestempelte danach.
- **Behebung** Beide Seiten laden bis zum späteren von Monatsende und heute. Die Stempelzeiten kommen dabei seitenweise
  (`alle`): Seit dem ersten Eintrag sind es nach zwei bis vier Jahren mehr als 1000, und mehr gibt Supabase je Abfrage
  nicht heraus. Test in `src/lib/mitarbeiter.test.ts`.
- **Muster** Zwei Werte werden verrechnet, sind aber für verschiedene Zeiträume geladen.
- **Weitere Stellen** mitbehoben: „Saldo Monat“ zählte das Soll ab Monatsbeginn, auch wenn erst später gestempelt wurde
  (−170:00 h für einen Monat ohne Zeiterfassung), jetzt ab dem ersten Eintrag wie der Gesamtsaldo.
  Geprüft, dort laden und rechnen beide Seiten über denselben Zeitraum: `monatszeiten`,
  `urlaubKonten`, Übersicht (Auslastung heute) und die Service-Erinnerung im Takt.

### 2026-12-22 · Kundenkonto legte leere Kunden in der Kartei an

- **Stand** behoben
- **Wo** `kontoVerknuepfen` (`src/lib/konto/sitzung.ts`), Anmeldung unter `/konto`.
- **Was man sah** (vom Betreiber gemeldet) In der Kundenkartei standen Kunden ohne Namen, nur mit E-Mail.
- **Ursache** Die Kundenzeile entstand schon mit dem Code. Die Seite „Bitte ergänzen Sie Ihre Angaben“ danach ließ sich
  einfach verlassen, und die Anschrift war dort keine Pflicht.
- **Behebung** Neue Kunden kommen nach dem Code auf `/konto/anlegen` (Vorname, Nachname, Anschrift Pflicht, Telefon
  freiwillig); erst `kontoAnlegen` schreibt die Zeile. Vorher führt jede Seite des Kontos dorthin zurück. Leere Konten
  von früher werden bei der nächsten Anmeldung ebenso gefragt und ergänzt.
- **Muster** Ein Datensatz wird angelegt, bevor die Pflichtangaben da sind, in der Hoffnung, dass sie nachkommen.
- **Weitere Stellen** Terminanfrage, Bewerbung und Kundenbildschirm legen erst mit dem fertigen Formular an.

### 2026-12-22 · Nach dem Hochladen des Fahrzeugscheins stand „Dieser Link ist nicht mehr gültig“

- **Stand** behoben
- **Wo** `/fahrzeugschein/<token>`, Aktion `scheinPerLink` (`src/lib/aktionen/fahrzeugschein.ts`).
- **Was man sah** (vom Betreiber gemeldet) Der Kunde schickte den Schein ab und bekam keine Bestätigung, sondern die
  Meldung für verbrauchte Links. Angekommen war der Schein trotzdem.
- **Ursache** Das Ablegen löscht den Token, `revalidatePath` lässt die Seite in derselben Antwort neu rechnen: Sie findet
  das Fahrzeug nicht mehr und ersetzt das Formular samt seiner Meldung. Hatte das Büro die Angaben inzwischen selbst
  eingetragen, hieß es außerdem fälschlich „Die Datei ist nicht angekommen“.
- **Behebung** Nach dem Absenden geht es auf `/fahrzeugschein/danke`; sind die Angaben schon da, sagt die Seite das.
- **Muster** Eine Aktion macht die Bedingung ungültig, unter der die Seite ihr Formular zeigt (Token gelöscht, Stand
  geändert), und die Bestätigung steht nur im Formular.
- **Weitere Stellen** geprüft: Terminseite, Kostenvoranschlag, Anzahlung und Zusatzarbeiten zeigen nach der Antwort
  selbst den neuen Stand, dort geht nichts verloren.

### 2026-12-22 · Auswahlfelder springen nach dem Speichern auf den alten Wert

- **Stand** behoben
- **Wo** alle `<select defaultValue>` in Formularen der Verwaltung, zentral `Auswahl` (`src/components/admin/ui.tsx`).
- **Was man sah** Kraftstoff „Diesel“ gewählt und gespeichert: In der Datenbank stand es richtig, das Feld zeigte
  wieder „nicht angegeben“. Wer dann noch einmal speicherte, löschte die Angabe.
- **Ursache** React setzt ein `<form action>` nach der Aktion auf die Startwerte zurück. Bei `input` und `textarea`
  zieht es den Startwert mit, bei `select` bleibt der vom ersten Anzeigen.
- **Behebung** `AuswahlFeld` (`src/components/auswahl-feld.tsx`) zieht den Startwert der Optionen selbst nach.
- **Muster** `<select … defaultValue={gespeicherterWert}>` in einem `<form action>`/`Formular`, das offen bleibt.
- **Weitere Stellen** umgestellt: Termin-Mitarbeiter, Mailfarbe, Störungen, Finanzfelder, Geräte am Vertrag. Nicht
  betroffen: Filter (`method="get"`) und Felder mit festem Startwert (Prüfergebnis, Ausgabe in der App).

### 2026-12-22 · Fahrzeugdaten: TSN abgeschnitten, Halter von einer alten Seite überschreibbar

- **Stand** behoben
- **Wo** `fahrzeugSpeichern` (`src/lib/aktionen/kunden.ts`), Abschnitt „Fahrzeugdaten“ der Fahrzeugakte.
- **Was man sah** Eine TSN mit Prüfziffer (bis 10 Stellen) wurde auf 8 gekürzt. In der Fahrzeugakte fehlte der
  Abschnitt ganz, solange nichts eingetragen war, also genau dann, wenn man etwas nachtragen will.
- **Ursache** Das Feld erlaubt 10 Zeichen, die Aktion schnitt bei 8 ab. Beim Ändern schrieb sie außerdem den Kunden
  mit, von dessen Seite das Formular kam; hatte das Auto inzwischen den Halter gewechselt, wäre es zurückgewandert.
- **Behebung** 10 Zeichen, Großschreibung wie bei der Annahme; `kunde_id` nur noch beim Anlegen; Abschnitt immer da.
- **Muster** `maxLength` im Formular und `text(fd, …, max)` in der Aktion passen nicht zusammen; Zuordnungen, die ein
  Änderungsformular ungefragt mitschreibt; `liste.length ? <Abschnitt> : null` um etwas, das man ausfüllen soll.
- **Weitere Stellen** HSN (4 im Formular, 8 in der Aktion) und FIN (17 und 20) schneiden nichts ab, bleibt so.

### 2026-12-22 · PDFs: Der Buchstabe „O“ fehlt, aus „OF-AB 123“ wird „F-AB 123“

- **Stand** behoben
- **Wo** alle PDFs (`src/lib/rechnung/pdf.tsx`, `ablauf/pdf.tsx`, `geraete/pdf.tsx`, `fahrzeugakte/pdf.tsx`), jetzt
  gemeinsam `src/lib/pdf-schrift.ts`.
- **Was man sah** Auf einem Werkstattauftrag stand das Kennzeichen „F-AB 123“ statt „OF-AB 123“ und „rt, Datum“. Mal
  ja, mal nein: Es hing davon ab, was der Server vorher gedruckt hatte. Schon verschickte Belege können betroffen
  sein; die gespeicherten Daten und die eingebettete ZUGFeRD-XML waren immer richtig.
- **Ursache** fontkit merkt sich jedes Zeichen beim ersten Laden. „Ö“ besteht aus „O“ und Punkten. Kam „Öl…“ vor dem
  ersten „O“, wurde das „O“ nur als Baustein geladen, ohne Buchstaben dazu, und blieb so im Speicher. react-pdf lässt
  Zeichen ohne Buchstaben weg, in diesem und jedem weiteren PDF bis zum Neustart.
- **Behebung** `pdfPuffer` lädt einmal vorab alle einfachen Zeichen in beiden Schnitten; Test `pdf-schrift.test.ts`.
- **Muster** `renderToBuffer` oder `Font.register` direkt benutzt; allgemein: geteilter Zwischenspeicher einer
  Bibliothek, dessen Inhalt von der Reihenfolge der Aufrufe abhängt.
- **Weitere Stellen** Alle vier PDF-Dateien umgestellt, kein direkter Aufruf mehr in `src`.

### 2026-12-22 · Suchfunktionen: „column … does not exist“ trotz vorhandener Spalte

- **Stand** behoben, vor der Veröffentlichung gefunden
- **Wo** `src/lib/suche/daten.ts`, `rechnungen/page.tsx`, `auftraege/page.tsx`.
- **Was man sah** Die neue Suche fand keine Kunden und Fahrzeuge, Rechnungen mit Statusfilter und Suche brachen ab.
- **Ursache** Bei `db().rpc("…_suchen")` gibt PostgREST nur die Spalten aus `select` weiter. Wird nach einer anderen
  sortiert oder gefiltert, gibt es sie für die Abfrage nicht. Bei `from(…)` geht das, deshalb fiel es nicht auf.
- **Behebung** Die Spalten stehen mit in `select`.
- **Muster** `rpc(…).select("a, b").order("c")` oder `.eq("c", …)` ohne `c` in der Auswahl.
- **Weitere Stellen** Alle `_suchen`-Aufrufe geprüft; die übrigen wählen `*` oder die Spalte selbst.

### 2026-12-22 · Suche bei Terminen, Werkstattaufträgen und Ablaufplänen findet Älteres nicht

- **Stand** behoben, Migration vom 23.12. vor dem Deployment ausführen
- **Wo** `src/app/admin/(panel)/termine/page.tsx`, `auftraege/page.tsx`, `ablaufplaene/page.tsx`.
- **Was man sah** Sobald eine Ansicht mehr als 200 Termine bzw. 300 Aufträge oder Pläne hatte, blieb die Suche für
  alles dahinter leer. Bei den Terminen versprach das Suchfeld außerdem „Nr.“, durchsuchte sie aber nicht.
- **Ursache** Die Abfrage holte mit `.limit()` nur die ersten Zeilen, gefiltert wurde danach im Code.
- **Behebung** Suche in der Datenbank (`termine_suchen`, `ablaufplaene_suchen` …).
- **Muster** wie im Eintrag „Terminwechsel und abgeschnittene Suchergebnisse“: `.limit(…)` in der Abfrage und
  `.filter(… includes(…))` auf dem Ergebnis.
- **Weitere Stellen** Rechnungen und Kostenvoranschläge haben jetzt dieselbe Suche; die Summe in der Rechnungsliste
  zählt alle Rechnungen der Ansicht statt nur der neuesten 300. Geräte, Partner und Preisliste filtern im Code, laden
  aber alles (kleine Listen), bleibt so.

### 2026-12-22 · Zahlungszuordnung, Rechnungspositionen und DATEV

- **Stand** im Code behoben, beide Migrationen vom 22.12. vor dem Deployment ausführen.
- **Wo** Zahlung, Eingangsrechnungen und Geräteexport.
- **Was man sah** Eine Anzahlung konnte als Vollzahlung erscheinen. Positionen konnten nach einem Abbruch fehlen. Getrennte Konten ergaben Centdifferenzen.
- **Ursache** Die letzte Auswahl überschrieb frühere Sitzungen. Einzelne Schreibvorgänge und Rundungen hatten unterschiedliche Grenzen.
- **Behebung** Sitzung und Betrag prüfen, Zahlung unter Zeilensperre buchen, weitere Zahlung erstatten. Beleg samt Geräten in einer Transaktion speichern und Steuer je Satz kumuliert verteilen.
- **Muster** Fachlich zusammengehörige Schritte gemeinsam abschließen und Wiederholungen testen.
- **Weitere Stellen** DATEV liest alle Seiten und bricht bei fehlgeschlagenem Download eines hinterlegten Belegs ab.

### 2026-12-22 · Versand und Löschungen bei Dienstfehlern

- **Stand** im Code behoben.
- **Wo** Automatik, Terminmails, Fahrzeugscheine.
- **Was man sah** Ausgefallene Exporte und Erinnerungen galten als erledigt. Verweise auf Dateien gingen trotz Speicherfehler verloren.
- **Ursache** Markierung vor Erfolg und ungeprüfte Fehler im Rückgabewert.
- **Behebung** Reservierung mit Ablauf und Versandbestätigung, Pfad erst nach Löschbestätigung entfernen.
- **Muster** Wiederanlauf nach Fehlern oder Prozessabbruch vorsehen.
- **Weitere Stellen** Bewertungsbitten, Saison, HU, Inspektion, Bewerbungen und ersetzte Dokumente.

### 2026-12-22 · Terminwechsel und abgeschnittene Suchergebnisse

- **Stand** im Code behoben.
- **Wo** Terminwahl, Verwaltung, Altbestand.
- **Was man sah** Pausen verfälschten das Arbeitsende. Die Suche fand Datensätze jenseits der ersten Seite nicht.
- **Ursache** Neuberechnung ohne Pausen und Filterung nach dem Zeilenlimit.
- **Behebung** Eigenen Termin ausnehmen, geprüften Zeitraum übernehmen, Suche und Summen vor der Seitenauswahl berechnen.
- **Muster** Für Anzeige und Speicherung dieselbe Datenbasis verwenden.
- **Weitere Stellen** Gegenvorschläge, Mitarbeiterpausen, Rechnungslisten, Einlagerungen und Exporte. Der Typcheck erzeugt die Next-Typen auch im frischen Checkout.

### 2026-12-21 · README: drei Migrationen fehlten in der Einrichtungsliste

- **Stand:** behoben
- **Wo:** `README.md`, Abschnitt Einrichtung → Supabase
- **Was man sah:** (bei der Durchsicht nach Verbesserungen) u. a. `20261219100000_kundenkonto.sql` und
  `20261220100000_widerruf.sql` lagen im Ordner, standen aber nicht in der Liste, die der Betreiber nacheinander
  ausführt. Wer nach der README einrichtet, lässt sie aus; Kundenkonto, HU-Monat am Fahrzeug und das Festhalten von
  Widerrufen fehlen dann.
- **Ursache:** Neue Migrationen wurden mit dem Code eingecheckt, die Liste in der README nicht mitgezogen.
- **Behebung:** Beide mit Zweck und Folgen ohne sie in die Liste aufgenommen.
- **Muster:** Eine neue Datei in `supabase/migrations/` ohne Zeile in der README. Prüfen: `ls supabase/migrations`
  gegen die Liste.
- **Weitere Stellen:** alle übrigen Migrationen verglichen (die Mail-Migrationen stehen unter Resend): Auch
  `20261121170000_firmendaten_rechnung.sql` fehlte, mitbehoben. Jetzt vollständig.

### 2026-12-20 · Website: keine Widerrufsfunktion („Vertrag widerrufen“, § 356a BGB)

- **Stand:** behoben; offen ist nur der Wortlaut des neuen Satzes in der Musterbelehrung (siehe Behebung)
- **Wo:** neue Seite `src/app/(site)/vertrag-widerrufen/`, `src/lib/widerruf.ts`, `src/lib/widerruf-regeln.ts`,
  `src/components/site/widerruf-formular.tsx`, Fuß der Website, `/t`, `/k`, `/z`, Konto → Mehr, Migration
  `20261220100000_widerruf.sql`
- **Was man sah:** (Prüfung aus Sicht eines Abmahnanwalts) Seit 19.06.2026 muss es bei Verträgen, die über eine
  Online-Oberfläche geschlossen werden, eine gut sichtbare Funktion „Vertrag widerrufen“ geben, mit Name, Vertrag und
  E-Mail, Bestätigungsschritt „Widerruf bestätigen“ und sofortiger Eingangsbestätigung mit Datum und Uhrzeit. Die
  Website hatte nur die Belehrung; widerrufen ging nur per Mail oder Brief. Fehlt die Funktion, ist das abmahnfähig.
- **Ursache:** Die Online-Beauftragung (Terminlink, KV-Link, Anzahlung) entstand vor der Gesetzesänderung, und die
  Rechtstexte wurden danach nicht mehr gegen neue Pflichten geprüft.
- **Behebung:** Seite `/vertrag-widerrufen` (Fuß jeder Seite, vorausgefüllt am Termin, am KV, an der Zahlung und in der
  Zahlungsbestätigung). `widerrufErklaeren` hält den Widerruf in `widerrufe` fest, schickt sofort die
  Eingangsbestätigung (Mailtext `widerruf_eingang`, Inhalt und Zeitpunkt setzt der Code), sagt einen noch nicht
  begonnenen Termin ab (`stornieren` mit `widerruf: true`, ohne Stornofrist), erstattet in der Frist Gezahltes
  (`nachWiderruf`) und meldet es dem Büro (`intern_widerruf`, Push, Ereignis `widerruf.eingegangen`). Ohne Tabelle
  bleibt die Mail der Beleg. Belehrung (`widerrufAbschnitte`) nennt die Funktion; der Satz ist aus dem neuen
  Gestaltungshinweis 3 sinngemäß übernommen, weil die amtliche Fassung (Anlage 1 zu Art. 246a EGBGB, BGBl. 2026 I
  Nr. 28) beim Bau nicht abrufbar war: **mit dem amtlichen Wortlaut abgleichen.**
- **Muster:** Ein neuer Weg, über den ein Kunde online zahlungspflichtig beauftragt oder bezahlt, ohne Link auf
  `/vertrag-widerrufen` mit Vorausfüllung; Rechtstexte, die einmal geschrieben und bei Gesetzesänderungen nicht
  nachgezogen werden.
- **Weitere Stellen:** Terminlink (`auftrag-erteilen`), KV-Link (`kv-antwort`) und Bezahlseite verlinken jetzt.
  Unterschrift am Kundenbildschirm ist kein Fernabsatz, dort bewusst ohne. Eine Liste der Widerrufe in der Verwaltung
  gibt es nicht (Büro erfährt es über Mail, Push und Verlauf am Termin); `systemcheck()` prüft die Tabelle nicht.

### 2026-12-20 · Anzahlung: Widerrufsfrist übergangen, bei voller Vorauszahlung alles einbehalten

- **Stand:** behoben
- **Wo:** `src/lib/zahlung/regeln.ts`, `src/lib/zahlung/daten.ts`, `src/app/(site)/z/[token]/`,
  `src/components/site/bezahlen.tsx`, AGB § 10, Mailtexte `termin_anzahlung`, `zahlung_eingang`
- **Was man sah:**
  - Wer online anzahlt, schließt einen Fernabsatzvertrag und kann 14 Tage widerrufen. Sagte der Kunde in dieser Frist
    kurzfristig ab, behielt der Takt die Anzahlung trotzdem als Ausfallgebühr.
  - Bei „Gleich alles“ wurde bei später Absage oder Nichterscheinen der ganze Festpreis einbehalten. AGB § 10 und
    § 309 Nr. 5 BGB erlauben höchstens die Pauschale (die Anzahlung), mit Nachweis eines geringeren Schadens.
  - Die volle Vorauszahlung lief ohne ausdrückliches Verlangen, vor Ablauf der Frist zu beginnen (§ 356 Abs. 4 BGB),
    und nach der Zahlung kam keine Bestätigung mit Belehrung (§ 312f Abs. 2 BGB).
- **Ursache:** Die Ausfallregel rechnete nur „Stunden vor dem Termin“ und kannte weder den Zeitpunkt der Zahlung noch
  die Zahlungsart. Die Bezahlseite galt als Zahlweg, nicht als Ort des Vertragsschlusses.
- **Behebung:** `widerrufsfristLaeuft` und `erstattungBeiAbsage(…, bezahltAm)`: in der Frist immer erstatten.
  `ausfallAufteilen`: einbehalten höchstens die Anzahlung, der Rest geht per Teilerstattung zurück (`betrag_cent` heißt
  danach „liegt noch bei uns“). Häkchen „vorab“ bei voller Zahlung (Pflicht, im Verlauf vermerkt), Bestätigungsmail
  `zahlung_eingang` mit AGB, Belehrung und Link zur Widerrufsfunktion. Texte auf `/z`, in AGB § 10 und in der
  Anzahlungsmail entsprechend.
- **Muster:** Gebühren oder Einbehalte, die nur auf den Termin schauen und nicht darauf, wann der Vertrag online
  geschlossen wurde; „alles behalten“, wo die Regel einen Höchstbetrag nennt; `zahlungen.betrag_cent` als „gezahlt“
  lesen.
- **Weitere Stellen:** `nachNichtErschienen` nutzt dasselbe `einbehalten` (mitbehoben). Verrechnet wird beim
  Rechnungsentwurf nur Stand `bezahlt`, der geänderte Sinn von `betrag_cent` bei `einbehalten` trifft dort nichts.
  Sonst behält kein Ablauf Geld ein.

### 2026-12-20 · Bewertungen ohne Hinweis zur Echtheitsprüfung, volle Namen, Zahl ohne Stand

- **Stand:** behoben
- **Wo:** `src/app/(site)/page.tsx`, `src/lib/inhalte.ts`, `src/lib/format.ts` (`kurzName`), Einstellungen → Firma
  (`googleStand`)
- **Was man sah:** Die Startseite zeigte ausgewählte Bewertungen mit vollem Namen und „4,9 bei 120 Bewertungen“, ohne
  zu sagen, ob und wie geprüft wird, dass sie von echten Kunden stammen (§ 5b Abs. 3 UWG), und ohne Stand der Zahl.
- **Ursache:** Bewertungen wurden als Gestaltungselement gebaut, nicht als Verbraucherinformation.
- **Behebung:** Hinweis unter den Bewertungen (Quelle, ausgewählt, Namen gekürzt, keine Prüfung, Link zur Quelle),
  Namen über `kurzName` („Ruan S.“), Stand der Google-Zahl setzt `firmaSpeichern` selbst, sobald Note oder Anzahl
  geändert werden.
- **Muster:** Bewertungen, Sterne oder Kundenzitate auf der Website ohne Hinweis, ob sie geprüft sind; Zahlen von
  fremden Plattformen ohne Stand; volle Namen Dritter.
- **Weitere Stellen:** Bewertungen stehen nur auf der Startseite (gesucht in `(site)` und `components/site`).

### 2026-12-20 · Impressum: berufsrechtliche Angaben fehlten, Berufsbezeichnung umgangssprachlich

- **Stand:** behoben (Datenbankwert über die Migration `widerruf`, nur wenn noch „Kfz-Meister“ eingetragen ist)
- **Wo:** `src/app/(site)/impressum/page.tsx`, `src/lib/einstellungen.ts`, Einstellungen → Firma
- **Was man sah:** Für einen zulassungspflichtigen Handwerksbetrieb verlangt § 5 Abs. 1 Nr. 5 DDG die gesetzliche
  Berufsbezeichnung, den Staat der Verleihung und die berufsrechtlichen Regelungen mit Fundstelle. Das Impressum nannte
  „Kfz-Meister“ mit Staat und Kammer, aber keine berufsrechtlichen Regelungen.
- **Ursache:** Der Vorgabewert war die Alltagsbezeichnung; der Abschnitt zu den Regelungen fehlte ganz.
- **Behebung:** Vorgabe „Kraftfahrzeugtechnikermeister“, Feld in den Einstellungen als „Gesetzliche
  Berufsbezeichnung“ beschriftet, Impressum mit der Handwerksordnung und Link darauf.
- **Muster:** Pflichtangaben, deren Inhalt aus freien Einstellungsfeldern kommt, ohne dass das Feld sagt, was rechtlich
  hineingehört.
- **Weitere Stellen:** Dieselbe Angabe steht im Fuß des Rechnungs-PDFs und in der automatischen Mailsignatur; dort passt
  die gesetzliche Bezeichnung ebenso.

### 2026-12-20 · AGB: Klauseln, die einer Inhaltskontrolle nicht standhalten

- **Stand:** behoben in den Standardtexten; selbst eingetragene AGB in den Einstellungen bleiben unberührt
- **Wo:** `src/lib/rechtstexte-standard.ts` (AGB, Stand Dezember 2026)
- **Was man sah:**
  - § 1 Abs. 3: AGB sollten auch für künftige Verträge gelten, ohne erneute Einbeziehung (gegenüber Verbrauchern
    unwirksam).
  - § 4 Abs. 3: Abschläge ohne Bezug auf schon erbrachte Leistung (§ 632a BGB).
  - § 4 Abs. 4: der „Festpreis“ durfte sich erhöhen.
  - § 5 Abs. 3: Altteile gingen ohne Wahl ins Eigentum der Werkstatt.
  - § 6 Abs. 1: verbindliche Fertigstellungstermine nur schriftlich (Schriftformklausel).
  - § 10: kostenlose Absage auch bei geleisteter Anzahlung zugesagt, Ausfallpauschale ohne Widerrufsrecht, ohne
    Obergrenze und ohne Nachweis geringeren Schadens.
- **Ursache:** Die AGB folgten einer Vorlage für Geschäftskunden und wurden mit der Online-Beauftragung nicht
  angepasst.
- **Behebung:** Klauseln umformuliert (Unternehmer-Beschränkung, Abschlag nach erbrachter Leistung, Festpreis bindend
  und Mehrarbeit nur nach Zustimmung, Altteile auf Wunsch, Termine bindend nur bei Vereinbarung, § 10 mit
  Widerrufsrecht und Obergrenze).
- **Muster:** „Festpreis“ und „kann sich erhöhen“ im selben Text; Schriftform für Zusagen; Pauschalen ohne Obergrenze
  und ohne Gegenbeweis; Regeln für künftige Verträge.
- **Weitere Stellen:** `buchung.mehrkostenHinweis` (Preistafel, Buchung, Bestätigung, Zahlungslink) sagte dasselbe wie
  § 4 Abs. 4 alt; neue Vorgabe und Migration für unveränderte Werte. Teilnahmebedingungen und Datenschutz enthalten
  keine solchen Klauseln.

### 2026-12-20 · Werbeaussagen: „Festpreise“ und „Radwechsel ab 40 €“ fest in den Metadaten

- **Stand:** behoben
- **Wo:** `src/app/layout.tsx` (Beschreibung für Suchmaschinen und Vorschauen)
- **Was man sah:** Die Seitenbeschreibung warb mit „Reparatur zu Festpreisen“ (Reparaturen sind nach Aufwand) und mit
  einem Preis, der unabhängig von der Preisliste fest im Code stand und bei einer Preisänderung irreführend wird.
- **Ursache:** Text für Suchmaschinen einmal geschrieben und nie an die Preisliste gebunden.
- **Behebung:** Beschreibung ohne Preis und ohne „Festpreis“.
- **Muster:** Preise oder Zusagen als fester Text außerhalb der Preisliste (Metadaten, Bildtexte, Mailtexte).
- **Weitere Stellen:** Keine weiteren festen Preise in `src` gefunden (Suche nach „ab … €“); Mailtexte nehmen Preise
  aus Platzhaltern.

### 2026-12-20 · Datenschutz: Zweck zu eng beschrieben, Fahrzeugschein mit Halterdaten, Angaben zu Supabase

- **Stand:** behoben
- **Wo:** `src/components/site/buchung.tsx`, `src/components/site/schein-upload.tsx`, Datenschutz in
  `src/lib/rechtstexte-standard.ts`, Hinweis in `src/app/admin/(panel)/angebote/[id]/page.tsx`
- **Was man sah:**
  - Unter der Terminanfrage stand „nur für diesen Termin, den Auftrag und die Rechnung“, die Angaben landen aber
    in der Kundenkartei.
  - Für eine Reservierung wurde ein Fahrzeugschein mit Name und Anschrift des Halters verlangt, mehr als nötig.
  - Zu Supabase fehlten Speicherort und Drittlandübermittlung.
  - Durchgestrichene Angebotspreise erfüllen § 11 PAngV nur bei Dienstleistungen, die Verwaltung sagte das nicht.
- **Ursache:** Texte beschrieben den gedachten Ablauf, nicht den tatsächlichen.
- **Behebung:** Satz unter der Anfrage nennt Kundenverwaltung und Einwilligung für Werbung; Hinweis, dass Halterdaten
  abgedeckt werden dürfen (auch in der Datenschutzerklärung); Supabase mit Rechenzentrum in Irland und
  Standardvertragsklauseln; Abschnitt „Widerruf über die Website“; Hinweis beim Angebot, dass es nur für Leistungen
  gilt.
- **Muster:** Zusagen in Formularhinweisen („nur für …“), die enger sind als das, was der Code tut; Pflichtuploads ohne
  Hinweis auf schwärzbare Felder.
- **Weitere Stellen:** Andere Formularhinweise auf der Website (Kontakt, Konto, Karriere) sagen keinen engeren Zweck
  zu. Streichpreise gibt es nur in `angebot.tsx` und `preistafel.tsx`, beide aus Angeboten.

### 2026-12-20 · Kundenkonto: Fahrzeugangaben ließen sich nicht ändern, Erstzulassung konnte die Seite umwerfen

- **Stand:** behoben
- **Wo:** `src/app/(site)/konto/(bereich)/fahrzeuge/page.tsx`, `src/components/site/konto-aktionen.tsx`,
  `src/lib/aktionen/konto.ts`
- **Was man sah:**
  - (vom Betreiber gemeldet) Unter Fahrzeuge stand nur das Kennzeichen und der Hinweis auf den Fahrzeugschein.
    Marke, Modell, HU oder Kilometer konnte der Kunde nicht eintragen oder korrigieren, nur „Rufen Sie uns an“.
  - (beim Durchsehen) Eine Erstzulassung wie „05/2019“ oder „03.05.2019“ (so trägt das Büro sie ein) ging durch
    `datum()`; `new Date("05/2019")` ist ungültig und `Intl.DateTimeFormat.format` wirft dann einen `RangeError`.
- **Ursache:** Die Seite war nur zum Ansehen gebaut; es gab keine Aktion zum Ändern. Die Erstzulassung ist Freitext,
  die Anzeige behandelte sie wie ein ISO-Datum.
- **Behebung:** „Angaben ändern“ an jedem Fahrzeug (`FahrzeugAngaben`, Aktion `kontoFahrzeugSpeichern`): Kennzeichen,
  Marke, Modell, Erstzulassung, nächste HU, Reifengröße, Kilometerstand. FIN, HSN, TSN und Motor bleiben beim Büro.
  Ein Kennzeichen eines anderen Kunden wird abgelehnt (wie beim Anlegen), Ereignis `fahrzeug.geaendert`. Die
  Erstzulassung wird nur als ISO-Datum umformatiert, sonst so gezeigt, wie sie eingetragen ist.
- **Muster:** Freitextspalten (`text`) durch `datum()` oder ähnliche Formatierer schicken; Kundenseiten, die Daten nur zeigen,
  obwohl der Kunde sie selbst am besten kennt.
- **Weitere Stellen:** Sonst geht keine Erstzulassung oder HU durch `datum()` (Team-App zeigt sie roh, HU über
  `huText`).

### 2026-12-20 · Kundenkonto: vergangene Termine standen unter „Kommend“ und ließen sich verschieben

- **Stand:** behoben
- **Wo:** `src/app/(site)/konto/(bereich)/termine/page.tsx`, Übersicht `/konto`
- **Was man sah:** Ein bestätigter Termin von vorgestern (Auto noch in der Werkstatt) stand als kommend da.
- **Ursache:** „Kommend“ hieß nur Stand `angefragt`/`bestaetigt`/`ungeplant`, ohne Blick aufs Datum. Bestätigte
  Termine bleiben in diesem Stand, bis die Werkstatt sie erledigt.
- **Behebung:** `kommt()`, `aenderbar()` und `terminStand()` in `src/lib/konto/regeln.ts` (getestet): kommend nur
  ab heute (Berlin), vergangen und bestätigt heißt „In Arbeit“, vergangen und angefragt „Nicht bestätigt“.
- **Muster:** Listen „kommend“ oder „offen“ nur nach Stand, nicht nach Datum.
- **Weitere Stellen:** Die Listen in der Verwaltung (`auftraege`, Kundenakte, Mitarbeiter) zeigen Offenes absichtlich
  auch rückwirkend; die Team-Abwesenheit filtert schon nach Datum.

### 2026-12-20 · Kundenkonto am Handy: Reiter abgeschnitten, Knöpfe umgebrochen, zwei feste Leisten übereinander

- **Stand:** behoben
- **Wo:** `src/components/site/konto-nav.tsx`, `konto-aktionen.tsx`, `mobil-leiste.tsx`, `stufen.tsx`, Kontoseiten
- **Was man sah:**
  - Die sieben Reiter liefen am Telefon über den Rand.
  - „Absagen“ rutschte allein in die nächste Zeile, und das offene Verschieben stand neben dem Absagen-Knopf.
  - Die „Termin anfragen“-Leiste der Website lag im Konto unten über dem Inhalt.
  - Die Stufenliste brach unschön um („ab 1 Besuchen“).
  - Bei Prämien stand nur „noch nicht genug Punkte“, ohne Zahl.
  - Trennstriche (`border-t`) auf Fahrzeug- und Datenseite, fest verdrahtetes Weiß bei den Zeit-Knöpfen.
  - Ein nackter Abmelden-Knopf in einem schlichten Formular.
- **Ursache:** Die Seiten waren für den Rechner gebaut und am Telefon nie angesehen worden.
- **Behebung:**
  - Am Telefon eine Leiste unten (Übersicht, Termine, Autos, Prämien, Mehr) und die neue Seite `/konto/mehr`.
  - Die Website-Leiste ist im Konto aus.
  - An einem kommenden Termin nur zwei Knöpfe, der Termin selbst ist der Link zum Ansehen.
  - Flächen statt Strichen, fehlende Punkte als Zahl, `Absenden` für Abmelden.
- **Muster:** Mehr als zwei Knöpfe in einer `.knopfreihe` am Telefon; Reiterleisten mit mehr als vier Einträgen.
- **Weitere Stellen:** Termin- und KV-Seite (`/t`, `/k`) haben höchstens zwei Knöpfe je Reihe, dort passt es.

### 2026-12-19 · Kundenkonto: Code aus der Mail hatte 8 Stellen, die Seite wollte 6

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/konto.ts` (`codePruefen`), `src/components/site/konto-anmeldung.tsx`
- **Was man sah:** Die Mail brachte einen achtstelligen Code, die Anmeldung lehnte ihn ab („sechsstelligen Code“).
- **Ursache:** Die Länge des Codes stellt Supabase ein (hier 8), der Code prüfte fest auf 6 Ziffern, und das Feld
  nahm höchstens 7 Zeichen.
- **Behebung:** 6 bis 10 Ziffern (was Supabase erlaubt), Feld bis 14 Zeichen (Leerzeichen beim Einfügen).
- **Muster:** Annahmen über Werte, die ein Dienst in seinen Einstellungen festlegt, fest im Code.
- **Weitere Stellen:** Prämiencodes erzeugt der Code selbst (`treue/daten.ts`), dort passt die feste Länge.

### 2026-12-19 · Kundenkonto: mit einer Teamadresse kam kein Code und keine Erklärung

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/konto.ts` (`codeAnfordern`)
- **Was man sah:** Adresse eingegeben, die Seite meldete den Code als gesendet, es kam aber keine Mail. Laut
  Auth-Log gab es die Adresse schon als Konto.
- **Ursache:** Mitarbeiterkonten bekommen absichtlich keinen Code, und die Antwort ist absichtlich dieselbe wie
  bei Kunden (sonst ließe sich herausfinden, welche Adressen zum Team gehören). Dabei ging aber gar keine Mail raus.
- **Behebung:** Die Antwort bleibt gleich, die Adresse bekommt aber eine Mail ohne Code mit dem Weg zur Anmeldung
  mit Passwort (Mailtext `konto_mitarbeiter`).
- **Muster:** Ein Zweig, der zum Schutz vor Ausforschen „Erfolg“ meldet, aber nichts verschickt.
- **Weitere Stellen:** „Passwort vergessen“ schickt bei unbekannter Adresse auch nichts; das ist dort richtig,
  weil es kein Konto gibt, dem man etwas erklären könnte.

### 2026-12-19 · Fehlerprotokoll: „Failed to find Server Action“ auf der Startseite kam immer wieder

- **Stand:** behoben
- **Wo:** `src/instrumentation.ts`, `src/lib/fehler.ts` (`fremdeAnfrage`)
- **Was man sah:** Unter Einstellungen → Fehler stand „Seite /(site)/page (POST /index)“ mit „Failed to find
  Server Action“, nach „Erledigt“ bald wieder.
- **Ursache:** Die Startseite hat kein Formular. Ein POST mit Action-Kennung dorthin kommt von einem Scanner oder
  einem Formular aus einer älteren Fassung, abgeschickt bevor das Skript geladen war. Next.js wirft dann, und
  `onRequestError` trug jede solche Anfrage als Systemfehler ein.
- **Behebung:** `fremdeAnfrage()` erkennt die beiden Meldungen von Next.js (unbekannte Action, Kennung im falschen
  Format); `onRequestError` schreibt sie nur noch als Warnung ins Server-Log. Echte Nutzer mit alter Seite lädt
  Next.js selbst neu (Fetch-Action mit 404).
- **Muster:** Meldungen, die von außen ausgelöst werden und nichts mit dem Code zu tun haben, als Systemfehler
  ins Fehlerprotokoll. Neue Filter dort in `fremdeAnfrage`, nie mit leerem `catch`.
- **Weitere Stellen:** sonst keine Meldungen dieser Art im Protokoll.

### 2026-12-19 · Team-App: „Anfangen“ ohne erteilten Auftrag sah aus wie ein Fehler

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/team.ts` (`auftragStatus`), `src/lib/forms.ts`, `src/components/admin/formular.tsx`
- **Was man sah:** In der Nutzungsdatei dreimal „Anfangen“ mit Ergebnis „fehler“ und roter Meldung „In Arbeit.
  Achtung: …“, obwohl der Auftrag angefangen war und die Uhr lief.
- **Ursache:** Die Aktion gab für „geklappt, aber Achtung“ `status: "fehler"` zurück, damit die Meldung auffällt.
- **Behebung:** `Ergebnis.warnung`: `status: "ok"` mit gelber Meldung (`text-warnung`).
- **Muster:** `return { status: "fehler", … }` am Ende einer Aktion, nachdem schon gespeichert wurde.
- **Weitere Stellen:** `src/lib/aktionen` nach „Achtung“ in Fehlermeldungen durchsucht: keine weitere.

### 2026-12-19 · Büro: volle Werkstatt beim Eintragen mit Kundensatz „inzwischen vergeben … wählen Sie“

- **Stand:** behoben
- **Wo:** `src/lib/termine.ts` (`terminEintragen`)
- **Was man sah:** In der Werkstatt-App beim Eintragen „Dieser Termin ist inzwischen vergeben. Bitte wählen Sie
  eine andere Uhrzeit.“, danach wurde abgebrochen. Dass „trotzdem eintragen“ hilft, stand nirgends.
- **Ursache:** `dbFehler(error)` ohne `intern`: Die Übersetzung für die Website griff auch für das Büro.
- **Behebung:** `SLOT_BELEGT` und `PERSON_BELEGT` beim Eintragen in Sätze fürs Büro mit Hinweis auf „trotzdem
  eintragen“.
- **Muster:** `dbFehler(error)` in einem Weg, den nur Benutzer aufrufen.
- **Weitere Stellen:** übrige Aufrufe in `termine.ts` geprüft: Website-Anfragen (richtig ohne `intern`), Löschen
  (kein Platzfehler möglich), Bestätigen und Umplanen schon mit `intern`.

### 2026-12-19 · App-Nutzung: Messfehler bei toten Klicks, Ladezeiten und Suchfeldern

- **Stand:** behoben
- **Wo:** `src/components/nutzung-erfassen.tsx`, `src/lib/nutzung/auswertung.ts`, `src/lib/nutzung/regeln.ts`
- **Was man sah:** Nutzungsdatei vom 19.12.: zwei tote Klicks „input in Positionen“ in der Rechnung, App-Starts
  von 33 und 35 Minuten (p90 der Starts 21 s), „Neue Rechnung“ zu 100 % begonnen und nicht abgeschickt.
- **Ursache:** Doppelt in ein Textfeld tippen markiert ein Wort, zählte aber als „reagiert nicht“. Das iPhone hält
  die Web-App im Hintergrund an; Beobachter und Timer feuern erst beim Zurückkehren, die Zeit bis dahin stand als
  Ladezeit da (auch beim Öffnen im Hintergrund). Das Suchfeld „Kunde suchen“ steht in keinem Formular und galt
  trotzdem als angefangenes Formular; die Kundenwahl legt den Entwurf ohne Formular an (`belegAnlegen`, siehe
  Eintrag vom 13.12.).
- **Behebung:** tote Klicks nicht in Textfeldern (`TEXTFELD`); Ladezeit über `LADEN_HOECHSTENS_MS` gilt als nicht
  fertig, im Hintergrund geöffnete erste Seiten ohne Ladezeit; nur Eingaben mit `formular: true` zählen als
  begonnen. Der Bericht lässt dieselben Fälle in älteren Daten weg.
- **Muster:** Messung, die Zeit über `performance.now()` nimmt, ohne zu prüfen, ob die Seite sichtbar war.
- **Weitere Stellen:** Verweildauer zählt schon nur sichtbare Zeit; sonst keine.

### 2026-12-13 · App-Nutzung: Aktionen außerhalb von `sicher()` fehlen, Formular gilt als liegen gelassen

- **Stand:** offen
- **Wo:** `src/lib/aktionen/rechnungen.ts` (`entwurfLoeschen`, `stornoAktion`, `sammelAktion`), weitere unter
  „Weitere Stellen“
- **Was man sah:** In der Nutzungsdatei vom 13.12. (7 Tage) steht „Rechnungsentwurf begonnen, nicht abgeschickt“,
  obwohl „Entwurf löschen“ geklickt wurde und die Rechnungsliste danach mit `durch: formular` kam. „Überweisung
  da“ in der Rechnungsliste hat einen Klick, aber keine Aktion.
- **Ursache:** Nur `sicher()` ruft `aktionErfassen` auf. Server Actions mit `Promise<void>` (Formular mit
  `redirect`) und Aufrufe aus dem Browser ohne Formular laufen an `sicher()` vorbei: Sie fehlen in der Nutzung,
  und ihre Systemfehler landen nicht im Fehlerprotokoll (Fehlerseite statt Eintrag).
- **Behebung:** noch keine. `sicher()` passt bei `Promise<void>` nicht, weil es Fehler in ein `Ergebnis` wandelt,
  das ein schlichtes `<form action>` nicht anzeigt. Gedacht: eine schmale Hülle, die erfasst, Systemfehler meldet
  und die Ausnahme weiterwirft; `versuch()` in `mail.ts` ruft zusätzlich `aktionErfassen` auf.
- **Muster:** `export async function …(…): Promise<void>` oder eine Aktion ohne `sicher(`/`mitFehlertext(` im
  Rumpf in `src/lib/aktionen/*`. Im Bericht: Klick mit `formular: true`, danach `seite` mit `durch: formular`,
  aber keine Zeile `aktion` im selben Aufruf.
- **Weitere Stellen:** gefunden, nicht behoben: `belege.ts` `belegAnlegen` (Rechnung/KV aus Kundenakte und
  „Neue Rechnung“), `kostenvoranschlaege.ts` `kvKopierenAktion`, `kvEntwurfLoeschen`, `auftrag.ts`
  `kvAusTerminAktion`, `kvTerminLoesenAktion`, `termine.ts` `rechnungAusTermin`, `rechnungLoesen`,
  `whatsapp.ts` `whatsappVermerken`, `push.ts` `pushAbmelden`, alle Postfach-Aktionen in `mail.ts` (dort
  `versuch()`: Fehlerprotokoll ja, Nutzung nein). In Ordnung: `termine.ts` über `mitFehlertext`,
  `kundenbildschirm.ts` über eine eigene Hülle um `sicher()`. Bewusst ohne: reine Abfragen beim Tippen
  (`kundenSuchenAktion`, `gemerktLadenAktion`, seit 2026-12-13 `erNummerPruefen`), sie schicken kein Formular ab.

### 2026-12-11 · App-Nutzung: Namen aus aria-label im Klickziel

- **Stand:** behoben
- **Wo:** `src/components/nutzung-erfassen.tsx` (`beschreiben`), `src/components/admin/kalender-tag.tsx`,
  `src/components/mail/schreiben.tsx`, `src/components/admin/kunden-suche.tsx`
- **Was man sah:** Fiel beim Durchsehen der Erfassung auf, noch nicht in einer Datei: Ein Termin im Tagesplan
  hätte als „knopf: # Max Müller, Ölwechsel“ in der Nutzung gestanden, ein Mail-Anhang mit Dateinamen, ein
  Häkchen unter Fähigkeiten mit dem Namen der Person.
- **Ursache:** `aria-label` und `title` galten wie `data-nutzung` als fester Name und hoben die Regel „in Listen
  und bei Links auf Datensätze kein Text“ auf. Barrierefreie Beschriftungen nennen aber gerade in Listen den
  Datensatz („Max Müller anrufen“). Der Server entfernt den Text nur bei Links auf Datensätze, nicht bei Knöpfen.
- **Behebung:** Nur `data-nutzung` ist ein fester Name; `aria-label`/`title` gelten wie der sichtbare Text (in
  Zeilen und bei Datensatz-Links weg). Knöpfe außerhalb von Listen, deren `aria-label` einen Datensatz nennt, haben
  ein `data-nutzung` bekommen. Kennungen in Feldnamen (`zugriff_<uuid>`) werden zu `[id]` (`feldnameBereinigen`).
- **Muster:** `aria-label={`…${name}…`}` oder `title={`…${…}…`}` an einem Knopf, Link oder Schalter, der nicht in
  `li`/`tr` steht. Er braucht `data-nutzung` mit festem Text, sonst steht der Datensatz in der Nutzung.
- **Weitere Stellen:** `kalender-tag.tsx` (Termin, Neuer Termin für Person), `mail/schreiben.tsx` (Empfänger,
  Anhang) mitbehoben; `faehigkeiten.tsx`, `mail-einstellungen.tsx`, `rechnungs-auswahl.tsx` stehen in
  Tabellenzeilen und sind über die Regel geschützt; `schulung-liste.tsx` nennt nur Kategorien und Lektionen
  (kein Personenbezug), bewusst gelassen. Kundenauswahl in `kunden-suche.tsx` hieß nur „knopf (zeile)“ und hat jetzt
  Namen.

### 2026-12-11 · App-Nutzung: Ladezeiten maßen Gerüst und Bedenkzeit, Leerlauf zählte als Verweildauer

- **Stand:** behoben
- **Wo:** `src/components/nutzung-erfassen.tsx`, `src/lib/nutzung/auswertung.ts`, `src/lib/nutzung/regeln.ts`,
  `src/lib/nutzung/daten.ts`
- **Was man sah:** In der ersten Datei (7 Tage) hieß es „Kalender lädt in 16 ms“, aber nach „Termin löschen“
  3,5 s und nach „Termin eintragen“ 5,3 s. Eine offen gelassene Einstellungsseite brachte 58 min Verweildauer.
  Aktionen standen vor dem Klick, der sie ausgelöst hat. Ein Termin, der geöffnet und ohne Tippen liegen gelassen
  wurde, fehlte bei den Abbrüchen. „Termin eintragen“ lag im Abschnitt „Leistungen“, ein Schalter hieß
  „Radwechsel# Min.“.
- **Ursache:** (1) Gemessen wurde bis zum Wechsel der Adresse; bei Seiten mit `loading.tsx` steht dann erst das
  Gerüst. (2) Gemessen ab dem Klick, auch wenn danach `confirm` oder „Als Kunde übernehmen?“ auf Antwort wartete.
  (3) Verweildauer nur über `visibilitychange`; ein sichtbarer Tab am Rechner zählt endlos. (4) Browser schickt
  Gerätezeit, Server Actions tragen Serverzeit (und das Ende statt des Beginns). (5) „Begonnen“ hieß nur
  „Textfeld angetippt“. (6) Abschnitt war die erste Überschrift der Karte, nicht die davor; Schalter-Text aus
  `textContent`, das Flex-Teile ohne Abstand zusammenklebt.
- **Behebung:** Ladezeit bis das Gerüst (`.skelett`) weg ist, sonst `nicht_fertig`; Beginn neu gesetzt beim
  Absenden (`submit`) und nach der Antwort auf `confirm`; `durch` sagt, was den Wechsel auslöste. Leerlauf
  nach 3 min ohne Bedienung (1 min Lesezeit zählt), Rest als `leerlauf_ms`. `gesendet` gleicht Gerätezeit auf
  Serverzeit ab, Aktionen tragen ihren Beginn. Klicks in Formularen zählen als begonnen; der Bericht trennt
  App-Start, Seitenwechsel und Wartezeit nach dem Absenden (`bis_seite_*`), führt `formularseiten` (auch „nur
  angesehen“) und fasst Seiten ohne Wertparameter zusammen. Abschnitt = nächste Überschrift davor im selben Block,
  Text über `innerText`.
- **Muster:** Eine Zeitmessung „ab Klick bis X“, zwischen der ein Dialog oder `confirm` auf den Menschen wartet;
  und „Adresse gewechselt“ als „fertig“, wo ein `loading.tsx` dazwischen steht. Dazu `textContent` für Text, den
  ein Mensch liest (Flex- oder Blockteile kleben zusammen).
- **Weitere Stellen:** Keine weitere Zeitmessung im Browser gefunden (`performance.now` nur in der Erfassung).
  `textContent` für angezeigten Text sonst nur in `abschnitt`/`spalte` der Erfassung; `spalte` liest Spaltenköpfe
  (einzeilig), bewusst gelassen.

### 2026-12-01 · Handy-Apps: PDF öffnete ohne Zurück-Knopf, zurück nur per Wischen

- **Stand:** behoben
- **Wo:** `src/components/mobil/datei-knopf.tsx`, neu `src/components/mobil/pdf-anzeige.tsx` und `src/lib/pdf-anzeige.ts`
- **Was man sah:** In Werkstatt- und Team-App (Rechnung, Kostenvoranschlag, Werkstattauftrag, Vorschau im Editor,
  Ablaufplan drucken, Gerätedateien, Mail-Anhänge) erschien das PDF bildschirmfüllend ohne Kopf; zurück kam man
  nur mit Wischen vom Rand.
- **Ursache:** Eine installierte Web-App hat keine Tabs. `target="_blank"` auf eine Adresse im Bereich der App
  (`scope: "/"`) öffnet iOS im selben Fenster, und Safari zeigt ein PDF dort ohne jede Bedienung. `DateiKnopf`
  schickte die Datei zwar ins Teilen-Menü, aber nur wenn `navigator.share` und das Teilen von Dateien gingen, sonst
  setzte er die Datei als `location.href`; die Ablaufplan-Links waren ohnehin nackte `<a target="_blank">`.
- **Behebung:** In den Apps (installiert oder unter `/app` und `/team`) öffnet `DateiKnopf` PDFs und Bilder im
  eigenen Anzeiger: Kopf wie jede App-Seite mit „← zurück“ und „Teilen“ (Drucken, Sichern, Mail, WhatsApp), Seiten
  gezeichnet von pdf.js (ein PDF im iframe zeigt iOS nur mit der ersten Seite). Öffnen legt einen Eintrag in den
  Verlauf, damit auch die Zurück-Geste nur den Anzeiger schließt. XML und andere Dateien gehen wie bisher ins
  Teilen-Menü. Die beiden Ablaufplan-Links laufen jetzt über `DateiKnopf`.
- **Muster:** Jeder Link auf eine Datei (`/pdf`, `/datei/`, `/beleg`, `/api/mail/anhang/`), der in den Apps
  erreichbar ist und nicht über `DateiKnopf` geht. Erkennbar an `target="_blank"` auf eine solche Adresse oder an
  einer Formular-Vorschau mit `target`.
- **Weitere Stellen:** `ablauf-termin.tsx` (Verwaltung und Werkstatt-App) und `app/ablaufplaene/[id]` umgestellt.
  Fotos am Auftrag und am Ablaufplan (`auftrag.tsx`, `ablauf.tsx`, `team/auftrag/[id]`, `app/ablaufplaene/[id]`)
  öffnen das Bild weiter mit `target="_blank"` im selben Fenster: kein PDF, bewusst gelassen, könnte aber denselben
  Anzeiger bekommen. Nur in der Verwaltung (Etiketten, Anlagenspiegel, Archiv, Lebenslauf) bleibt `target="_blank"`,
  am Rechner ist das ein neuer Tab.

### 2026-12-01 · Stempeln: „Pause“ hätte mit „Ausstempeln nur vor Ort“ ausgestempelt

- **Stand:** behoben (beim Einbau aufgefallen, nie ausgeliefert)
- **Wo:** `src/components/mobil/stempeln.tsx`
- **Was man sah:** Mit dem neuen Schalter „Nur in der Werkstatt ausstempeln“ hätte ein Tipp auf „Pause“ erst den
  Standort geholt und danach das Stempel-Formular abgeschickt, also ausgestempelt.
- **Ursache:** Die Ortung hängt als `onSubmitCapture` am umgebenden `div`, in dem auch das Pause-Formular liegt.
  Bisher fiel das nicht auf, weil eingestempelt (nur dann gibt es „Pause“) nie geortet wurde.
- **Behebung:** Der Handler greift nur, wenn `e.target` das Stempel-Formular ist.
- **Muster:** Ein Capture-Handler (`onSubmitCapture`, `onClickCapture`) an einem Block mit mehreren Formularen oder
  Knöpfen, der nicht prüft, woher das Ereignis kommt.
- **Weitere Stellen:** `onSubmitCapture` gibt es sonst nirgends im Code.

### 2026-12-01 · Takt: jede Minute 409 / „duplicate key automatik_log_pkey“ im Supabase-Log

- **Stand:** behoben
- **Wo:** `einmalig()` in `src/lib/automatik.ts`
- **Was man sah:** Im API-Log von Supabase jede Minute `POST /rest/v1/automatik_log` mit 409, im Postgres-Log
  dazu `duplicate key value violates unique constraint "automatik_log_pkey"` (23505), ab 6 Uhr den ganzen Tag.
  Funktional ging nichts schief, aber das Log war voller Fehler und echte gingen darin unter.
- **Ursache:** `einmalig()` merkte sich erledigte Aufgaben per schlichtem `insert` und wertete den Schlüsselkonflikt
  als „schon erledigt“. Der Tagesschalter `einmalig("taeglich", heute)` wird jede Minute gefragt, nach dem ersten
  Lauf des Tages endete also jede Frage in einem Datenbankfehler. Nebenbei galt jeder andere Fehler (Tabelle
  fehlt, Verbindung weg) still als „schon erledigt“.
- **Behebung:** `upsert` mit `ignoreDuplicates` (ON CONFLICT DO NOTHING) und `.select()`: eine Zeile zurück =
  neu eingetragen, keine = gab es schon. Kein Fehler im Log, echte Fehler werfen über `db()` und landen über
  `schritt()` bzw. `onRequestError` im Fehlerprotokoll.
- **Muster:** Ein erwarteter Konflikt (Eindeutigkeit als „gibt es schon“) wird als Fehler provoziert, statt ihn mit
  `ignoreDuplicates`/ON CONFLICT abzufangen. Besonders teuer in allem, was der Takt jede Minute aufruft.
- **Weitere Stellen:** Alle Aufrufer von `einmalig` (Erinnerungen, Notizen, Bewertungen, Saison, DATEV, Geräte,
  Systemcheck, Tagesvorschau) laufen über die eine Funktion und sind damit mitbehoben. Übrige `dbRoh().insert`
  sind Nutzeraktionen mit eigener Meldung, nicht minütlich: bewusst gelassen.

### 2026-12-01 · Tabellen: Zahlen der letzten Spalte nicht bündig mit der Linie darüber

- **Stand:** behoben
- **Wo:** `Tabelle` in `src/components/admin/ui.tsx` (alle Tabellen der Verwaltung)
- **Was man sah:** (bei der Sichtprüfung der Geräteverwaltung bemerkt) Beträge in der letzten Spalte (Buchwert, Netto)
  endeten 12 px vor dem rechten Ende der Kopflinie und des Kastens; die erste Spalte saß dagegen bündig links.
- **Ursache:** Jede Zelle hat `px-3`. Für die erste Spalte gab es schon `pl-0` ab `md`, für die letzte nicht.
- **Behebung:** letzte Spalte (Kopf und Zellen) `pr-0` ab `md`, darunter `pr-4` wie links (die Tabelle reicht dort
  mit `-mx-4` bis an den Rand).
- **Muster:** Ein Abstand wird an einer Seite eines Bausteins weggenommen (erste Spalte, erstes Element), an der
  gegenüberliegenden nicht. Spiegelbildlich prüfen: `first:` ohne passendes `last:`.
- **Weitere Stellen:** `grep -rn "first:pl-" src`: sonst nur der Wochenplan (`src/app/admin/(panel)/mitarbeiter/page.tsx`),
  dessen letzte Spalte ist ein Tag mit Feldern, keine Zahl; bewusst gelassen. Listen mit `divide-y` haben keinen
  seitlichen Abstand.

### 2026-11-30 · Mail am iPad: geöffnete Mail in einem schmalen Streifen

- **Stand:** behoben
- **Wo:** `src/components/mail/seiten.tsx` (Spalten der Verwaltung), `src/components/mail/lesen.tsx` (Kunde, Kopf,
  Knöpfe)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot iPad quer) Neben Menü, Ordnern, Liste und Kundenspalte blieben
  für die Mail rund 260 px: Betreff über drei Zeilen, Aktionen in zwei Reihen, „Antworten“ und „Weiterleiten“
  untereinander, Absender abgeschnitten.
- **Ursache:** Fünf Spalten nebeneinander. Die Kundenspalte schaltete ab Bildschirmbreite `xl` (1280 px) ein, obwohl
  der Lesebereich selbst dort nur rund 530 px breit ist. Ordner und Liste behielten ihre volle Breite, auch wenn
  eine Mail offen war.
- **Behebung:** Bei offener Mail klappt die Ordnerspalte unter `2xl` zur Ordnerauswahl über der Liste ein, die Liste
  wird 18 rem schmal. Der Lesebereich ist ein `@container`; die Kundenspalte erscheint erst ab 60 rem Breite des
  Lesebereichs, darunter steht der Kunde als kompakte Zeile unter dem Kopf. Betreff höchstens zwei Zeilen,
  Antworten/Weiterleiten in `.knopfreihe`.
- **Muster:** Wie beim Beleg-Editor: Eine Seitenspalte innerhalb eines Bereichs, der selbst schon neben anderen
  Spalten steht, nach der Breite des Bildschirms (`xl:`) statt nach der des Containers (`@[…]:`) einschalten. Und:
  feste Spalten, die gleich breit bleiben, wenn der Inhalt daneben den Platz braucht.
- **Weitere Stellen:** alle `lg:`/`xl:grid-cols-[…]` gesucht. Die übrigen Seitenspalten (Termin, Rechnung,
  Kostenvoranschlag, Einlagerung, Antrag, Einstellungen, Personenseite, Schulung) stehen direkt im Inhaltsbereich
  neben der Menüleiste, nicht neben weiteren Spalten; dort bleibt genug Platz. Der Beleg-Editor schaltet schon
  über `@3xl:`. Nichts weiter zu tun.

### 2026-11-30 · Wochenplan: Hinweis sprach vom „linken“ und „rechten“ Plan, die Pläne stehen untereinander

- **Stand:** behoben
- **Wo:** Wochenplan auf der Personenseite (`src/app/admin/(panel)/mitarbeiter/[id]/page.tsx`)
- **Was man sah:** (beim Neuordnen der Personenseite bemerkt) „Linker Plan gilt dann in geraden, rechter in
  ungeraden Kalenderwochen“ und „Ohne wechselnde Wochen zählt nur der linke Plan“, obwohl beide Pläne untereinander
  stehen.
- **Ursache:** Der Text beschrieb die Lage auf dem Bildschirm statt den Plan selbst; das Layout hatte sich geändert,
  der Text nicht.
- **Behebung:** „oberer“ und „unterer“ Plan, die Überschriften der Pläne nennen die Kalenderwochen.
- **Muster:** Hinweistext, der ein Element über seine Lage benennt (links, rechts, oben auf der Seite), während das
  Layout umbricht oder umgebaut wird. Besser das Element bei seinem Namen nennen.
- **Weitere Stellen:** Texte in Verwaltung und Handy-Apps nach links/rechts/oben/unten durchsucht: Nur „Beenden unten
  rechts“ am Kundenbildschirm, dort steht der Knopf fest unten rechts. Der Hinweis „Oben auf der Seite: Start im
  Team“ ist mit dem Umbau entfallen.

### 2026-11-30 · Deaktivierte Person behielt ihre Termine und die laufende Stempeluhr

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/team.ts` (`profilSpeichern`, Schalter „Konto aktiv“), `…/mitarbeiter/[id]/page.tsx`
- **Was man sah:** (beim Einbau von Deaktivieren und Löschen fürs Büro) Wer über „Konto aktiv“ ausgeschaltet wurde,
  blieb bei seinen künftigen Terminen eingetragen. Die Planung kennt nur aktive Personen, also fiel das nirgends
  als „ohne Mitarbeiter“ auf. Eine laufende Stempeluhr lief weiter, Pushs gingen weiter aufs Handy. Nur der Inhaber
  konnte deaktivieren, löschen ging gar nicht.
- **Ursache:** `aktiv` war ein gewöhnliches Feld im Personalformular; was am Konto hängt (Termine, Uhr, Push-Abos),
  bekam die Änderung nicht mit.
- **Behebung:** `aktiv` ändern nur noch `personDeaktivieren`/`personAktivieren`, löschen nur `personLoeschen`
  (Abschnitt *Konto*, Inhaber und Büro, das Büro nur bei Mitarbeitern). Vorher verteilt `abziehen` die künftigen
  Termine wie bei einer Abwesenheit, beendet Stempeluhr und Auftragszeit und löscht die Push-Abos. Löschen nur ohne
  Zeiterfassung, Auftragszeiten, Abwesenheiten und eigene Mails (`loeschHindernisse`), denn die hingen per
  Fremdschlüssel am Konto und gingen sonst mit.
- **Muster:** Ein Zustandsschalter (aktiv, gesperrt, ausgeschieden), der als einfaches Feld gespeichert wird,
  obwohl andere Daten davon abhängen. Folge: Die abhängigen Daten zeigen weiter auf etwas, das es nicht mehr gibt.
- **Weitere Stellen:** `kunden` hat kein aktiv-Feld (Löschen über `kunde_loeschen`); `leistungen.aktiv` und
  Angebote wirken nur beim Anzeigen und Buchen, bestehende Termine behalten ihre Leistung zu Recht: gelassen.

### 2026-11-30 · Mitarbeiter anlegen nur per Einladungsmail, abgelaufene Einladung ohne Ausweg

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/team.ts` (`einladen`), `src/app/admin/(panel)/mitarbeiter/page.tsx` (Personen),
  `…/mitarbeiter/[id]/page.tsx`, `src/app/login/actions.ts`
- **Was man sah:** (gemeldet vom Betreiber, „da gibt es Hürden“) Ein neuer Mitarbeiter ließ sich nur über eine
  Einladungsmail von Supabase anlegen. Die kommt nur an, wenn eigener SMTP und die Mailvorlage auf
  `/auth/bestaetigen` eingerichtet sind (sonst 2 Mails pro Stunde, Link ins Leere), landet oft im Spam und verfällt
  nach 24 Stunden. Danach meldete ein zweiter Versuch „Diese Adresse hat schon ein Konto“, und die Person kam ohne
  bestätigte Adresse auch über „Passwort vergessen“ nicht hinein. In der Liste stand sie trotzdem als „aktiv“.
- **Ursache:** Konten entstanden nur über `inviteUserByEmail`; der Zustand des Kontos (Einladung angenommen, zuletzt
  angemeldet) liegt im Auth-Server und wurde nirgends angezeigt; es gab keinen Weg für den Inhaber, den Zugang neu
  zu setzen.
- **Behebung:** „Person anlegen“ mit Wahl *Startpasswort* (Standard, `createUser` mit bestätigter Adresse und
  Merker `passwort_wechseln` in `app_metadata`) oder *Einladung per Mail*. Mit Merker leitet `benutzerMitRecht`
  jede Seite auf `/login/passwort-setzen` um, Server Actions lehnen ab; `passwortSetzen` löscht den Merker.
  Auf der Personenseite (Abschnitt *Zugang*, nur Inhaber) steht der Stand und lässt sich ein neues Startpasswort
  vergeben (bestätigt die Adresse mit). Die Liste zeigt „Startpasswort“ und „Einladung offen“. Die Mailadresse
  vorname.nachname wird vor dem Anlegen geprüft, nicht erst beim Speichern der Person.
- **Muster:** Ein Ablauf, der nur über einen äußeren Dienst (Mail, Link mit Ablaufzeit) zum Ziel kommt, ohne zweiten
  Weg und ohne Anzeige, wo er hängt. Folge: Eine gescheiterte Mail ist eine Sackgasse, die niemand sieht.
- **Weitere Stellen:** Kundenlinks (Termin, KV) haben einen zweiten Weg über Telefon und Büro und zeigen
  `NichtMehrDa`: in Ordnung. „Passwort vergessen“ hängt weiter an der Mailvorlage, ist aber nur für Personen mit
  eigenem Passwort gedacht; der Inhaber kann jetzt immer ein Startpasswort setzen: gelassen.

### 2026-11-27 · Website: Angebots-Chip liest sich wie ein Wort

- **Stand:** behoben
- **Wo:** `src/components/site/angebot.tsx` (`AngebotsChip`), Seite „Leistungen“, Kacheln der Startseite
- **Was man sah:** (vom Nutzer per Bildschirmfoto gezeigt) Im Chip stand „Radwechsel-Angebot  Aktionspreis“: Name
  und Art des Angebots klebten ohne Trennung aneinander, und „Aktionspreis“ sagte nichts, was der Preis daneben
  nicht schon zeigte.
- **Ursache:** Zwei Texte aus der Verwaltung (Titel, `rabattText`) nebeneinander in einem kleinen Chip, nur mit
  einem schmalen Abstand. Beim Festpreis ist `rabattText` „Aktionspreis“, also kein eigener Inhalt.
- **Behebung:** Der Chip zeigt „Angebot · bis 30.11.“ (`tagMonat`), was es kostet, steht im Preis daneben. Der
  einzelne „bis …“-Text auf der Seite einer Leistung ist dadurch entfallen.
- **Muster:** Zwei frei eingegebene Texte ohne Trennzeichen in einem Element. Was der Betreiber einträgt, kann
  beliebig enden; dazwischen gehört ein sichtbares Zeichen („·“) oder ein eigenes Element.
- **Weitere Stellen:** `titel`/`rabatt` sonst nur in `AngebotsHinweise` (Titel und Zahl getrennt), Belege und
  Spracheingabe setzen „Rabatt …“ davor. Nichts weiter.

### 2026-11-27 · Website: Links im Fuß zu klein für den Daumen

- **Stand:** behoben
- **Wo:** `src/components/site/fuss.tsx`, Adresse in der Leiste der Startseite (`src/app/(site)/page.tsx`)
- **Was man sah:** (beim Durchsehen der Handy-Ansicht bemerkt) Impressum, Datenschutz, AGB, Widerruf und
  Mitarbeiter-Login waren nur 18 px hoch, die Adresse in der Leiste 20 px. Am Telefon trifft man leicht daneben.
- **Ursache:** Reine Textlinks sind nur so hoch wie ihre Schrift.
- **Behebung:** `py-3` an den Links im Fuß (rund 40 px), Kontaktlinks untereinander mit `py-1.5` statt `<br>`,
  Adresse mit `-my-2 py-2` (größere Fläche, gleiche Leiste).
- **Muster:** Textlink mit kleiner Schrift (`text-xs`, `text-sm`) ohne Innenabstand auf einer Seite, die am Telefon
  benutzt wird. Ziel: mindestens etwa 40 px hoch.
- **Weitere Stellen:** Website mit Playwright vermessen (alle Links unter 32 px): außer diesen nur „Details“ und
  „Alle Leistungen mit Beschreibung“, beide mit dem neuen Leistungen-Design entfallen bzw. mit `py-3` neu.

### 2026-11-27 · Website: Handy-Menü unsauber und bleibt nach dem Tippen offen

- **Stand:** behoben
- **Wo:** `src/components/site/kopf.tsx`, neu `src/components/site/mobil-menue.tsx`
- **Was man sah:** (vom Nutzer gemeldet) Das Menü auf dem Telefon sah nicht sauber aus: kleines Kästchen am
  Knopf über der Seite. Nach einem Tipp auf „Leistungen“ stand es auf der neuen Seite weiter offen; Tippen daneben
  oder Escape schloss es nicht, der Knopf zeigte nie ein Schließen-Zeichen.
- **Ursache:** Das Menü war `details/summary` im Layout. Der Kopf bleibt beim Seitenwechsel im Browser stehen,
  also auch der Zustand `open`. Ein `fixed` Menü im Kopf ginge nicht: `backdrop-blur` macht den Kopf zum
  Bezugsrahmen für `fixed`, das Menü bliebe in dessen Höhe gefangen.
- **Behebung:** `MobilMenue` (Client) deckt die Seite zwischen Kopf und unterer Leiste ab (`fixed inset-0`, über
  ein Portal am body, mit eigener Klasse `dunkel`), große Einträge in Barlow Condensed, darunter Telefon und
  heutige Öffnungszeit. Offen gilt nur für den Pfad, auf dem es geöffnet wurde; schließt beim Tippen auf einen
  Eintrag, mit Escape und über das Kreuz; die Seite darunter scrollt nicht mit.
- **Muster:** `details/summary` als Navigationsmenü in einem Layout (bleibt über Seitenwechsel offen). Und:
  `fixed` in einem Element mit `backdrop-blur`/`filter`/`transform` (bezieht sich dann auf dieses Element, nicht
  aufs Fenster).
- **Weitere Stellen:** alle `<details>` gesucht: übrige sind Aufklapper im Seiteninhalt oder ein Formular
  (`schulung-liste.tsx`), keines navigiert aus einem Layout heraus. `fixed` in Elementen mit `backdrop-blur`:
  sonst keines (`mobil-leiste.tsx` ist selbst die feste Leiste).

### 2026-11-27 · Website zeigt dieselben Fotos mehrfach

- **Stand:** behoben
- **Wo:** `src/app/(site)/page.tsx` („Aus der Halle“), `src/app/(site)/karriere/page.tsx`
- **Was man sah:** (vom Nutzer gemeldet) Das Hallenfoto vom Start stand in „Aus der Halle“ noch einmal, der
  Panamera aus „Aus der Halle“ war zugleich Kopfbild der Karriereseite.
- **Ursache:** Bei nur acht Fotos wurde dasselbe Asset an mehreren Stellen eingebunden, ohne dass jemand die
  Seiten nebeneinander gesehen hat.
- **Behebung:** neue Hallenfotos ergänzt (Kennzeichen unkenntlich gemacht), „Aus der Halle“ ohne das Startfoto und
  mit acht Bildern, Karriere mit eigenem Hallenfoto (`halle-kran.jpg`), die Reifenkachel mit der neueren Aufnahme
  derselben Maschine.
- **Muster:** Ein Bild aus `src/assets/` wird in mehr als einer Datei unter `(site)` oder `components/site`
  importiert. Vor dem Einbinden `grep -rn "assets/<name>" src` laufen lassen. `BEREICHE` stehen nur
  noch auf der Startseite; `/leistungen` nimmt seit 2026-11-27 nur ihre Texte, keine Fotos.
- **Weitere Stellen:** alle Importe aus `@/assets` geprüft; sonst nur Logo-Dateien mehrfach (gewollt). Neue Fotos
  mit Kunden-Kennzeichen vorher unkenntlich machen.

### 2026-11-26 · Automatische Mails ohne die Signatur aus dem Postfach

- **Stand:** behoben
- **Wo:** `src/lib/email/vorlagen.ts` (`mail()`), `src/lib/mail/signatur.ts`
- **Was man sah:** (vom Nutzer gemeldet, Outlook am iPhone) Nach der Umstellung auf reine Textmails stand unter
  den automatischen Mails nur „Viele Grüße … und Team“ und eine Textzeile, nicht die Signatur mit Logo, Kontakt,
  Öffnungszeiten und Pflichtangaben wie bei Mails aus dem Postfach.
- **Ursache:** Die Vorgabe „die Signatur bleibt, wie sie ist“ wurde als die alte Fußzeile der Systemmails gelesen,
  gemeint war die Signatur aus Einstellungen → E-Mail. Die braucht HTML (Logo, Spalten), die Mail ging aber nur als
  Text raus.
- **Behebung:** `mail()` baut wieder eine HTML-Fassung, aber ohne Layout: Absätze in normaler Schrift wie eine Mail
  aus dem Postfach, darunter `signaturHtml` des Inhabers (`automatischeSignatur`). Die Textfassung bekommt dieselbe
  Signatur über `signaturText`. Den eigenen Gruß der Mailtexte gibt es nicht mehr, er kommt aus der Signatur.
  Dabei aufgefallen: lange Links (Terminlink mit Schlüssel) liefen auf dem Handy rechts aus dem Bild; sie brechen
  jetzt um (`word-break:break-all`).
- **Muster:** Eine Mail ohne HTML-Teil verliert alles, was nur als HTML geht (Logo, Signatur, Spalten). Und: ein
  langer Link ohne Umbruch in Mail-HTML schiebt die Mail auf dem Handy breiter als den Bildschirm.
- **Weitere Stellen:** Mails aus dem Postfach hatten die Signatur immer. Sonst bauen nur `mail()` und `signaturHtml`
  Mail-HTML; in der Signatur stehen nur kurze Adressen.

### 2026-11-26 · Auftrag einplanen: Dauer 120 gilt als „kein gültiger Wert“

- **Stand:** behoben
- **Wo:** `src/components/admin/termin-aktionen.tsx` (Einplanen eines Auftrags ohne Termin, Admin und Handy-App)
- **Was man sah:** (vom Nutzer gemeldet, iPhone) Beim Tippen auf „Einplanen, Kunde bekommt Mail“ zeigte das Feld
  „Dauer (Minuten)“ mit 120 die Blase „Gültigen Wert eingeben“, das Formular ging nicht ab.
- **Ursache:** `<input type="number" min={1} step={5}>`. Der Browser zählt die Schritte ab `min`, gültig waren also
  nur 1, 6, 11, …, 116, 121. Jede runde Dauer (30, 60, 120) wurde abgelehnt.
- **Behebung:** `step` entfernt (Schritt 1). Die Vorgabe kommt aus den Leistungen und kann jede Minutenzahl sein,
  der Server rundet ohnehin selbst.
- **Muster:** Zahlenfeld mit `step` größer 1, dessen `min` (oder bei fehlendem `min` die 0) kein Vielfaches des
  Schritts ist, oder dessen Vorgabe nicht auf dem Raster liegt. Der Browser sperrt dann das Absenden.
- **Weitere Stellen:** alle `step=` in `src` gesucht: sonst nur Schritt 1, `any` oder `0.01`, unkritisch.

### 2026-11-26 · Rostschutz-Kachel läuft rechts über den Rand

- **Stand:** behoben
- **Wo:** `src/components/site/leistungsbereiche.tsx` (breite Kachel „Rostschutz“ auf der Startseite)
- **Was man sah:** (beim Prüfen der neuen Leistungsboxen, Tablet-Breite) Die breite Kachel war breiter als die
  Reihe darüber und lief rechts aus dem Seitenrand.
- **Ursache:** Die Kachel hatte `md:aspect-[21/8]`. Wird der Inhalt höher als das Seitenverhältnis erlaubt (Boxen
  statt einer Chip-Zeile), wächst die Höhe, und über das Seitenverhältnis wächst im Grid die Breite mit.
- **Behebung:** statt Seitenverhältnis eine Mindesthöhe (`md:min-h-[440px]`).
- **Muster:** `aspect-*` an einem Element, das selbst Text oder Listen im Fluss trägt (nicht nur ein Bild mit
  `fill`). Dort Mindesthöhe nehmen, Seitenverhältnis nur für reine Bildrahmen.
- **Weitere Stellen:** alle `aspect-[` gesucht. Bildrahmen (Angebote, Startseite, Leistungsseite) tragen nur
  absolut liegende Inhalte, unkritisch. Banner auf `/leistungen` (`md:aspect-[21/6]`) trägt Titel und eine Zeile
  Text aus `BEREICHE`, passt bei den heutigen Texten; bei längeren Texten dasselbe Risiko. Offen gelassen.

### 2026-11-26 · Detailseiten: Adresse ohne gültige ID gab einen Datenbankfehler statt „nicht gefunden“

- **Stand:** behoben für Mitarbeiter, sonst offen
- **Wo:** `src/app/admin/(panel)/mitarbeiter/[id]/page.tsx`
- **Was man sah:** Beim Anlegen der Antragsseite `/admin/mitarbeiter/antrag/[id]` aufgefallen: `/admin/mitarbeiter/antrag`
  ohne ID landet in der Personenseite mit der ID „antrag“, die Datenbank lehnt das als UUID ab, und statt
  „nicht gefunden“ kommt die Fehlerseite samt Eintrag im Fehlerprotokoll.
- **Ursache:** Die `[id]`-Seite gibt den Pfadteil ungeprüft an eine Abfrage auf eine UUID-Spalte. Seit `db()` jeden
  Fehler wirft, wird daraus kein leeres Ergebnis (`notFound()`), sondern ein Systemfehler.
- **Behebung:** Personenseite prüft die Form der ID und ruft sonst `notFound()`; die Antragsseite ebenso.
- **Muster:** Eine dynamische Seite (`[id]`), die den Pfadteil ohne Formprüfung an eine UUID-Spalte gibt. Besonders,
  wenn daneben ein fester Unterordner liegt (`mitarbeiter/antrag`, `karriere/stelle`), den man ohne ID aufrufen kann.
- **Weitere Stellen:** gesucht: Alle übrigen `[id]`-Seiten in `admin`, `app`, `team`, `druck` und `(site)/karriere`
  prüfen nicht. Dort führt nur eine von Hand verstümmelte Adresse hin; bewusst offen gelassen.

### 2026-11-26 · Online-Beauftragung ohne Widerrufsbelehrung, Knopf ohne „zahlungspflichtig“, AGB nicht einbezogen

- **Stand:** behoben
- **Wo:** Terminanfrage (`/termin`), Werkstattauftrag über den Terminlink (`auftrag-erteilen.tsx`), Kostenvoranschlag
  annehmen (`kv-antwort.tsx`), AGB-Standardtext (`rechtstexte-standard.ts`), Auftragsbestätigung (`auftrag.ts`)
- **Was man sah:** (rechtliche Prüfung) Online-Beauftragung durch Verbraucher ist Fernabsatz, aber nirgends stand eine
  Widerrufsbelehrung; die AGB machten sogar jede Terminbuchung zum Vertrag. Knöpfe „Auftrag verbindlich erteilen“
  und „Ja, annehmen“; AGB in den Online-Wegen weder erwähnt noch verlinkt.
- **Ursache:** Die Abläufe wurden von der Werkstatt aus gedacht (Unterschrift vor Ort), die Online-Wege kamen später dazu.
- **Folgen ohne Behebung:** Widerrufsfrist 12 Monate und 14 Tage, nach Widerruf kein Wertersatz (§ 357a BGB); ohne
  „zahlungspflichtig“ auf dem Knopf kein Vertrag (§ 312j Abs. 4 BGB); AGB gelten nicht (§ 305 Abs. 2 BGB).
- **Behebung:** Terminanfrage ist laut AGB § 2 eine unverbindliche Reservierung (§ 10 ohne Ausfallpauschale).
  Online erteilen und KV annehmen: AGB-Link, Pflicht-Häkchen „vor Ablauf der Widerrufsfrist beginnen“
  (§ 356 Abs. 4 BGB, gespeichert in `auftrag_vorab_am`/`vorab_am`), Knopf „Zahlungspflichtig beauftragen“.
  Seite `/widerruf` mit Mustertext und -formular (`widerrufAbschnitte`), dieselbe Belehrung in der
  Auftragsbestätigung, wenn nicht in der Werkstatt unterschrieben wurde.
- **Muster:** Jeder Knopf, mit dem ein Kunde online etwas Kostenpflichtiges auslöst, braucht: Beschriftung mit
  „zahlungspflichtig“, AGB-Link direkt davor, Widerrufsbelehrung und bei Dienstleistungen das Häkchen für den
  sofortigen Beginn, danach eine Bestätigung per Mail mit Belehrung.
- **Weitere Stellen:** Gegenvorschlag annehmen (`vorschlag-antwort.tsx`) und Terminwahl am KV bestätigen nur eine
  Reservierung, kein Vertrag; Kundenbildschirm ist vor Ort (kein Fernabsatz) und hatte das AGB-Häkchen schon.
  „Zugesagt“ am KV in der Verwaltung (Kunde rief an) ist ebenfalls Fernabsatz: Die Bestätigungsmail bringt die
  Belehrung, das Verlangen nach sofortigem Beginn muss das Büro am Telefon erfragen (nicht im System erfasst).

### 2026-11-26 · Bewertungs- und Reifenmails ohne Einwilligung, Einwilligungen nur angezeigt

- **Stand:** behoben
- **Wo:** Takt (`automatik.ts`: „bewertungen“, „saison“), WhatsApp-Vorlagen (`whatsapp-daten.ts`), Kundenakte
- **Was man sah:** (rechtliche Prüfung) Die Bitte um eine Google-Bewertung ging an jeden Kunden mit E-Mail, die
  Reifenmail an jeden mit eingelagerten Rädern, beide ohne Abmeldelink. `whatsapp_ok_am` und
  `erinnerung_mail_ok_am` vom Kundenbildschirm wurden nur angezeigt, nirgends geprüft; widerrufen ließ sich nur am
  Bildschirm.
- **Ursache:** Die Einwilligungen kamen mit dem Kundenbildschirm, die Mails gab es schon vorher; niemand hat beides
  verbunden.
- **Behebung:** Beide Mails nur mit `erinnerung_mail_ok_am`, mit Abmeldelink (`/abmelden/<kunde>/<schlüssel>`,
  `src/lib/einwilligung.ts`). WhatsApp-Bewertungsbitte nur mit beiden Einwilligungen, sonst warnt der
  WhatsApp-Knopf vor dem Öffnen. Einwilligungen in der Kundenakte eintragen und widerrufen, mit Verlauf. Text am
  Kundenbildschirm nennt die Bewertung und das Widerrufsrecht.
- **Muster:** Jede Nachricht, die nicht unmittelbar zu einem laufenden Auftrag gehört (Bewertung, Saison,
  Angebote, „lange nicht gesehen“), ist Werbung: Einwilligung prüfen und `abmelden` an `mail()` geben.
- **Weitere Stellen:** Erinnerung 24 h vor dem Termin, Terminmails, Rechnung und Mahnung gehören zum Vertrag und
  bleiben. Hinweis: Wer vor dieser Änderung am Bildschirm „Erinnerungen“ erlaubt hat, sah den Text ohne Bewertung.

### 2026-11-26 · Kundenbildschirm zeigte fremde Daten nach Eingabe eines Kennzeichens

- **Stand:** behoben
- **Wo:** `kundenFinden` (`src/lib/kundenbildschirm/daten.ts`), Formular in `bildschirm.tsx`
- **Was man sah:** (rechtliche Prüfung) „Ich war schon einmal da“ + genaues Kennzeichen zeigte Name, Telefon,
  E-Mail und Anschrift. Kennzeichen stehen sichtbar an den Autos auf dem Hof.
- **Behebung:** Treffer gehen nur verdeckt an den Bildschirm (`verdecken.ts`, getestet), die Felder bleiben leer mit
  dem verdeckten Wert als Platzhalter; leer gelassen heißt unverändert (`stammZusammenfuehren`). Beim Unterschreiben
  danach ist der Name nicht vorbelegt.
- **Muster:** Alles, was ohne Anmeldung über ein erratbares oder sichtbares Merkmal (Kennzeichen, Telefon) gefunden
  wird, darf personenbezogene Daten nur verdeckt zurückgeben. Kundenlinks mit langem Zufallstoken sind etwas anderes.
  Dort nicht verdecken: Die Seite zum Hochladen des Fahrzeugscheins zeigte „OF-•-••••“, obwohl die Mail mit dem Link
  das Kennzeichen nennt (2026-12-22 geändert).
- **Weitere Stellen:** Kundenlinks `/t`, `/k`, `/r` nutzen 64-stellige Tokens (in Ordnung). Die Liste mehrerer
  Treffer zeigt ebenfalls nur verdeckte Namen.

### 2026-11-26 · Mehrkosten über der Kostengrenze ohne festgehaltene Zustimmung

- **Stand:** behoben
- **Wo:** Werkstattauftrag (`auftrag.ts`, `auftrag-regeln.ts`, `components/admin/auftrag.tsx`), Rechnungsentwurf
- **Was man sah:** (rechtliche Prüfung) Über der Kostengrenze stand nur ein roter Hinweis; ob und wie der Kunde
  zugestimmt hat, ließ sich nicht festhalten, die Rechnung ging trotzdem über den vollen Betrag.
- **Behebung:** Am Auftrag „Zustimmung bis … eintragen“ mit Weg (Telefon, WhatsApp …), gespeichert in
  `auftrag_freigabe_*`, Verlauf und Ereignis `auftrag.mehrkosten_freigegeben`. `ueberKostengrenze` rechnet ab der
  Freigabe weiter; der Rechnungsentwurf warnt, solange die Rechnung über dem Freigegebenen liegt.
- **Muster:** Wo eine Zusage des Kunden Geld kostet, gehört ihr Nachweis (wann, wie, wer hat es eingetragen) in die
  Datenbank, nicht nur ein Hinweis auf den Bildschirm.
- **Weitere Stellen:** AGB § 2 Abs. 3 sagt jetzt dasselbe (Mehrarbeiten nur nach Zustimmung).

### 2026-11-26 · Termin löschen und Mail-Papierkorb löschten Geschäftsbriefe

- **Stand:** behoben
- **Wo:** `termin_loeschen` (Migration `20261205100000_rechtliches.sql`), `loeschen` in `termine.ts`, `mail/postfach.ts`
- **Was man sah:** (rechtliche Prüfung) Termin löschen nahm verschickte Kostenvoranschläge und den unterschriebenen
  Werkstattauftrag mit; der Papierkorb des Postfachs wurde nach 30 Tagen endgültig geleert.
- **Behebung:** Verschickte KVs bleiben mit `archiviert_am` (aus allen Listen und ohne Kundenlink), ein verschickter
  oder erteilter Auftrag kommt als PDF mit allen Daten, Unterschrift, Fotos und Verlauf in `archiv_auftraege`. Mails
  aus dem Papierkorb bekommen `aufbewahrt_am` statt gelöscht zu werden, nach 6 Jahren (ab Jahresende) löscht der
  Takt. Alles unter Einstellungen → Archiv (Mails nur mit Zugriff aufs jeweilige Postfach).
- **Muster:** Was dem Kunden zugegangen ist (Beleg, Angebot, Auftrag, Mail), nie hart löschen, sondern archivieren.
- **Weitere Stellen:** Rechnungen blieben schon immer (`rechnungen.termin_id → null`). `kunde_loeschen` behält
  gestellte Belege; Kostenvoranschläge eines gelöschten Kunden bleiben ebenfalls (Fremdschlüssel `set null`).

### 2026-11-26 · Datenschutzhinweise fehlten (Bewerbung, Kundenbildschirm, Mails, Beschäftigte)

- **Stand:** behoben
- **Wo:** Mitgelieferte Datenschutzerklärung, Bewerbungsformular, Team-App (Stempeln, Mehr)
- **Was man sah:** (rechtliche Prüfung) Keine Angaben zu Bewerbungen, Kundenbildschirm, Fotos, Erinnerungen,
  Steuerberater, Schnittstellen und Mailempfang; am Bewerbungsformular kein Hinweis; Beschäftigte wurden über
  Standortprüfung und gespeicherte Daten nicht informiert.
- **Behebung:** Abschnitte in `datenschutzStandard` ergänzt, Hinweis unter dem Bewerbungsformular, Hinweis beim
  Stempeln und „Datenschutz: Was die App über mich speichert“ unter Team-App → Mehr.
- **Muster:** Kommt eine neue Art von Daten oder ein neuer Empfänger dazu, gehört er in die Datenschutzerklärung
  und an die Stelle, wo die Daten erhoben werden.
- **Weitere Stellen:** Kommt die Datenschutzerklärung von einem Rechtstexte-Dienst, muss dort dasselbe ergänzt
  werden; der mitgelieferte Text gilt nur als Ersatz.
  2026-12-10: App-Nutzung (Einstellungen → App-Nutzung) erfasst Beschäftigte pseudonym; Punkt unter Team-App →
  Mehr → Datenschutz ergänzt. Die Website wird nicht erfasst, die Datenschutzerklärung bleibt dafür unverändert.

### 2026-11-26 · Nicht versendete Kundenmails nur im Server-Log

- **Stand:** behoben
- **Wo:** `kundeBestaetigen` (`auftrag.ts`), `kundenMail` (`termine.ts`)
- **Was man sah:** Scheiterte die Auftragsbestätigung oder eine Terminmail, stand das nur per `console.warn` im Log.
- **Behebung:** `fehlerMelden`, damit es unter Einstellungen → Fehler erscheint.
- **Muster:** `console.warn`/`console.error` auf dem Server statt `fehlerMelden` oder `weich`.
- **Weitere Stellen:** `sicher.ts` loggt erwartete Fehler (keine Systemfehler) bewusst nur; `push-abgleich.tsx` läuft
  im Browser, dort gibt es kein Fehlerprotokoll.

### 2026-11-26 · Beleg-Editor: Bezeichnung der Positionen nur 50 px breit

- **Stand:** behoben
- **Wo:** Positionen im `BelegEditor` (`src/components/admin/beleg-editor.tsx`), also Kostenvoranschlag und Rechnung
- **Was man sah:** (beim Erkunden für das Erklärvideo bemerkt) Bei 1280 px Fensterbreite (Laptop, iPad quer) war das
  Feld „Bezeichnung“ so schmal, dass nur „Ölwecl“ oder „Brems“ zu lesen war.
- **Ursache:** Die Tabellenansicht schaltete ab Bildschirmbreite `md` (768 px) ein. Neben Seitenleiste und
  Verlauf-Spalte ist die Karte dann aber nur rund 600 px breit, die festen Spalten (Menge, Einheit, Einzel, Gesamt,
  Entfernen) brauchen schon rund 500 px.
- **Behebung:** Der Abschnitt ist ein `@container`; Tabelle erst ab 48 rem Abschnittsbreite (`@3xl:` statt `md:`),
  darunter die gestapelte Ansicht wie auf dem Handy.
- **Muster:** Tabellen mit festen Spalten in einer Karte neben einer Seitenspalte: nach der Breite des Containers
  umschalten, nicht nach der des Bildschirms.
- **Weitere Stellen:** Die übrigen Raster mit festen Spalten (Termine, Aufträge, Kostenvoranschläge, Kunden,
  Mitarbeiter) stehen in voller Breite ohne Seitenspalte und haben eine flexible Textspalte `minmax(0,1fr)`; dort
  bleibt genug Platz.

### 2026-11-25 · Knopfbeschriftung läuft über den Rand

- **Stand:** behoben
- **Wo:** `.knopf` in `src/app/globals.css` (alle Knöpfe, auch `Senden`)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot iPad) Termin → Entscheidung: „Andere Zeit vorschlagen …“ und
  „Nein, ablehnen …“ nebeneinander, die Schrift lief links und rechts über die Rahmen und in den Nachbarknopf.
- **Ursache:** `.knopf` hatte `white-space: nowrap`. In Spalten fester Breite (`grid-cols-2` ist in Tailwind
  `minmax(0,1fr)`, darf also schmaler werden als der Text) passte die Beschriftung nicht und lief hinaus.
- **Behebung:** Knöpfe brechen um (`text-wrap: balance`, zentriert, Zeilenhöhe 1.2, Innenrand oben und unten). In
  Zeilen mit `flex-wrap` rutscht ein Knopf vorher in die nächste Zeile, einzeilig sieht alles aus wie vorher.
- **Nachtrag (vom Nutzer gemeldet):** Umgebrochene Knöpfe waren höher als die übrigen, das sah unsauber aus.
  Knopfgruppen stehen deshalb nicht mehr in festen Spalten, sondern in `.knopfreihe` (füllt die Breite, ein Knopf
  rutscht in die nächste Zeile, bevor er umbricht; `.knopfreihe-frei` ab Tablet in natürlicher Breite). Damit sind
  alle Knöpfe einzeilig und 48 px hoch; der Umbruch in `.knopf` bleibt nur als Sicherung für extrem schmale Stellen.
- **Muster:** Text mit `nowrap` in einer Spalte, deren Breite nicht vom Text kommt (`grid-cols-N`,
  `minmax(0,…)`, `w-full` in schmaler Karte). Nicht pro Stelle mit `whitespace-normal` flicken, sondern im Baustein.
  Mehrere Knöpfe nebeneinander nie in `grid-cols-2`, sondern in `.knopfreihe`.
- **Weitere Stellen:** Alle Knöpfe sind über `.knopf` mitbehoben (Entscheidung, Erledigt/Nicht erschienen,
  Absagen, Beleg-Editor). Auf `.knopfreihe` umgestellt: Termin (Entscheidung, Erledigt/Nicht erschienen,
  Verschieben/Absagen), Werkstattauftrag, Kostenvoranschlag (vier Gruppen), Rechnung, Werkstatt-App Termin
  (Anrufen/WhatsApp) und Kunde. `beleg-editor.tsx` hatte den Umbruch schon einzeln nachgerüstet, bleibt so. Weitere
  `whitespace-nowrap` geprüft: Reiter (scrollen quer), Chips, Datumsspalten in Tabellen, Navigation: kurz oder in
  scrollbaren Bereichen, kein Überlauf. Raster mit Text nutzen durchweg `minmax(0,1fr)`. Kopfzeilen (`Kopf`)
  haben `flex-wrap`. Öffentliche Seiten im Browser auf 320, 375, 768 und 1024 px geprüft: kein Überlauf. Die
  Verwaltung ließ sich hier ohne Datenbank nicht öffnen; die Entscheidung-Karte ist mit dem echten CSS
  nachgestellt geprüft.

### 2026-11-25 · Mails auf dem iPhone schmal und mit grauem Rand

- **Stand:** behoben
- **Wo:** `mail()` in `src/lib/email/vorlagen.ts` (alle Mails an Kunden und Team)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot) In iOS-Mail stand die Karte verkleinert und nicht mittig im
  Bildschirm, links und rechts ein breiter grauer Rand.
- **Ursache:** Das HTML hatte keinen `<head>` mit Viewport-Angabe; iOS-Mail rechnet die Mail dann breiter und
  verkleinert sie. Dazu 12 px Außenrand und Kartenrand auf jeder Breite.
- **Behebung:** Viewport und `x-apple-disable-message-reformatting`, bis 600 px Breite kein Außenrand, Karte voll
  breit, weißer Grund, schmalerer Innenrand. Am Rechner bleibt die Karte 560 px breit.
- **Muster:** jedes selbst gebaute Mail-HTML braucht den `<head>` mit Viewport; Mails nie ohne `mail()` bauen.
- **Weitere Stellen:** keine weitere Mail-Vorlage im Code; Mails aus den Postfächern sind freier Text ohne Hülle.

### 2026-11-25 · Kundenlink Kostenvoranschlag: „Die freien Termine konnten nicht geladen werden“

- **Stand:** behoben
- **Wo:** `src/app/api/termine/frei/route.ts` (Zweig `?kv=`)
- **Was man sah:** (vom Nutzer gemeldet, Screenshot) Nach dem Annehmen eines Kostenvoranschlags zeigte
  „Termin wählen“ auf `/k/<token>` nur die Fehlermeldung, keine Tage.
- **Ursache:** Seit „auftrag_ohne_termin“ legt die Zusage eine Terminzeile „ungeplant“ an und setzt
  `kostenvoranschlaege.termin_id`. Die Schnittstelle lehnte jeden KV mit `termin_id` ab (404), Seite und
  `kvTerminAnfragen` ließen „ungeplant“ dagegen zu.
- **Behebung:** Die Schnittstelle lädt den Stand der Terminzeile und lässt „ungeplant“ durch, wie die Seite und die
  Aktion.
- **Muster:** `termin_id` gesetzt heißt nicht mehr „hat einen Termin“. Wer daraus „schon eingeplant“ ableitet,
  muss den Stand prüfen (`ungeplant`), sonst sperrt er genau den wartenden Auftrag aus.
- **Weitere Stellen:** alle Abfragen auf `termin_id` geprüft. `kvVorlage` (`src/lib/termin-daten.ts`) gibt bei
  gesetzter `termin_id` bewusst `null` zurück: ein wartender Auftrag wird über „Einplanen“ terminiert, nicht über
  einen neuen Termin. `kundeAntwortet` liest `termin_id` vor der Zusage, also die alte Verknüpfung: richtig.

### 2026-11-25 · Kostenvoranschlag: Zusage ohne Termin ergab keinen Auftrag, Rechnung am Auftrag vorbei

- **Stand:** behoben
- **Wo:** `kvBeantworten`, `kvInRechnung` (entfernt) in `src/lib/rechnung/kostenvoranschlaege.ts`, `auftragAnlegen` in
  `src/lib/auftrag.ts`, `ablehnen`/`stornieren`/`vorschlagAntworten` in `src/lib/termine.ts`
- **Was man sah:** (vom Nutzer gemeldet: „Kann man einen KVA nicht zu einem Auftrag machen?“) Ein angenommener
  Kostenvoranschlag ohne Termin hatte keinen Auftrag, bis jemand einen Termin verknüpfte. „In Rechnung übernehmen“
  am KV legte die Rechnung aus den KV-Positionen an, Mehrarbeit aus dem Auftrag fehlte darin. „Werkstattauftrag
  anlegen“ an einem Termin mit offenem KV nahm die Leistungen des Termins statt der KV-Positionen. Wurde die Anfrage
  zu einem erteilten Auftrag abgelehnt (oder der Gegenvorschlag), verschwand der erteilte Auftrag mit ihr.
- **Ursache:** Der Auftrag konnte nur an einem Termin mit Zeit hängen, und vom KV zur Rechnung gab es zwei Wege.
- **Behebung:** Stand `ungeplant` (Migration `auftrag_ohne_termin`): Zusage heißt immer erteilter Auftrag, notfalls
  ohne Termin; eingeplant wird später. Der KV geht nur noch über den Auftrag zur Rechnung. Lehnt das Büro die Zeit
  ab oder sagt der Kunde ab, bleibt der erteilte Auftrag und wartet wieder ohne Termin (`zeitAufheben`).
- **Muster:** Zwei Wege zum selben Ergebnis, von denen einer spätere Änderungen übergeht (Beleg aus der Vorlage statt
  aus dem lebenden Dokument). Oder eine Statusänderung am Träger (Termin), die etwas Verbindliches daran (erteilter
  Auftrag) stillschweigend mitnimmt.
- **Weitere Stellen:** `entwurfAusTermin` nimmt den Auftrag schon vor dem KV, in Ordnung. Mitbehoben: Eine Rechnung
  aus einem Auftrag ohne Termin bekäme als Leistungsdatum den 1.1.1970 (`new Date(null)`), jetzt der Tag der
  Rechnung. Alle `beginn`-Stellen über den Typ geprüft (`beginn` ist jetzt `string | null`); Abfragen nach Zeitraum
  sehen ungeplante Aufträge nie (`GeplanterTermin`). Erledigen, Nicht erschienen und Absagen durch den Kunden gibt es
  für einen Auftrag ohne Termin nicht.

### 2026-11-25 · Eingehende Mails und Takt kamen nicht an: Domain ohne www leitet weiter

- **Stand:** behoben (Code/Doku); in Resend und Supabase muss die Adresse noch umgestellt werden
- **Wo:** Resend-Webhook, `supabase/zeitsteuerung-einrichten.sql`, README (Umzug auf die eigene Domain, Resend)
- **Was man sah:** (vom Nutzer gemeldet) Mails standen in Resend, aber nicht im Postfach der App. Resend zeigte bei
  jeder Zustellung „308 Permanent Redirect“ und „Attempting“.
- **Ursache:** Vercel liefert die Website unter `www.flcautomotive.de` aus und leitet `flcautomotive.de` mit 308
  dorthin weiter. Resend (Svix) und pg_net folgen keiner Weiterleitung, der Aufruf kommt nie bei der App an. Die
  Zeitsteuerung zeigte seit dem Domainwechsel ebenfalls auf die Adresse ohne www.
- **Behebung:** Zeitsteuerung und README auf `https://www.flcautomotive.de`; Webhook-Endpunkt in Resend und
  `NEXT_PUBLIC_SITE_URL` in Vercel ebenso.
- **Muster:** Eine Adresse, die ein Dienst von sich aus aufruft (Webhook, Cron, Rückruf), zeigt auf eine Domain, die
  nur weiterleitet. Im Browser fällt das nie auf. Prüfen mit `curl -sI -X POST <adresse>`: Es darf kein 30x kommen.
- **Weitere Stellen:** `ENV.siteUrl` speist Links in Mails, Signatur und Sitemap (Browser folgen der Weiterleitung,
  unkritisch) und die Anzeige des Endpunkts in Einstellungen → E-Mail → Einrichtung (zeigt die falsche Adresse, solange
  `NEXT_PUBLIC_SITE_URL` ohne www ist). Ausgehende Webhooks der App rufen fremde Adressen auf, nicht betroffen.
  Mitbehoben (vom Nutzer gemeldet): Das Logo der Mail-Signatur (`${siteUrl}/mail/logo.png`) fehlte in Postfach und
  Editor, weil die Content-Security-Policy nur Bilder von 'self' (www) zulässt. `next.config.ts` erlaubt in `img-src`
  jetzt die eingestellte Website-Adresse mit und ohne www, so zeigen auch schon gesendete Mails ihr Logo.

### 2026-11-25 · Einstellungen: abgewählter Haken war nach „Speichern“ wieder gesetzt

- **Stand:** behoben
- **Wo:** `src/lib/aktionen/einstellungen.ts` (`automatikSpeichern`, `benachrichtigungSpeichern`, `whatsappSpeichern`)
- **Was man sah:** (vom Nutzer gemeldet) In *Einstellungen → Automatik* einen Haken entfernen und speichern: Der Haken
  stand sofort wieder da, erst nach dem Neuladen der Seite stimmte es. Gespeichert war es richtig.
- **Ursache:** React setzt ein Formular mit Server Action nach dem Absenden auf seine Startwerte zurück
  (`defaultChecked`, `defaultValue`). Diese drei Aktionen riefen kein `revalidatePath`, also kamen keine neuen
  Startwerte vom Server, und das Formular sprang auf den alten Stand.
- **Behebung:** `alles()` (`revalidatePath("/", "layout")`) nach dem Speichern, wie in den übrigen Aktionen dort.
- **Muster:** Eine Server Action, die etwas speichert, das ein Formular mit `defaultValue`/`defaultChecked` anzeigt,
  ohne `revalidatePath`. Das Formular zeigt nach dem Speichern wieder den alten Wert.
- **Weitere Stellen:** Alle Aktionen in `src/lib/aktionen/` durchsucht: Nur diese drei fehlten. `pushAbonnieren`,
  `pushAbmelden` und `mailPushSchalten` speichern ohne Formular mit Startwerten (Schalter mit eigenem Zustand), dort ist
  nichts zu tun.

### 2026-11-25 · Postfach: HTML-Mails unten abgeschnitten oder mit Leerraum

- **Stand:** behoben
- **Wo:** `src/components/mail/html-inhalt.tsx` (Rahmen für HTML-Mails)
- **Was man sah:** (beim Prüfen mit Beispielmails bemerkt) Die letzte Zeile einer HTML-Mail war halb abgeschnitten;
  nach einem ersten Versuch mit `documentElement.scrollHeight` stand stattdessen viel Leerraum darunter.
- **Ursache:** Die Höhe kam aus `body.scrollHeight`. Der obere und untere Rand des ersten und letzten Absatzes ragt
  aus dem `body` heraus (Randverschmelzung) und zählt dort nicht mit. `documentElement.scrollHeight` ist dagegen nie
  kleiner als der Rahmen selbst und schrumpft deshalb nicht.
- **Behebung:** `body` im Rahmen als eigener Block (`display: flow-root`), dann enthält `body.scrollHeight` die Ränder.
- **Muster:** Höhe eines Rahmens oder Containers aus `scrollHeight` messen, dessen Inhalt mit Rändern (`p`, `h1`)
  beginnt oder endet, ohne eigenen Blockkontext.
- **Weitere Stellen:** Im übrigen Code misst niemand `scrollHeight`; nichts weiter gefunden.

### 2026-11-24 · Menü: „Kunden“ wäre auf „Kundenbildschirm“ mit markiert gewesen

- **Stand:** behoben
- **Wo:** `src/components/admin/nav.tsx` (Menü und Zahnrad), `src/components/mobil/leiste.tsx` (Tab-Leiste)
- **Was man sah:** (beim Einbauen des Kundenbildschirms bemerkt) Auf `/admin/kundenbildschirm` standen „Kunden“
  und „Kundenbildschirm“ beide als aktiv da.
- **Ursache:** Aktiv war ein Menüpunkt, wenn der Pfad mit seiner Adresse *beginnt* (`pfad.startsWith(href)`).
  `/admin/kundenbildschirm` beginnt mit `/admin/kunden`.
- **Behebung:** Nur ganze Abschnitte zählen: gleich oder `startsWith(href + "/")`. Ebenso in der Tab-Leiste.
- **Muster:** `startsWith` auf Pfade ohne `/` am Ende. Jeder neue Menüpunkt, dessen Adresse eine andere verlängert,
  markiert dann beide.
- **Weitere Stellen:** `kalender-merken.ts` prüft `startsWith("/admin/kalender")` nur für die eigene Adresse, dort
  gibt es keine längere; gelassen. Die `auch`-Einträge der Tab-Leisten sind ganze Abschnitte, gehen weiter.

### 2026-11-24 · Werkstatt-App: Tab-Leiste schwebt mitten auf der Seite

- **Stand:** behoben (am iPhone noch zu bestätigen)
- **Wo:** `src/components/mobil/leiste.tsx` (Tab-Leiste), betroffen jede `fixed bottom-0`-Leiste
- **Was man sah:** Auf der Terminseite stand die dunkle Tab-Leiste rund 230 pt über dem unteren Rand, darunter lief
  die Seite weiter. Der dunkle Streifen, der sonst unter der Leiste weitergeht, fehlte.
- **Ursache:** iOS 26 rechnet das Fenster nicht neu, wenn die Tastatur zugeht, vor allem wenn dabei die Seite
  wechselt (Notiz speichern → `redirect` zurück zum Termin). `fixed bottom-0` hängt dann an der alten
  Tastaturkante, 230 pt sind etwa die Tastaturhöhe. Fehler in WebKit, nicht im Code der Leiste.
- **Behebung:** `NachTastatur` (`src/components/nach-tastatur.tsx`) in den Layouts von Werkstatt-App, Team-App und
  Website: Beim Absenden verlässt das Feld den Fokus (Tastatur zu vor dem Seitenwechsel). Nach dem Schließen der
  Tastatur und nach jedem Seitenwechsel springt die Seite einen Pixel und zurück, das lässt WebKit neu vermessen.
- **Nachtrag 2026-12-23:** (vom Betreiber gemeldet) In `/app` scrollte die Leiste unten mit. Im Testbrowser steht sie auf
  allen Seiten fest; gefunden wurde eine Lücke im Gegenmittel: Am Seitenende und auf kurzen Seiten bewegte „ein Pixel nach
  unten“ nichts, WebKit vermaß also nicht neu, und gerade dort stehen die Speichern-Knöpfe. Jetzt geht der Sprung dort nach
  oben bzw. macht die Seite kurz höher, liegt auf zwei Bildern und kommt sofort, wenn das Fenster messbar verrutscht ist
  (`verrutscht`), sowie beim Zurückkehren in die App. Am iPhone noch zu bestätigen. Hilft auch das nicht, bleibt der
  Umbau: Inhalt in einem eigenen Scrollbereich, die Leiste darunter statt `fixed`.
- **Muster:** Ein neuer Bereich mit eigenem Layout und `fixed bottom-0`-Leiste ohne `<NachTastatur>`. `scrollTo(y + 1)`,
  ohne an das Seitenende zu denken.
- **Weitere Stellen:** Website (`src/components/site/mobil-leiste.tsx`, Leiste in `src/components/site/buchung.tsx`)
  über das Layout von `(site)` mit abgedeckt. Die Verwaltung (`/admin`) hat keine unten feste Leiste.

### 2026-11-24 · Team-App: Tab „Mehr“ unter Erinnerungen nicht markiert

- **Stand:** behoben
- **Wo:** `src/app/team/layout.tsx`, `src/app/app/layout.tsx` (Tab-Leiste)
- **Was man sah:** Unter *Mehr → Meine Erinnerungen* war in der Tab-Leiste kein Tab hervorgehoben, man wusste
  nicht, wo man ist. Beim Bau der Schulung (ebenfalls unter *Mehr*) bemerkt.
- **Ursache:** Der Tab „Mehr“ gilt nur für `/team/mehr` selbst. Seiten, die man aus „Mehr“ öffnet, liegen nicht
  darunter (`/team/notizen`), und `auch` war nicht gesetzt.
- **Behebung:** `auch: ["/team/schulung", "/team/notizen"]` am Tab „Mehr“.
- **Muster:** Eine Unterseite eines Tabs, deren Pfad nicht unter dem Pfad des Tabs liegt, ohne Eintrag in `auch`.
- **Weitere Stellen:** Werkstatt-App gesucht: `/app/notizen` (aus „Mehr“) hatte dasselbe, mitbehoben
  (`auch: ["/app/notizen"]`). „Alle Anfragen“ hat einen eigenen Tab, die übrigen Links aus „Mehr“ führen in
  Verwaltung oder Team-App.

### 2026-11-24 · „Nicht erschienen“ meldete kein Ereignis

- **Stand:** behoben
- **Wo:** `erledigen` in `src/lib/termine.ts`, `EREIGNIS_TYPEN` in `src/lib/ereignisse.ts`
- **Was man sah:** (vom Betreiber nachgefragt) Nach „Nicht erschienen“ erfuhren Webhooks und
  `/api/v1/ereignisse` nichts, „Erledigt“ meldete dagegen `termin.erledigt`. Für Abonnenten blieb der Termin
  „bestätigt“.
- **Ursache:** `melden` stand nur im Zweig für `erledigt`.
- **Behebung:** neuer Typ `termin.nicht_erschienen`, `erledigen` meldet in beiden Fällen.
- **Muster:** Eine fachliche Statusänderung ohne `melden`, oder eine, die einen schon gemeldeten Stand danach
  still ändert.
- **Weitere Stellen:** alle `update({ status` in `src/lib` gesucht. Termine (ablehnen, stornieren,
  Gegenvorschlag), Rechnungen (bezahlt, unbezahlt, Korrektur) und Kostenvoranschläge melden. Mitbehoben: Das
  Storno wird als `rechnung.gestellt` (offen) gemeldet und gleich danach still erledigt; `rechnung.storniert`
  sagt jetzt mit `zu_erstatten`, ob es offen bleibt. Bewerbungen, Abwesenheiten und Werkstatt-Meldungen haben
  keine Ereignistypen (interne Personal- und Werkstattsachen): bewusst gelassen.

### 2026-11-23 · DATEV: Erstattungen an Kunden werden nicht gebucht

- **Stand:** offen
- **Wo:** `monatsexport` in `src/lib/rechnung/datev.ts`, `zahlungseingang` in `korrektur.ts`
- **Was man sah:** (beim Beheben des Storno-Eintrags) Wird das Storno einer bezahlten Rechnung als erstattet
  markiert, bucht der Export dafür nichts: `zahlungseingang` ist für negative Beträge 0. Ebenso fehlt die
  Erstattung, wenn eine berichtigte Fassung niedriger ist als das schon Gezahlte. Das Debitorenkonto bleibt dann
  mit dem Erstattungsbetrag stehen.
- **Ursache:** Der Export kennt nur Zahlungseingänge, keine Auszahlungen.
- **Behebung:** noch keine. Vor dem Ändern mit dem Steuerberater klären, wie Erstattungen gebucht werden sollen
  (Debitor an Bank/Kasse).
- **Muster:** Geldfluss, der nur in eine Richtung gedacht ist (`Math.max(0, …)` bei Beträgen).
- **Weitere Stellen:** `zugferd.ts` (Vorauszahlung in der E-Rechnung, kann nicht negativ sein): in Ordnung.

### 2026-11-23 · Stornorechnung zählt als offener Posten und wird „überfällig“

- **Stand:** behoben
- **Wo:** `stornieren`/`stellen` in `src/lib/rechnung/rechnungen.ts`; Summen in `src/app/admin/(panel)/page.tsx`,
  `kunden/[id]/page.tsx`, `src/app/app/rechnungen/page.tsx`, Liste `rechnungen/page.tsx`
- **Was man sah:** (beim Durchsehen) Wird eine **unbezahlte** Rechnung storniert, steht das Original auf
  „storniert“ (fällt aus „offen“ heraus), die Stornorechnung aber auf „gestellt“ mit negativem Betrag und
  `faellig_am`. Die Summe „offen“ sinkt um den Betrag ein zweites Mal (bei einer Korrektur: neue Fassung minus
  Storno statt nur neue Fassung), die Stornorechnung zählt als offener Posten und wird nach dem Zahlungsziel rot
  „überfällig“.
- **Ursache:** „Offen“ wird aus `status === "gestellt"` abgeleitet; eine Stornorechnung hat diesen Status, obwohl
  bei unbezahltem Original nichts zu zahlen oder zu erstatten ist. Der frühere Eintrag nahm das als gewollt an;
  gewollt passt nur, wenn das Original bezahlt war (dann ist die Gutschrift wirklich offen).
- **Behebung:** Ist nichts zu erstatten (Original unbezahlt, oder eine Korrektur übernimmt die Zahlung), steht
  das Storno gleich auf „bezahlt“ ohne Zahlungsart und ohne Fälligkeit; angezeigt als „Erledigt“ (`stornoStand`
  in `korrektur.ts`), PDF „ausgeglichen, zu zahlen ist nichts“. Offen bleibt nur das Storno einer bezahlten
  Rechnung ohne Korrektur („Zu erstatten“, Knöpfe „Bar erstattet“/„Überwiesen“). Wird ein schon storniertes
  Original später berichtigt, übernimmt die Fassung die Zahlung nur, wenn noch nicht erstattet wurde
  (`uebernommeneZahlung`), und das alte Storno wird erledigt. Vorhandene Stornos: Migration `storno_erledigt`.
- **Muster:** Ein Gegenbeleg, der einen anderen Beleg aufhebt, in Summen mitgezählt, obwohl der aufgehobene schon
  herausfällt (doppelt abgezogen).
- **Weitere Stellen:** alle Stellen mit `status === "gestellt"` für Summen/Zähler (oben unter „Wo“) betroffen.

### 2026-11-23 · Reifensaison-Mail passt nicht zu den eingelagerten Rädern

- **Stand:** behoben
- **Wo:** Schritt `saison` in `src/lib/automatik.ts`
- **Was man sah:** (beim Durchsehen) Die Mail geht an **jede** offene Einlagerung, egal welche Räder liegen. Im
  Frühjahr bekommt jemand mit eingelagerten Winterrädern „Zeit für die Sommerreifen. Ihre Winterräder liegen bei
  uns bereit.“, Ganzjahresräder werden zweimal im Jahr zum Wechsel gerufen.
- **Ursache:** Ausgewählt wird nur nach Datum (`fruehjahr`/`herbst`), nicht nach `einlagerungen.saison`.
- **Behebung:** Frühjahr nur `saison = 'sommer'`, Herbst nur `'winter'`, `ganzjahr` nie. Link und Dauer kommen
  aus der Preisliste (Leistung `radwechsel`, aktiv und online anfragbar); fehlt sie, führt der Link auf `/termin`
  und die Dauer entfällt.
- **Muster:** Serienmail, deren Anlass (Datum) und deren Inhalt (Datensatz) nicht gegeneinander geprüft werden.
- **Weitere Stellen:** übrige Serienmails im Takt (Erinnerung, Bewertung) wählen passend nach Status: in Ordnung.
  Nebenbei behoben: „rund 30 Minuten“ stand fest im Text.

### 2026-11-23 · „Kunde nicht erschienen“ setzt den Werkstattauftrag auf „fertig“

- **Stand:** behoben
- **Wo:** `erledigen` in `src/lib/termine.ts`
- **Was man sah:** (beim Durchsehen) Auch mit `status = "nicht_erschienen"` wird `auftrag_status: "fertig"`
  geschrieben. Ein Auftrag, an dem nie gearbeitet wurde, gilt als fertig.
- **Ursache:** Beide Abschlüsse teilen eine Funktion, das Update unterscheidet nicht.
- **Behebung:** `auftrag_status` wird nur bei `erledigt` gesetzt.
- **Muster:** Eine Funktion für mehrere Ausgänge, die Nebenfelder für alle gleich setzt.
- **Weitere Stellen:** sonst setzt nur `src/lib/auftrag.ts` den Auftragsstand: in Ordnung.

### 2026-11-23 · Terminnummern ändern sich nach dem Löschen eines Termins

- **Stand:** behoben
- **Wo:** `termin_loeschen` (`supabase/migrations/20261121100000_termine_loeschen.sql`), Kommentar an `loeschen`
  in `src/lib/termine.ts`
- **Was man sah:** (beim Durchsehen) Nach dem Löschen rücken alle späteren **Terminnummern** um eins nach. Die
  Nummer steht aber auf dem Werkstattauftrag (`termin_nummer`, PDF/Unterschrift), in Notizen („Termin Nr.“), im
  Kostenvoranschlag und in Webhooks/API (`nummer`). Danach zeigen alte Ausdrucke und gespeicherte Ereignisse auf
  einen anderen Termin. Der Kommentar spricht von „Auftragsnummern“, die rücken aber gar nicht nach.
- **Ursache:** Lückenlose Nummern wurden über die Beständigkeit einer nach außen gegebenen Kennung gestellt.
- **Behebung:** Entscheidung des Betreibers: Nachrücken bleibt, die Terminnummer erscheint aber nur noch in
  Notizen (dort bei jedem Anzeigen frisch gelesen, passt sich also an). Entfernt aus Kundenseite `t/[token]`,
  Termindetail und -liste der Verwaltung, Kostenvoranschlag, Löschdialog, Webhooks (`termin.*`,
  `auftrag.*`, `rechnung.termin_verknuepft`) und `/api/v1/termine`. Verlaufstexte nennen Datum und Leistung statt
  der Nummer (gespeicherter Text würde sonst veralten). Kommentare und README sprechen von Terminnummern.
- **Muster:** Eine Kennung, die nach außen geht (Ausdruck, Mail, Webhook) oder als Text gespeichert wird
  (Verlauf), wird nachträglich geändert.
- **Weitere Stellen:** sonst nummeriert keine Funktion nach (`grep "nummer = -nummer"`).

### 2026-11-23 · DATEV-Monatsversand fällt aus, wenn der Takt am 1. nicht läuft

- **Stand:** behoben
- **Wo:** Schritt `datev` in `src/lib/automatik.ts`
- **Was man sah:** (beim Durchsehen) Der Versand prüft `heute.slice(8) !== "01"`. Läuft der tägliche Teil am 1.
  nicht (Zeitsteuerung aus, Fehler davor), wird der Vormonat nie mehr geschickt.
- **Ursache:** fester Tag statt „ab dem 1., solange für den Vormonat noch nichts gesendet ist“; das
  `automatik_log` verhindert Doppelversand ohnehin.
- **Behebung:** Fällig an jedem Tag ab dem 1., bis der Vormonat gesendet ist (`automatik_log` verhindert
  Doppelversand). Beschriftung in Einstellungen → Automatik nennt das Nachholen.
- **Muster:** Tägliche Aufgabe, die nur an genau einem Datum fällig ist, ohne Nachholen.
- **Weitere Stellen:** `saison` hat ein Fenster von vier Tagen: in Ordnung.

### 2026-11-22 · Website: Hallenfoto im Startbereich fehlte

- **Stand:** behoben
- **Wo:** `next.config.ts` (`images`), alle `next/image` auf der Website
- **Was man sah:** Im Startbereich der Website stand nur die dunkle Fläche, kein Foto.
- **Ursache:** Das Kontingent für Vercels Bildoptimierung (kostenloser Tarif) war aufgebraucht. Vercel lieferte jede
  noch nicht zwischengespeicherte Größe/Format-Kombination mit „402 Payment Required“; das iPhone fragt für das
  neue Hallenfoto genau so eine an (z. B. 1200 px AVIF). Bereits zwischengespeicherte Größen kamen weiter, deshalb
  fehlten Bilder nur je nach Gerät.
- **Behebung:** `images.unoptimized: true`, die Fotos aus `src/assets` (150–400 KB) gehen direkt raus.
- **Muster:** Bilder, die nur auf manchen Geräten fehlen, nach neuem Foto oder Deploy: `/_next/image?...` direkt
  abrufen und auf 402 achten. Neue Fotos vor dem Einchecken klein halten (unter ca. 400 KB), weil nichts mehr
  verkleinert wird; dasselbe gilt für Bilder, die über Website → Texte und Bilder hochgeladen werden.
- **Weitere Stellen:** gilt für alle `next/image` (Startseite, Leistungsbereiche, Angebote, Leistungsseiten).

### 2026-11-22 · Team-Ansicht öffnete sich in der Web-App im Safari-Fenster

- **Stand:** behoben im Code (seit 2026-11-20), auf dem Gerät erst nach Neuinstallation
- **Wo:** `src/lib/manifest.ts` (`scope`), installierte Web-Apps auf dem iPhone
- **Was man sah:** In der Web-App vom Home-Bildschirm öffnete sich `/team` in einem eingeblendeten Fenster mit „X“,
  Adresse `flca.vercel.app` und Safari-Leiste unten statt im Vollbild der App.
- **Ursache:** Der Bereich (`scope`) der Manifeste war bis zum 20.11. nur `/app` bzw. `/team`; `/team` lag für die
  Werkstatt-App außerhalb. iOS liest das Manifest nur beim Hinzufügen zum Home-Bildschirm und aktualisiert es nie.
  Vorher installierte Apps behalten den alten, engen Bereich, auch nach der Korrektur auf `scope: "/"`.
- **Behebung:** Code war schon richtig. Auf dem Gerät: App-Symbol löschen und über Safari neu „Zum Home-Bildschirm“
  hinzufügen (angemeldet, auf `/app` bzw. `/team`).
- **Muster:** Jede Änderung an Manifest oder `appleWebApp` (Bereich, Name, Icon, Startseite, Farben) wirkt auf dem
  iPhone erst nach Neuinstallation. Bei solchen Änderungen den Betreiber darauf hinweisen.
- **Weitere Stellen:** beide Manifeste haben `scope: "/"`; Login, Verwaltung und Website haben kein eigenes Manifest
  und liegen damit im Bereich beider Apps.

### 2026-11-22 · Sofort-Rückmeldung am Knopf wirkte ausgegraut statt bestätigt

- **Stand:** behoben
- **Wo:** `Senden` in `src/components/admin/formular.tsx`, `.knopf:disabled` in `src/app/globals.css`
- **Was man sah:** (beim Durchsehen der optimistischen Anzeige) Nach dem Tippen auf „Einstempeln“, „Annehmen“
  usw. stand zwar schon „✓ Eingestempelt“ da, aber blass wie ein gesperrter Knopf. Es sah eher nach „geht nicht“
  aus als nach „erledigt“.
- **Ursache:** Der Knopf ist während der Aktion `disabled` (kein zweites Absenden). `.knopf:disabled` blendet
  jeden gesperrten Knopf auf 45 % ab, auch den, der gerade das Ergebnis zeigen soll. Der Code nahm an, ohne
  `opacity-60` bleibe er voll sichtbar.
- **Behebung:** Zeigt der Knopf schon das Ergebnis (`vorab`, oder das Formular hat `sofort`), bekommt er
  `disabled:opacity-100 disabled:cursor-default`: gesperrt, aber nicht blass.
- **Muster:** Ein Knopf, der während einer Aktion `disabled` wird und dabei etwas anderes zeigen soll als „bitte
  warten“. Die Komponentenregel `.knopf:disabled` gilt immer mit; das gewünschte Aussehen muss sie ausdrücklich
  überschreiben.
- **Weitere Stellen:** alle `disabled={…}` an `.knopf` gesucht (Login, Website-Formulare, Beleg-Editor,
  Unterschrift, Kunde löschen, Nummernkreis): Dort soll der Knopf während der Aktion blass sein. In Ordnung.

### 2026-11-22 · Knöpfe in schlichten Formularen reagierten nicht, doppeltes Tippen legte doppelt an

- **Stand:** behoben
- **Wo:** `<form action={…}>` mit gewöhnlichem `<button>`: „Rechnung erstellen“ (Termin in Verwaltung und App),
  „Kostenvoranschlag“/„Rechnung“ (Kundenseite in Verwaltung und App), „Kostenvoranschlag erstellen“, „In Rechnung
  übernehmen“, „Als neuen Entwurf kopieren“, „Stornorechnung erstellen“, „Entwurf löschen“ (Rechnung, KV), „lösen“
  (Rechnung und KV am Termin), „Vergessen“/„Löschen“ bei gemerkten Preisen, „Abmelden“ (Verwaltung, beide Apps)
- **Was man sah:** (beim Durchsehen) Nach dem Tippen passierte nichts Sichtbares, bis der Server fertig war,
  manchmal über eine Sekunde. Wer nochmal tippte, bekam zum Beispiel zwei Rechnungsentwürfe für denselben Kunden.
- **Ursache:** Ein schlichtes `<form action>` ruft die Server Action, aber ein gewöhnlicher `<button>` weiß nichts
  davon: kein Sperren, kein Hinweis. `Senden` (mit `useFormStatus`) war nur in `<Formular>` im Einsatz.
- **Behebung:** Diese Knöpfe sind jetzt `Senden` (Knopf-Gestalt) oder `Absenden` (Textlink, Menüpunkt). Beide
  funktionieren in jedem Formular, sperren während der Aktion und zeigen das. Gemerkte Preise und Pakete laufen
  über `<Formular ausblenden>`, die Zeile verschwindet sofort (Aktionen geben dafür ein `Ergebnis` zurück).
- **Muster:** `<form action={serverAction}>` und darin ein nacktes `<button>`. Dort immer `Senden`/`Absenden`
  nehmen.
- **Weitere Stellen:** übrige schlichte Formulare (Beleg-Editor, Kunde neu, Unterschrift, Datenübernahme, Kunde
  löschen, Login, Website: Buchung, Absage, Vorschlag, KV-Antwort, Auftrag erteilen, Bewerbung) haben eigene
  Anzeige über `useActionState`/`useFormStatus`. In Ordnung.

### 2026-11-22 · Handy-Apps zeigten nach dem Zurückkehren den alten Stand

- **Stand:** behoben
- **Wo:** Layouts von `/app`, `/team`, `/admin` (`src/components/auffrischen.tsx`)
- **Was man sah:** (beim Durchsehen) Eine Web-App vom Home-Bildschirm bleibt im Hintergrund offen. Öffnete man sie
  nach Stunden wieder, standen dort die Termine und Anfragen vom letzten Mal, bis man selbst eine Seite wechselte.
- **Ursache:** Nichts lud die Seite beim Zurückkommen neu; der Server liefert nur bei Navigation oder Aktion.
- **Behebung:** `<Auffrischen>` ruft `router.refresh()`, wenn die Seite länger als eine Minute verdeckt war.
  Eingaben und Scrollposition bleiben. Das deckt auch den Router-Cache ab (`staleTimes.dynamic` 30 s).
- **Muster:** Ein neuer Bereich mit eigenem Layout (eigene Web-App) ohne `<Auffrischen>`.
- **Weitere Stellen:** Website `(site)` bewusst ohne: Besucher bleiben nicht stundenlang auf einer Seite stehen,
  und dort ändert sich nichts, was sie sofort sehen müssten.

### 2026-11-22 · Website: Strich am rechten Rand der Leiste im Startbereich (Handy)

- **Stand:** behoben
- **Wo:** Startbereich in `src/app/(site)/page.tsx` (Leiste mit Adresse, Zeiten, Telefon, Termin)
- **Was man sah:** (beim Prüfen des neuen Startbereichs) Auf dem Telefon stand rechts neben „Heute“ ein
  senkrechter Strich ins Leere.
- **Ursache:** Tailwind 4 setzt bei `divide-x` den Rand **rechts** an jedes Kind außer dem letzten (v3: links an
  jedes außer dem ersten). Die beiden letzten Zellen sind auf dem Telefon `hidden`, also bekam die zweite, sichtbar
  letzte Zelle einen rechten Rand.
- **Behebung:** kein `divide-x`, sondern `border-l` an den Zellen ab der zweiten.
- **Muster:** `divide-x`/`divide-y` an einem Container, dessen letzte direkte Kinder je nach Breite ausgeblendet
  werden (`hidden md:…`). Dann den Rand an die Kinder selbst setzen.
- **Weitere Stellen:** alle `divide-`-Container gesucht: ausgeblendete Elemente sitzen dort nur innerhalb der
  Zeilen, nie als direktes Kind. Nichts zu tun. Nachtrag: `<Ausblenden als="li">` in `divide-y`-Listen
  (Einstellungen, gemerkte Preise, Anträge) blendet eine Zeile aus, solange die Aktion läuft. Ist es die letzte,
  steht unter der vorletzten kurz ein Strich, bis der Server die Liste neu schickt. Bewusst gelassen (weniger als
  eine Sekunde).

### 2026-11-22 · Werkstatt-App: WhatsApp am Termin öffnete eine falsche Nummer

- **Stand:** behoben
- **Wo:** `src/app/app/termine/[id]/page.tsx`, `whatsappHref` in `src/lib/format.ts`
- **Was man sah:** (beim Durchsehen bemerkt) Hatte der Kunde seine Nummer als `0049 171 …` oder `(0171) …`
  eingetragen, ging „WhatsApp“ an `49049171…` bzw. `0171…`, also an niemanden.
- **Ursache:** Der Aufrufer rechnete die Nummer selbst um (`telefon.replace(/^0/, "49")`), nur für die Form
  „0171 …“. `telHref` daneben kannte schon alle Formen, `whatsappHref` nicht.
- **Behebung:** `whatsappHref` rechnet wie `telHref` (+, 00, führende 0), der Aufrufer übergibt die Nummer
  unverändert. Test in `src/lib/format.test.ts`.
- **Muster:** Eingaben von Kunden (Telefon, Kennzeichen, E-Mail) am Aufrufer mit einem kleinen `replace`
  zurechtgebogen statt in der gemeinsamen Hilfsfunktion; dann fehlen die Formen, an die der Aufrufer nicht dachte.
- **Weitere Stellen:** übrige `whatsappHref`-Aufrufe (Website, mobile Leiste) geben die Firmennummer aus den
  Einstellungen; die profitieren mit, falls dort `0…` steht. Andere Umrechnungen von Telefonnummern am Aufrufer
  nicht gefunden (`grep "replace(/^0"`). 2026-12-01 (beim Bau der Geräteverwaltung): `tel:` direkt aus der
  Kundennummer ohne `telHref` in der Kundenspalte des Postfachs (`src/components/mail/lesen.tsx`), mitbehoben;
  neue Telefonlinks bei Partnern, Verträgen und Ansprechpartnern gehen alle über `telHref`
  (`grep -rn 'href={\`tel:' src` findet keine mehr).

### 2026-11-22 · Kalender: Zurück, Eintragen und Löschen landeten bei „Termine“, der Kalender vergaß die Woche

- **Stand:** behoben
- **Wo:** `src/app/admin/(panel)/termine/[id]/page.tsx`, `termine/neu`, `loeschenAktion`/`eintragenAktion`
  (`src/lib/aktionen/termine.ts`), `src/components/admin/nav.tsx`
- **Was man sah:** Aus dem Kalender einen Termin geöffnet oder eingetragen, dann „Zurück“: man war unter
  „Termine“. Nach dem Löschen ebenso. Das Menü markierte schon beim Öffnen „Termine“, und ein Klick auf
  „Kalender“ zeigte wieder die aktuelle Woche statt der vorher angesehenen. Gemeldet vom Betreiber.
- **Ursache:** Rücksprung und Weiterleitung waren fest auf die Liste verdrahtet (`zurueck={{ href: "/admin/termine" }}`,
  `redirect("/admin/termine")`). „Termin eintragen“ kannte den Kalender nur bis zum Speichern (`?kalender=`),
  danach ging die Herkunft verloren. Das Menü leitete „aktiv“ nur aus dem Pfad ab.
- **Behebung:** Die Kalenderansicht reist als `?kal=…` mit (`src/lib/kalender-ansicht.ts`): an Terminlinks im
  Kalender, durch „Termin eintragen“ (verstecktes Feld) und den Werkstattauftrag bis zurück. Löschen springt mit
  `kal` in den Kalender, das Menü markiert dann „Kalender“. „Kalender“ im Menü führt zur zuletzt angesehenen
  Ansicht (je Tab, nur am selben Tag, `src/lib/hooks/kalender-merken.ts`).
- **Muster:** Eine Seite, die man von mehreren Stellen erreicht, mit festem „Zurück“ oder festem `redirect` nach
  Speichern/Löschen. Woher man kam, muss mitreisen (Suchparameter, bei Formularen als verstecktes Feld) und auch
  die Weiterleitung nach der Aktion überleben.
- **Weitere Stellen:** gesucht: Die übrigen Detailseiten der Verwaltung (Rechnungen, Kostenvoranschläge, Kunden …)
  haben ein festes „Zurück“ zur eigenen Liste, man erreicht sie aber fast nur von dort. Offen: ein Termin, den man
  von der Kundenakte oder der Übersicht öffnet, führt weiter zu „Termine“ zurück, eine Rechnung aus dem Termin zu
  „Rechnungen“.

### 2026-11-22 · Kundenlink Kostenvoranschlag: Inhalt am PC nur ein schmaler Streifen

- **Stand:** behoben
- **Wo:** `src/app/(site)/k/[token]/page.tsx` und `loading.tsx`
- **Was man sah:** Auf großen Bildschirmen stand der Kostenvoranschlag für den Kunden in einer sehr schmalen
  Spalte, Texte brachen nach wenigen Wörtern um. Gemeldet vom Betreiber („Fehler in der PC-Ansicht“).
- **Ursache:** `rand max-w-3xl` auf demselben Element. `rand` rechnet ab 1280 px den seitlichen Abstand aus der
  Fensterbreite (`(100vw - 80rem) / 2`), `max-w-3xl` begrenzt aber die ganze Box samt Abstand auf 48rem. Bei
  1920 px bleiben dem Inhalt etwa 128 px.
- **Behebung:** `rand pb-24 *:max-w-3xl`: der Abstand gilt für die volle Breite, die Spaltenbreite für die Kinder.
- **Muster:** `rand` (oder sonst ein Abstand aus `vw`) zusammen mit `max-w-*` auf einem Element. Die Breite muss
  innen begrenzt werden, nicht an der Box mit dem Abstand.
- **Weitere Stellen:** gleich gesucht: Terminseite `t/[token]` (Seite und Laden), Impressum, AGB, Datenschutz
  hatten dasselbe, alle mitbehoben. Sonst nirgends.

### 2026-11-22 · Trennstrich über „Erinnerung per Push“ lief auf halber Schrifthöhe neben der Überschrift

- **Stand:** behoben
- **Wo:** `src/components/admin/notizen.tsx`, `src/app/globals.css`
- **Was man sah:** Die Linie über dem Erinnerungsteil einer Notiz begann erst rechts neben „Erinnerung per Push“,
  mitten auf Höhe der Schrift, statt sauber darüber. Gemeldet vom Betreiber.
- **Ursache:** `fieldset` mit `border-t` und `legend`: Der Browser setzt die erste Legende in die Rahmenlinie.
- **Behebung:** zentral in `globals.css`: `fieldset:where(.border-t) > legend` als `float` über die ganze Breite
  (dann gewöhnlicher Inhalt unter der Linie, im Raster ganze Zeile); `mb-2` an den Legenden entfällt, den Abstand
  gibt das Raster.
- **Muster:** `fieldset` mit Rahmen oder `border-t` und einer `legend` darin.
- **Weitere Stellen:** Einstellungen (Stundensätze, Kostenvoranschläge, Werkstattaufträge) hatten dasselbe und
  sind über die zentrale Regel mitbehoben. Übrige `legend` stehen in fieldsets ohne Rahmen: in Ordnung.

### 2026-11-22 · Mitarbeiter: „Nimmt Aufträge an“ klang nach Entscheidung der Person, neue Mitarbeiter fehlten in der Planung

- **Stand:** behoben
- **Wo:** `src/app/admin/(panel)/mitarbeiter/page.tsx` (Fähigkeiten, Wochenplan, Personen), `…/mitarbeiter/[id]/page.tsx`,
  `src/lib/aktionen/team.ts` (`einladen`, `profilSpeichern`), `src/app/admin/(panel)/kalender/page.tsx`
- **Was man sah:** Unter *Fähigkeiten* stand „Noch niemand nimmt Aufträge an“, im Wochenplan „nimmt keine Aufträge“.
  Das liest sich, als müssten die Angestellten selbst zusagen. Gemeldet vom Betreiber: Wer Aufträge bekommt,
  entscheidet die Werkstatt.
- **Ursache:** Der Schalter `nimmt_auftraege` war eine freie Einstellung je Person mit Standard „aus“ (Migration
  `mitarbeiterplanung`) und wurde in der Oberfläche als Tätigkeit der Person beschriftet. Wer beim Einladen das
  Häkchen vergaß, fehlte still in Planung, Website-Terminen und Fähigkeiten.
- **Behebung:** Rolle Mitarbeiter ist immer planbar (`istPlanbar`, beim Speichern gesetzt, bestehende per Migration
  `team_werkstatt` nachgezogen); nur Inhaber und Büro werden zugeschaltet („In der Werkstatt einplanen“). Texte
  sprechen von „eingeplant“. Das Büro darf mitplanen (Recht `team`), Personalsachen bleiben beim Inhaber (`personal`).
- **Muster:** Ein Schalter, der eine Entscheidung des Betriebs über eine Person speichert, mit Standard „aus“ und
  einer Beschriftung im Aktiv der Person („nimmt an“, „macht mit“). Folgen: Neue Personen fallen still heraus, und
  die Oberfläche legt nahe, die Person entscheide selbst.
- **Weitere Stellen:** alle Texte mit „nimmt … an“ / „annimmt“ gesucht: Kalender (Leertext, Kommentar),
  `planung.ts`, `termine.ts` (Kommentare) mitgeändert. `zeiterfassung` ist ebenfalls ein Schalter mit Standard „aus“,
  dort ist „aus“ aber gewollt (nicht jeder stempelt) und die Beschriftung spricht vom Betrieb: gelassen.

### 2026-11-22 · Stornierte Rechnung forderte im PDF und in der Mail weiter zur Zahlung auf

- **Stand:** behoben
- **Wo:** `src/lib/rechnung/pdf.tsx` (GiroCode, Zahlungstext), `src/lib/rechnung/rechnungen.ts` (`versenden`)
- **Was man sah:** Das PDF einer stornierten, unbezahlten Rechnung (Verwaltung, Kunden-Link `/r/…`, DATEV-ZIP)
  zeigte weiter „Bitte überweisen Sie …“ mit QR-Code, ohne Hinweis auf das Storno. „Erneut senden“ schickte
  dazu „Zahlbar bis“ und die Bankverbindung.
- **Ursache:** PDF und Mail fragten nur `storno` (ist selbst eine Stornorechnung) und `bezahlt` ab. Der Status
  `storniert` des Originals kam in der Entscheidung „Zahlung anfordern?“ nicht vor.
- **Behebung:** PDF bekommt `storniert` (durch welche Stornorechnung, ersetzt durch welche Fassung) und zeigt
  dann einen Vermerk statt Zahlungsteil und QR-Code; die Mail fordert nur noch bei `status === "gestellt"` und
  offenem Betrag zur Zahlung auf. Gefunden beim Bau der Rechnungskorrektur.
- **Muster:** Eine Entscheidung „muss der Kunde noch zahlen?“ aus einzelnen Merkmalen (`!storno && !bezahlt`)
  statt positiv aus dem Status (`gestellt`) und dem offenen Betrag (`offenerBetrag`). Neue Status (storniert,
  verrechnet) fallen dann durch.
- **Weitere Stellen:** Werkstatt-App am Termin (`offene` schließt `storniert` aus), Kundenseite `t/[token]`
  (zeigt nur den Link aufs PDF, jetzt mit Vermerk), offene Summen in Startseite und Werkstatt-App (zählen nur
  `gestellt`, ziehen jetzt Verrechnetes über `offenerBetrag` ab): in Ordnung. Bewusst gelassen: Die Summe
  „offen“ enthält Stornorechnungen (Status `gestellt`, negativ), das war schon vorher so gewollt. Nachtrag 2026-11-23: bei unbezahltem Original falsch, siehe Eintrag
  „Stornorechnung zählt als offener Posten“.

### 2026-11-22 · Verwaltung: dunkle linke Leiste stand manchmal versetzt

- **Stand:** behoben
- **Wo:** `src/app/admin/(panel)/layout.tsx` (Seitenleiste ab `lg`)
- **Was man sah:** Der dunkle Balken links scrollte ein Stück mit oder war verschoben, vor allem auf dem iPad.
- **Ursache:** Die Leiste war `sticky top-0` mit `h-dvh`. Sticky federt beim Überscrollen (Gummiband in Safari)
  mit, und `dvh` ändert sich, sobald die Adressleiste ein- oder ausfährt. Dann passten Höhe und Lage nicht mehr.
  War das Menü höher als das Fenster, lief es zusätzlich über den dunklen Grund hinaus.
- **Behebung:** ab `lg` `fixed inset-y-0 left-0 w-60` mit `overflow-y-auto overscroll-contain`, die Hülle hält mit
  `lg:pl-60` den Platz frei.
- **Muster:** Elemente, die den ganzen Bildschirm hoch stehen sollen, mit `sticky` plus `h-dvh`/`h-screen`/`100vh`.
  Besser `fixed inset-y-0`. Außerdem: feste Höhe ohne `overflow-y-auto`, wenn der Inhalt länger sein kann.
- **Weitere Stellen:** übrige `sticky`-Elemente geprüft (Kopfzeilen der Handy-Apps, Leisten in Beleg-Editor,
  Buchung, Rechnungsauswahl, Tabellenkopf Mitarbeiter): keines hat eine Höhe aus `dvh`, nichts zu tun.

### Älter (aus Kommentaren im Code nachgetragen) · Handy-Apps: Tab-Leiste über hellem Streifen

- **Stand:** behoben
- **Wo:** `src/app/app/layout.tsx`, `src/app/team/layout.tsx`, `src/app/globals.css` (`.handy-app`)
- **Was man sah:** Auf dem Home-Bildschirm hing die Tab-Leiste unten abgeschnitten über einem hellen Streifen.
- **Ursache:** iOS 26 meldet die Fensterhöhe einer Web-App um die Statusleiste zu klein, solange die Seite kürzer
  ist als der Bildschirm (WebKit-Fehler 301108); mit `statusBarStyle: "black-translucent"` noch verstärkt.
- **Behebung:** `statusBarStyle: "default"`, in `display-mode: standalone` Mindesthöhe
  `min(100lvh, calc(100% + env(safe-area-inset-top)))`, kein Nachfedern (`overscroll-behavior-y: none`).
- **Muster:** neue Web-App-Bereiche (eigenes `layout.tsx` mit `appleWebApp`) brauchen dieselbe Hülle
  `.handy-app min-h-dvh` und `statusBarStyle: "default"`.
- **Weitere Stellen:** Werkstatt- und Team-App haben beides.

### Älter (aus Kommentaren im Code nachgetragen) · Tab-Leiste: helle Lücke beim Nachfedern

- **Stand:** behoben
- **Wo:** `src/components/mobil/leiste.tsx`
- **Was man sah:** Beim Ziehen über das Seitenende schien unter der dunklen Leiste der helle Grund durch.
- **Ursache:** Unter einer `fixed bottom-0`-Leiste ist beim Gummiband-Effekt nichts in ihrer Farbe.
- **Behebung:** `after:absolute after:top-full after:h-32 after:bg-inherit` setzt die Farbe nach unten fort.
- **Muster:** jede farbige Leiste, die unten am Rand klebt.
- **Weitere Stellen:** keine weitere solche Leiste bekannt.

## Stolpersteine beim Prüfen (kein Fehler im Code)

- `npm run typecheck` meldet „Cannot find module '@/assets/….jpg'“, wenn `next-env.d.ts` fehlt (steht in
  `.gitignore`, entsteht erst bei `npm run dev` oder `npm run build`). Vorher einmal bauen oder dev starten.
