-- App-Nutzung.
--
-- Hält fest, wie Verwaltung, Werkstatt-App und Team-App bedient werden: Seiten mit Ladezeit und sichtbarer Zeit,
-- Klicks auf Knöpfe, Links und Reiter, Tippen ins Leere, das erste angetippte Feld eines Formulars, Server Actions
-- mit Dauer und Ergebnis und Programmfehler im Browser. Nie Eingaben, nie Inhalte von Listen (src/lib/nutzung/).
-- Personen stehen nur als Pseudonym darin („P-3f2a9c“), dazu die Rolle. Ausgewertet und als Datei heruntergeladen
-- unter Einstellungen → App-Nutzung; der Takt löscht Einträge nach 90 Tagen.
--
-- Ohne diese Migration läuft alles weiter, es wird nur nichts gespeichert.

create table if not exists public.nutzung (
  id bigint generated always as identity primary key,
  am timestamptz not null default now(),
  -- Zufällige Kennung je Tab bzw. je Start der Web-App
  sitzung text not null,
  -- Zufällige Kennung je Seitenaufruf: verbindet Klicks, Eingaben und Server Actions mit ihrer Seite
  aufruf text,
  person text,
  rolle text,
  bereich text not null check (bereich in ('admin', 'app', 'team')),
  art text not null check (art in ('seite', 'verlassen', 'klick', 'tot', 'eingabe', 'aktion', 'fehler')),
  -- Pfad ohne Kennungen: /admin/kunden/[id]
  pfad text not null,
  ziel text,
  dauer_ms integer,
  daten jsonb not null default '{}'::jsonb
);

create index if not exists nutzung_am_idx on public.nutzung (am);

-- ---------------------------------------------------------------------------
-- Zugriff nur serverseitig (wie alle Tabellen)
-- ---------------------------------------------------------------------------
alter table public.nutzung enable row level security;
revoke all on public.nutzung from anon, authenticated;
