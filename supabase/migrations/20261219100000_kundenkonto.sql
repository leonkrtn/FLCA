-- Kundenkonto, Fahrzeugschein, mehr Fahrzeugdaten, Formulare am Auftrag, Einlagerung mit Fotos und RDKS,
-- Treueprogramm (Stufen, Punkte, Prämien) und die Grundlage für Anzahlungen (Stripe, noch ausgeschaltet).
--
-- Ohne diese Migration läuft alles wie bisher: Die neuen Bereiche melden „Migration fehlt“ bzw. bleiben leer.

-- ---------------------------------------------------------------------------
-- Fahrzeuge: mehr Daten aus dem Fahrzeugschein (Zulassungsbescheinigung Teil I)
-- ---------------------------------------------------------------------------
alter table public.fahrzeuge
  -- Feld P.5 / Motorkennbuchstaben (z. B. „CAYC“), nötig für Teile und Ölmenge
  add column if not exists motorcode text not null default '',
  add column if not exists leistung_kw integer,
  add column if not exists hubraum_ccm integer,
  add column if not exists kraftstoff text not null default '' check (kraftstoff in ('', 'benzin', 'diesel', 'hybrid', 'elektro', 'gas')),
  -- Monat der nächsten Hauptuntersuchung als „JJJJ-MM“
  add column if not exists hu_faellig text not null default '',
  add column if not exists getriebe text not null default '' check (getriebe in ('', 'schalter', 'automatik')),
  add column if not exists antrieb text not null default '' check (antrieb in ('', 'front', 'heck', 'allrad')),
  add column if not exists farbcode text not null default '',
  add column if not exists oel_spezifikation text not null default '',
  -- Bild des Fahrzeugscheins im privaten Speicher „fahrzeugscheine“. Bleibt nur, bis das Büro die Daten
  -- übertragen hat (Knopf in der Kundenakte), spätestens 90 Tage (Takt).
  add column if not exists schein_pfad text,
  add column if not exists schein_am timestamptz,
  -- Bitte um den Fahrzeugschein per Mail (Knopf in der Verwaltung): Link /fahrzeugschein/<token>
  add column if not exists schein_token text unique,
  add column if not exists schein_angefragt_am timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fahrzeugscheine', 'fahrzeugscheine', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- PDFs von Prüfgeräten (Achsvermessung, AU) liegen neben den Fotos
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
where id = 'auftragsfotos';

-- ---------------------------------------------------------------------------
-- Formulare am Auftrag: Protokolle von Achsvermessung, AU, Fehlerspeicher usw. als Foto oder PDF
-- ---------------------------------------------------------------------------
create table if not exists public.auftrag_formulare (
  id uuid primary key default gen_random_uuid(),
  termin_id uuid not null references public.termine (id) on delete cascade,
  -- Art aus Einstellungen → Formulare (Text, damit eine umbenannte Art alte Einträge nicht verliert)
  art text not null default '',
  pfad text not null,
  -- Erscheint auf der Terminseite und im Kundenkonto
  fuer_kunde boolean not null default false,
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists auftrag_formulare_termin_idx on public.auftrag_formulare (termin_id, erstellt_am);

-- ---------------------------------------------------------------------------
-- Einlagerung: Fotos (mindestens eines beim Anlegen) und Reifendruckkontrolle
-- ---------------------------------------------------------------------------
create table if not exists public.einlagerung_fotos (
  id uuid primary key default gen_random_uuid(),
  einlagerung_id uuid not null references public.einlagerungen (id) on delete cascade,
  -- Im privaten Speicher „auftragsfotos“ unter einlagerung/
  pfad text not null,
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists einlagerung_fotos_idx on public.einlagerung_fotos (einlagerung_id, erstellt_am);

alter table public.einlagerungen
  -- null = nicht angegeben (alte Einlagerungen); neue müssen ja oder nein haben
  add column if not exists rdks_vorhanden boolean,
  -- Hersteller bzw. Typ, z. B. „Original VDO 433 MHz“
  add column if not exists rdks_typ text not null default '',
  -- Je Rad: { "vl": { "id": "…", "zustand": "ok" | "batterie" | "defekt" | "" }, "vr": …, "hl": …, "hr": … }
  add column if not exists rdks jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Kundenkonto: Anmeldung per Code an die E-Mail (Supabase Auth). Ein Konto gehört zu genau einem Kunden.
-- ---------------------------------------------------------------------------
alter table public.kunden
  add column if not exists konto_id uuid unique references auth.users (id) on delete set null,
  -- Ab hier zählen Besuche und Punkte im Treueprogramm
  add column if not exists konto_seit timestamptz;

-- Kundenkonten sind keine Mitarbeiter: kein Eintrag in profile, sonst erschienen sie in Personenlisten.
-- Kundenkonten legt nur der Server an, mit app_metadata.art = 'kunde' (src/lib/konto/anmeldung.ts).
create or replace function public.neues_profil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'art', '') = 'kunde' then
    return new;
  end if;
  insert into public.profile (id, name, email, rolle)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.email, ''),
    (new.raw_app_meta_data ->> 'rolle')::public.rolle
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Anzahlung je Leistung (null = Standard aus Einstellungen → Anzahlung, 0 = keine)
-- ---------------------------------------------------------------------------
alter table public.leistungen add column if not exists anzahlung_cent integer check (anzahlung_cent is null or anzahlung_cent >= 0);

-- ---------------------------------------------------------------------------
-- Zahlungen über den Zahlungsanbieter (Anzahlung oder voller Betrag vorab)
-- ---------------------------------------------------------------------------
create table if not exists public.zahlungen (
  id uuid primary key default gen_random_uuid(),
  termin_id uuid references public.termine (id) on delete set null,
  kunde_id uuid references public.kunden (id) on delete set null,
  -- Kundenlink /z/<token>
  token text not null unique default public.zufallstoken(),
  -- Was verlangt ist; gezahlt wird wahlweise mehr (voller Festpreis)
  anzahlung_cent integer not null check (anzahlung_cent >= 0),
  -- Voller Betrag, wenn alle Leistungen Festpreise haben; sonst null (nur Anzahlung möglich)
  voll_cent integer,
  betrag_cent integer,
  art text check (art in ('anzahlung', 'voll')),
  status text not null default 'offen' check (status in ('offen', 'bezahlt', 'erstattet', 'einbehalten', 'verrechnet', 'verfallen')),
  anbieter text not null default 'stripe',
  -- Checkout-Sitzung und Zahlung beim Anbieter
  sitzung_id text,
  zahlung_ref text,
  faellig_bis timestamptz,
  bezahlt_am timestamptz,
  erstattet_am timestamptz,
  erstattung_ref text,
  rechnung_id uuid references public.rechnungen (id) on delete set null,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index if not exists zahlungen_termin_idx on public.zahlungen (termin_id);
create index if not exists zahlungen_offen_idx on public.zahlungen (faellig_bis) where status = 'offen';
drop trigger if exists zahlungen_aktualisiert on public.zahlungen;
create trigger zahlungen_aktualisiert before update on public.zahlungen for each row execute function public.aktualisiert_setzen();

-- ---------------------------------------------------------------------------
-- Treueprogramm: Punkte (Gutschrift für bezahlte Rechnungen, Einlösen für Prämien) nur mit Kundenkonto
-- ---------------------------------------------------------------------------
create table if not exists public.praemien (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  beschreibung text not null default '',
  punkte integer not null check (punkte > 0),
  -- Optional die Leistung aus der Preisliste, die es dafür gibt
  leistung_id uuid references public.leistungen (id) on delete set null,
  aktiv boolean not null default true,
  sortierung integer not null default 0,
  erstellt_am timestamptz not null default now()
);

create table if not exists public.praemien_einloesungen (
  id uuid primary key default gen_random_uuid(),
  kunde_id uuid not null references public.kunden (id) on delete cascade,
  praemie_id uuid references public.praemien (id) on delete set null,
  -- Name und Punkte zum Zeitpunkt des Einlösens (die Prämie kann sich später ändern)
  name text not null,
  punkte integer not null,
  -- Kurzer Code, den der Kunde in der Werkstatt nennt
  code text not null unique,
  status text not null default 'offen' check (status in ('offen', 'eingeloest', 'storniert')),
  termin_id uuid references public.termine (id) on delete set null,
  erledigt_von uuid references public.profile (id) on delete set null,
  erledigt_am timestamptz,
  erstellt_am timestamptz not null default now()
);
create index if not exists praemien_einloesungen_kunde_idx on public.praemien_einloesungen (kunde_id, status);

create table if not exists public.treue_buchungen (
  id uuid primary key default gen_random_uuid(),
  kunde_id uuid not null references public.kunden (id) on delete cascade,
  -- positiv = Gutschrift, negativ = Einlösen, Rücknahme
  punkte integer not null,
  art text not null check (art in ('rechnung', 'einloesung', 'rueckgabe', 'storno', 'korrektur')),
  rechnung_id uuid references public.rechnungen (id) on delete set null,
  einloesung_id uuid references public.praemien_einloesungen (id) on delete set null,
  text text not null default '',
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists treue_buchungen_kunde_idx on public.treue_buchungen (kunde_id, erstellt_am);
-- Je Rechnung gleicht `punkteAbgleichen` (src/lib/treue/daten.ts) die Summe ab: bezahlt = Punkte, sonst 0.
create index if not exists treue_buchungen_rechnung_idx on public.treue_buchungen (rechnung_id) where rechnung_id is not null;

-- Satz zu Punkten und Stufe, beim Stellen festgehalten und im PDF unten gedruckt
alter table public.rechnungen add column if not exists treue_hinweis text not null default '';

-- ---------------------------------------------------------------------------
-- Zugriff nur serverseitig (wie alle Tabellen)
-- ---------------------------------------------------------------------------
alter table public.auftrag_formulare enable row level security;
revoke all on public.auftrag_formulare from anon, authenticated;
alter table public.einlagerung_fotos enable row level security;
revoke all on public.einlagerung_fotos from anon, authenticated;
alter table public.zahlungen enable row level security;
revoke all on public.zahlungen from anon, authenticated;
alter table public.praemien enable row level security;
revoke all on public.praemien from anon, authenticated;
alter table public.praemien_einloesungen enable row level security;
revoke all on public.praemien_einloesungen from anon, authenticated;
alter table public.treue_buchungen enable row level security;
revoke all on public.treue_buchungen from anon, authenticated;
