# Ziel

Seitenwechsel am Handy (Werkstatt-App und Team-App) sollen sich sofort anfühlen, ohne Abstriche bei Aktualität, Funktion und Zugriffsprüfung.

- **Kennzahl:** Mittelwert der Zeit vom Tippen bis zum ersten Bild, in dem die Zielseite fertig dasteht (Adresse stimmt, kein Ladegerüst, neue Überschrift), über 27 feste Seitenwechsel im iPhone-Format (19 in der Werkstatt-App, 8 in der Team-App).
- **Delusionaler Zielwert:** unter 20 ms (gut ein Bild auf dem Bildschirm; Ausgangswert ist das Zwölffache)
- **Messbefehl (fest, nie ändern):** `S/bank/messen.sh <gebaute App> <Bezeichnung> 1` mit `S=/tmp/claude-0/s/493704303830/scratchpad`. Prüfsummen (sha256): `seitenwechsel.js` 41fb9cf47a552937b83638db4d7cb6b0a8096fa757cbecec6ae4dfd3d0534f2a, `messen.sh` 69292a7f941c8d7c6d9e4db893585bae8e4f11b86fd0667b74d6f1c62148118c
- **Bauen:** `S/bank/bauen.sh` kopiert den Arbeitsstand nach `S/bank/neu` und baut ihn dort (dazu Lint und Tests); `S/bank/basis` ist der gebaute Ausgangsstand.
- **Bedingungen:** eigene Datenbank mit Testdaten, 1 s Pause vor jedem Tipp, Tippdauer 80 ms, Mobilfunk 10 Mbit/s. Laufzeiten laut `vercel.json`: Server in Frankfurt (`fra1`) 25 ms je Datenbankabfrage und 60 ms Mobilfunk, Server in Dublin (`dub1`) 2 ms und 85 ms. Das sind Annahmen, keine Messwerte aus dem Betrieb.
- **Ausgangswert:** 232 ms (Stand `main` 2ece503; Median 332, p90 410, max 549)

# Radikale Ansätze

1. Arbeit vor den Tipp legen: Tabs, „zurück“ und sichtbare Ziele ganz vorladen, alles Übrige beim Berühren.
2. Server neben die Datenbank stellen (Dublin statt Frankfurt, die Datenbank steht in Irland).
3. Abfragen weglassen oder gleichzeitig stellen (Anmeldung, Profil, Einstellungen liefen nacheinander).
4. Die 300 ms umgehen, die React nach jedem Ladegerüst abwartet: Der Inhalt muss da sein, bevor das Gerüst kommt.

# Protokoll

| Runde | Änderung | Messwert | Fortschritt |
|---|---|---|---|
| 0 | Ausgangswert | 232 ms | |
| 1 | Tabs, „zurück“ und sechs sichtbare Ziele ganz vorladen, Rest beim Berühren | 43 ms | −81 % |
| 2 | Datensätze zuerst statt Links im Kopf; Server in Dublin; Anmeldung, Profil und Einstellungen gleichzeitig | 26 ms | −40 % |
| 3 | Vorladen 30 statt 150 ms nach dem Öffnen (zurückgenommen) | 31 ms | keiner |
| 4 | Tabs zusätzlich über den Link mit Vorrang (zurückgenommen) | 29 ms | keiner |
| 5 | Versuch ohne das weiche Einblenden (nicht übernommen) | 28 ms | keiner |
| 6 | Endstand von Runde 2 plus Tests, neu gebaut; Prüfer: NICHT BESTANDEN (Daten bis 60 s alt) | 31 ms | keiner |
| Ende | Behoben: Geöffnete Seiten mit Daten älter als 10 s frischen sich sofort im Hintergrund auf | 31 ms | −87 % gegenüber dem Ausgangswert |

Zwei Läufe desselben Stands schwanken um etwa ±4 ms. Laut Profil besteht der Rest aus dem Aufbau der neuen Seite im Browser und dem Warten auf das nächste Bild.

# Ergebnis

Erreicht: 31 ms von 20 ms (Ausgangswert 232 ms). Zielwert verfehlt, drei Runden in Folge ohne Verbesserung, alle Ansätze versucht.

- Ansatz 4 ist nur über Ansatz 1 gelöst: Wer schneller tippt, als vorgeladen wird, sieht weiter erst das Gerüst und den Inhalt nach rund 350 ms. Mit 150 ms Pause statt 1 s: 109 bis 128 ms im Mittel, vorher 263 ms.
- Aktualität: Beim Öffnen sind Daten höchstens 10 s alt, sonst steht der neue Stand nach 0,3 bis 0,5 s da (gemessen). Vorher: erster Besuch immer frisch, erneuter Besuch bis 30 s alt.
- Der Gewinn kommt vom Vorladen. Mit Frankfurter Laufzeiten maß der erste Prüfer denselben Mittelwert (31 ms); die Region hilft nur, wo noch nichts vorgeladen ist.
- Abstriche: Sind die Daten beim Öffnen jünger als 10 s, bleibt dieser Stand stehen, solange die Seite offen ist. Und der Server hat mehr zu tun: Für denselben Weg (10 Wechsel in 60 s) zählte der Prüfer 170 bis 175 statt 107 Anfragen und 4723 statt 2005 Transaktionen in der Datenbank.
- Prüfer: 1. Lauf NICHT BESTANDEN (Datenalter, siehe Runde 6), 2. Lauf **BESTANDEN** (31 ms gemessen). Danach nur noch geändert: Rückrufe früherer Seiten laufen über die offene Seite, erneut gemessen und getestet.
