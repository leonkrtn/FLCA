-- Widerrufsfunktion nach § 356a BGB (Pflicht seit 19.06.2026): Was Kunden über „Vertrag widerrufen“ auf der
-- Website erklären, mit Eingangszeitpunkt als Nachweis. Geschrieben nur von src/lib/widerruf.ts.
--
-- Ohne diese Migration geht der Widerruf trotzdem durch (Bestätigungsmail an den Kunden, Hinweis ans Büro); nur
-- das Festhalten in der Datenbank fehlt und steht im Fehlerprotokoll.

create table if not exists public.widerrufe (
  id uuid primary key default gen_random_uuid(),
  -- Zugang der Erklärung (§ 356a Abs. 4 BGB: Datum und Uhrzeit stehen in der Eingangsbestätigung)
  eingang_am timestamptz not null default now(),
  -- Angaben nach § 356a Abs. 2 BGB, so wie der Kunde sie abgeschickt hat
  name text not null,
  vertrag text not null,
  email text not null,
  termin_id uuid references public.termine (id) on delete set null,
  kunde_id uuid references public.kunden (id) on delete set null,
  -- Was die App selbst erledigt hat (erstattet, abgesagt) oder was das Büro von Hand klären muss
  ergebnis text not null default '',
  erstellt_am timestamptz not null default now()
);
create index if not exists widerrufe_termin_idx on public.widerrufe (termin_id) where termin_id is not null;
create index if not exists widerrufe_eingang_idx on public.widerrufe (eingang_am desc);

-- ---------------------------------------------------------------------------
-- Zugriff nur serverseitig (wie alle Tabellen)
-- ---------------------------------------------------------------------------
alter table public.widerrufe enable row level security;
revoke all on public.widerrufe from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Einstellungen: zwei alte Standardtexte, die gespeichert sind, auf den neuen Stand (nur wenn unverändert)
-- ---------------------------------------------------------------------------
-- Impressum: gesetzliche Berufsbezeichnung statt der Kurzform (§ 5 Abs. 1 Nr. 5 DDG)
update public.einstellungen
set daten = jsonb_set(daten, '{firma,titel}', to_jsonb('Kraftfahrzeugtechnikermeister'::text)), aktualisiert_am = now()
where id = 1 and daten #>> '{firma,titel}' = 'Kfz-Meister';

-- Festpreis-Hinweis: Ein Festpreis, der „für den üblichen Aufwand“ gilt, liest sich wie einer, der steigen kann
update public.einstellungen
set daten = jsonb_set(
    daten,
    '{buchung,mehrkostenHinweis}',
    to_jsonb('Der Festpreis gilt verbindlich für die beschriebene Leistung. Zeigt sich bei der Arbeit, dass zusätzlich etwas nötig ist (zum Beispiel festgerostete Schrauben oder verschlissene Teile), nennen wir Ihnen vorher den Preis. Ohne Ihre Zustimmung berechnen wir nichts zusätzlich.'::text)
  ),
  aktualisiert_am = now()
where id = 1
  and daten #>> '{buchung,mehrkostenHinweis}' = 'Festpreise gelten für den üblichen Aufwand. Zeigt sich bei der Arbeit, dass mehr nötig ist (zum Beispiel festgerostete Schrauben oder verschlissene Teile), sprechen wir vorher mit Ihnen. Ohne Ihre Zustimmung berechnen wir nichts zusätzlich.';
