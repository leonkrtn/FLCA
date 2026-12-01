-- Geräteverwaltung, Partner und Eingangsrechnungen.
--
-- Geräte: alles, was der Betrieb besitzt, mietet oder least (Werkstatttechnik, IT, Werkzeug, Fahrzeuge,
-- Einrichtung). Je Gerät Stammdaten, Anschaffung mit Abschreibung, Prüfungen, Wartung und Pflege (eine Tabelle
-- „Aufgaben“ mit Intervall), Störungen (Schaden oder Defekt; ein Defekt wirkt auf die Terminplanung),
-- Software-Stand, Verträge (Garantie, Wartung, Service, Versicherung, Lizenz), Dokumente, Ausgabe an Personen,
-- Unterweisungen und ein frei änderbarer Verlauf.
-- Partner: Lieferanten, Hersteller, Servicetechniker, Prüfer, Softwareanbieter, Leasinggeber, Versicherer.
-- Eingangsrechnungen: Belege der Partner mit Positionen, je Position wahlweise einem Gerät zugeordnet; gehen in
-- den DATEV-Export.
--
-- Status eines Geräts wird nie gespeichert, sondern ergibt sich: außer Betrieb = offene Störung mit Art „defekt“,
-- ausgemustert = abgang_am gesetzt (siehe Fehlerbuch „Zustandsschalter als einfaches Feld“).

-- ---------------------------------------------------------------------------
-- Partner
-- ---------------------------------------------------------------------------

create table if not exists public.partner (
  id uuid primary key default gen_random_uuid(),
  nummer integer generated always as identity (start with 1) unique,
  name text not null check (btrim(name) <> ''),
  -- lieferant, hersteller, service, pruefer, software, leasing, versicherung, sonstiges
  rollen text[] not null default '{}',
  strasse text not null default '',
  plz text not null default '',
  ort text not null default '',
  telefon text not null default '',
  hotline text not null default '',
  email text not null default '',
  website text not null default '',
  -- Mails von dieser Domain (z. B. „bosch.com“) gehören zum Partner, auch von Adressen, die nicht eingetragen sind
  mail_domain text not null default '',
  -- Unsere Kundennummer beim Partner
  kundennummer text not null default '',
  ust_id text not null default '',
  iban text not null default '',
  -- Kreditorenkonto für DATEV; leer = Sammelkonto aus den Einstellungen
  kreditor_nr text not null default '',
  notiz text not null default '',
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index if not exists partner_name_idx on public.partner (lower(name));

drop trigger if exists partner_aktualisiert on public.partner;
create trigger partner_aktualisiert before update on public.partner for each row execute function public.aktualisiert_setzen();

create table if not exists public.partner_kontakte (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partner (id) on delete cascade,
  name text not null default '',
  funktion text not null default '',
  telefon text not null default '',
  email text not null default '',
  notiz text not null default '',
  sortierung integer not null default 0,
  erstellt_am timestamptz not null default now()
);
create index if not exists partner_kontakte_partner_idx on public.partner_kontakte (partner_id, sortierung);

-- ---------------------------------------------------------------------------
-- Einrichtung: Kategorien, Standorte, Vorlagen für Aufgaben
-- ---------------------------------------------------------------------------

create table if not exists public.geraet_kategorien (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  -- Vorschlag für die Nutzungsdauer (AfA-Tabelle), je Gerät änderbar
  nutzungsdauer_jahre integer not null default 10 check (nutzungsdauer_jahre between 1 and 50),
  -- Anlagenkonto für DATEV (SKR03-Vorschlag), mit dem Steuerberater abgleichen
  anlagenkonto text not null default '',
  sortierung integer not null default 0,
  erstellt_am timestamptz not null default now()
);

create table if not exists public.geraet_standorte (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  sortierung integer not null default 0,
  erstellt_am timestamptz not null default now()
);

-- Vorlagen für Prüfungen, Wartungen, Kalibrierungen und Pflegeaufgaben. Ein Gerät einer der Kategorien bekommt die
-- Vorlage beim Anlegen als Aufgabe; danach ist die Aufgabe am Gerät frei änderbar.
create table if not exists public.geraet_vorlagen (
  id uuid primary key default gen_random_uuid(),
  art text not null check (art in ('pruefung', 'wartung', 'kalibrierung', 'pflege')),
  name text not null check (btrim(name) <> ''),
  beschreibung text not null default '',
  intervall_wert integer not null default 12 check (intervall_wert > 0),
  intervall_einheit text not null default 'monat' check (intervall_einheit in ('tag', 'woche', 'monat', 'jahr')),
  kategorie_ids uuid[] not null default '{}',
  sortierung integer not null default 0,
  erstellt_am timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Geräte
-- ---------------------------------------------------------------------------

create sequence if not exists public.geraet_inventar_seq start with 1;

create table if not exists public.geraete (
  id uuid primary key default gen_random_uuid(),
  -- Vergibt der Trigger unten (INV-0001); ändert sich danach nie, sie steht auf dem Aufkleber
  inventarnummer text not null unique,
  name text not null check (btrim(name) <> ''),
  kategorie_id uuid references public.geraet_kategorien (id) on delete set null,
  hersteller text not null default '',
  modell text not null default '',
  seriennummer text not null default '',
  baujahr integer check (baujahr is null or baujahr between 1900 and 2200),
  standort_id uuid references public.geraet_standorte (id) on delete set null,
  -- Bekommt Erinnerungen und Meldungen; leer = Inhaber und Büro
  zustaendig_id uuid references public.profile (id) on delete set null,
  -- Zubehör oder Teil eines anderen Geräts (Sensoren einer Achsmessanlage)
  parent_id uuid references public.geraete (id) on delete set null,
  beschreibung text not null default '',
  foto_pfad text,
  typenschild_pfad text,
  -- Aufkleber mit QR-Code ist am Gerät (nur zur Übersicht; der Code funktioniert immer)
  qr_etikett boolean not null default false,

  -- Planung: Eine defekte Hebebühne ist ein Arbeitsplatz weniger; Leistungen, die das Gerät braucht, sind nicht
  -- buchbar, wenn alle Geräte dafür defekt sind.
  ist_arbeitsplatz boolean not null default false,
  leistung_ids uuid[] not null default '{}',

  -- Anschaffung
  anschaffungsart text not null default 'kauf' check (anschaffungsart in ('kauf', 'finanzierung', 'leasing', 'miete')),
  lieferant_id uuid references public.partner (id) on delete set null,
  anschaffung_am date,
  inbetriebnahme_am date,
  ek_netto_cent bigint check (ek_netto_cent is null or ek_netto_cent >= 0),
  nebenkosten_netto_cent bigint not null default 0 check (nebenkosten_netto_cent >= 0),
  -- auto = nach Betrag (sofort bis 250 €, GWG bis 800 €, sonst linear); keine = gemietet oder geleast
  afa_methode text not null default 'auto' check (afa_methode in ('auto', 'sofort', 'gwg', 'sammelposten', 'linear', 'keine')),
  nutzungsdauer_monate integer check (nutzungsdauer_monate is null or nutzungsdauer_monate between 1 and 600),
  -- Finanzierung, Leasing, Miete
  finanz_partner_id uuid references public.partner (id) on delete set null,
  vertragsnummer text not null default '',
  rate_cent bigint check (rate_cent is null or rate_cent >= 0),
  rate_intervall text not null default 'monat' check (rate_intervall in ('monat', 'quartal', 'jahr')),
  anzahlung_cent bigint check (anzahlung_cent is null or anzahlung_cent >= 0),
  restwert_cent bigint check (restwert_cent is null or restwert_cent >= 0),
  zinssatz numeric(6, 3),
  laufzeit_beginn date,
  laufzeit_ende date,
  kuendigungsfrist_wert integer check (kuendigungsfrist_wert is null or kuendigungsfrist_wert >= 0),
  kuendigungsfrist_einheit text not null default 'monat' check (kuendigungsfrist_einheit in ('tag', 'woche', 'monat')),

  -- Software
  software_version text not null default '',
  software_stand_am date,
  update_intervall_wert integer check (update_intervall_wert is null or update_intervall_wert > 0),
  update_intervall_einheit text not null default 'monat' check (update_intervall_einheit in ('tag', 'woche', 'monat', 'jahr')),

  -- Unterweisung: wiederkehrend alle n Monate; leer = keine Unterweisung nötig
  unterweisung_monate integer check (unterweisung_monate is null or unterweisung_monate > 0),

  -- Abgang
  abgang_am date,
  abgang_art text check (abgang_art is null or abgang_art in ('verkauf', 'verschrottung', 'diebstahl', 'rueckgabe', 'sonstiges')),
  abgang_erloes_netto_cent bigint,
  abgang_notiz text not null default '',

  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index if not exists geraete_kategorie_idx on public.geraete (kategorie_id);
create index if not exists geraete_parent_idx on public.geraete (parent_id);
create index if not exists geraete_leistungen_idx on public.geraete using gin (leistung_ids);

create or replace function public.geraet_nummer()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.inventarnummer is null or btrim(new.inventarnummer) = '' then
      new.inventarnummer := 'INV-' || lpad(nextval('public.geraet_inventar_seq')::text, 4, '0');
    end if;
  elsif new.inventarnummer is distinct from old.inventarnummer then
    -- Steht auf dem Aufkleber und in Belegen: nie ändern
    raise exception 'Die Inventarnummer lässt sich nicht ändern.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists geraete_nummer on public.geraete;
create trigger geraete_nummer before insert or update on public.geraete for each row execute function public.geraet_nummer();
drop trigger if exists geraete_aktualisiert on public.geraete;
create trigger geraete_aktualisiert before update on public.geraete for each row execute function public.aktualisiert_setzen();

-- Prüfungen, Wartungen, Kalibrierungen, Pflege: wiederkehrend; „erledigen“ legt einen Verlaufseintrag an und setzt
-- die nächste Fälligkeit.
create table if not exists public.geraet_aufgaben (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references public.geraete (id) on delete cascade,
  vorlage_id uuid references public.geraet_vorlagen (id) on delete set null,
  art text not null check (art in ('pruefung', 'wartung', 'kalibrierung', 'pflege')),
  name text not null check (btrim(name) <> ''),
  beschreibung text not null default '',
  intervall_wert integer not null default 12 check (intervall_wert > 0),
  intervall_einheit text not null default 'monat' check (intervall_einheit in ('tag', 'woche', 'monat', 'jahr')),
  naechste_am date not null,
  letzte_am date,
  -- Prüfer oder Servicefirma
  partner_id uuid references public.partner (id) on delete set null,
  -- Wer die Pflege macht; leer = wer für das Gerät zuständig ist, sonst jeder in der Werkstatt
  zustaendig_id uuid references public.profile (id) on delete set null,
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now()
);
create index if not exists geraet_aufgaben_geraet_idx on public.geraet_aufgaben (geraet_id);
create index if not exists geraet_aufgaben_faellig_idx on public.geraet_aufgaben (naechste_am) where aktiv;

create table if not exists public.geraet_stoerungen (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references public.geraete (id) on delete cascade,
  -- schaden: funktioniert weiter, ohne Folgen für die Planung; defekt: außer Betrieb
  art text not null check (art in ('schaden', 'defekt')),
  beschreibung text not null default '',
  foto_pfade text[] not null default '{}',
  gemeldet_am timestamptz not null default now(),
  gemeldet_von uuid references public.profile (id) on delete set null,
  -- Bis dahin rechnet die Planung mit dem Ausfall (danach wieder mit dem Gerät, solange es noch nicht behoben ist
  -- aber höchstens bis heute)
  voraussichtlich_bis date,
  partner_id uuid references public.partner (id) on delete set null,
  behoben_am timestamptz,
  behoben_von uuid references public.profile (id) on delete set null,
  behebung text not null default ''
);
create index if not exists geraet_stoerungen_geraet_idx on public.geraet_stoerungen (geraet_id, gemeldet_am desc);
create index if not exists geraet_stoerungen_offen_idx on public.geraet_stoerungen (geraet_id) where behoben_am is null;

-- Verträge: Garantie, Wartungsvertrag, Service/Support, Versicherung, Lizenz/Abo. Ein Vertrag kann mehrere Geräte
-- betreffen (Versicherung, Wartungsvertrag über alle Bühnen).
create table if not exists public.geraet_vertraege (
  id uuid primary key default gen_random_uuid(),
  typ text not null check (typ in ('garantie', 'wartung', 'service', 'versicherung', 'lizenz')),
  bezeichnung text not null check (btrim(bezeichnung) <> ''),
  geraet_ids uuid[] not null default '{}',
  partner_id uuid references public.partner (id) on delete set null,
  vertragsnummer text not null default '',
  beginn date,
  ende date,
  automatische_verlaengerung boolean not null default false,
  verlaengerung_monate integer not null default 12 check (verlaengerung_monate > 0),
  kuendigungsfrist_wert integer check (kuendigungsfrist_wert is null or kuendigungsfrist_wert >= 0),
  kuendigungsfrist_einheit text not null default 'monat' check (kuendigungsfrist_einheit in ('tag', 'woche', 'monat')),
  gekuendigt_am date,
  kosten_cent bigint check (kosten_cent is null or kosten_cent >= 0),
  kosten_intervall text not null default 'jahr' check (kosten_intervall in ('einmalig', 'monat', 'quartal', 'jahr')),
  -- Lizenz: Schlüssel, Anzahl Plätze; Wartung: Umfang; Service: Reaktionszeit, Hotline; Versicherung: Deckung
  lizenzschluessel text not null default '',
  leistungsumfang text not null default '',
  reaktionszeit text not null default '',
  hotline text not null default '',
  selbstbeteiligung_cent bigint,
  notiz text not null default '',
  erinnern boolean not null default true,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index if not exists geraet_vertraege_geraete_idx on public.geraet_vertraege using gin (geraet_ids);

drop trigger if exists geraet_vertraege_aktualisiert on public.geraet_vertraege;
create trigger geraet_vertraege_aktualisiert before update on public.geraet_vertraege for each row execute function public.aktualisiert_setzen();

-- Wer ein Gerät gerade hat (Tester, iPad, Werkzeugkoffer). Höchstens eine offene Ausgabe je Gerät.
create table if not exists public.geraet_ausgaben (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references public.geraete (id) on delete cascade,
  -- Eine Person mit offener Ausgabe lässt sich nicht löschen (loeschHindernisse); zurückgegebene bleiben mit Name
  profil_id uuid references public.profile (id) on delete set null,
  profil_name text not null default '',
  ausgegeben_am timestamptz not null default now(),
  ausgegeben_von uuid references public.profile (id) on delete set null,
  zurueck_am timestamptz,
  notiz text not null default ''
);
create unique index if not exists geraet_ausgaben_offen_idx on public.geraet_ausgaben (geraet_id) where zurueck_am is null;
create index if not exists geraet_ausgaben_profil_idx on public.geraet_ausgaben (profil_id) where zurueck_am is null;

-- Nachweis der Unterweisung (Betriebsanweisung gelesen, am Gerät eingewiesen). Bleibt mit Name, auch wenn die
-- Person später gelöscht wird.
create table if not exists public.geraet_unterweisungen (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references public.geraete (id) on delete cascade,
  profil_id uuid references public.profile (id) on delete set null,
  profil_name text not null default '',
  bestaetigt_am timestamptz not null default now(),
  gueltig_bis date,
  -- Wer unterwiesen hat (vom Büro eingetragen); leer = selbst in der Team-App bestätigt
  unterwiesen_von uuid references public.profile (id) on delete set null,
  notiz text not null default ''
);
create index if not exists geraet_unterweisungen_idx on public.geraet_unterweisungen (geraet_id, profil_id, bestaetigt_am desc);

-- Verlauf der Geräteakte. Frei änderbar (Wunsch des Betreibers); Prüfung, Wartung, Pflege und Update legen
-- hier ihren Eintrag an.
create table if not exists public.geraet_eintraege (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references public.geraete (id) on delete cascade,
  typ text not null check (typ in ('pruefung', 'wartung', 'kalibrierung', 'pflege', 'reparatur', 'update', 'umzug', 'notiz')),
  datum date not null default current_date,
  titel text not null default '',
  text text not null default '',
  ergebnis text check (ergebnis is null or ergebnis in ('bestanden', 'maengel', 'nicht_bestanden')),
  aufgabe_id uuid references public.geraet_aufgaben (id) on delete set null,
  partner_id uuid references public.partner (id) on delete set null,
  person_id uuid references public.profile (id) on delete set null,
  -- Software-Update: Version nach dem Update
  version text not null default '',
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists geraet_eintraege_geraet_idx on public.geraet_eintraege (geraet_id, datum desc);

-- ---------------------------------------------------------------------------
-- Eingangsrechnungen
-- ---------------------------------------------------------------------------

create table if not exists public.eingangsrechnungen (
  id uuid primary key default gen_random_uuid(),
  -- Laufende Belegnummer im Betrieb (ER-0001), für Ablage und DATEV-Belegfeld 2
  nummer integer generated always as identity (start with 1) unique,
  partner_id uuid references public.partner (id) on delete set null,
  -- Nummer auf der Rechnung des Lieferanten
  rechnungsnummer text not null default '',
  rechnungsdatum date not null default current_date,
  faellig_am date,
  pdf_pfad text,
  summe_netto_cent bigint not null default 0,
  summe_steuer_cent bigint not null default 0,
  summe_brutto_cent bigint not null default 0,
  bezahlt_am date,
  zahlungsart text not null default 'bank' check (zahlungsart in ('bank', 'bar', 'lastschrift', 'karte')),
  notiz text not null default '',
  -- Aus dem Postfach übernommen
  mail_id uuid,
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);
create index if not exists eingangsrechnungen_datum_idx on public.eingangsrechnungen (rechnungsdatum desc);
create index if not exists eingangsrechnungen_partner_idx on public.eingangsrechnungen (partner_id);
create index if not exists eingangsrechnungen_offen_idx on public.eingangsrechnungen (faellig_am) where bezahlt_am is null;

drop trigger if exists eingangsrechnungen_aktualisiert on public.eingangsrechnungen;
create trigger eingangsrechnungen_aktualisiert before update on public.eingangsrechnungen for each row execute function public.aktualisiert_setzen();

create table if not exists public.eingangsrechnung_positionen (
  id uuid primary key default gen_random_uuid(),
  rechnung_id uuid not null references public.eingangsrechnungen (id) on delete cascade,
  bezeichnung text not null default '',
  -- Netto, darf negativ sein (Gutschrift, Rabatt)
  netto_cent bigint not null default 0,
  mwst_satz numeric(4, 1) not null default 19 check (mwst_satz in (0, 7, 19)),
  kostenart text not null default 'sonstiges' check (kostenart in ('anschaffung', 'wartung', 'reparatur', 'teile', 'lizenz', 'miete', 'leasing', 'versicherung', 'sonstiges')),
  geraet_id uuid references public.geraete (id) on delete set null,
  -- Abweichendes Sachkonto; leer = aus der Kostenart (Einstellungen der Geräteverwaltung)
  konto text not null default '',
  sortierung integer not null default 0
);
create index if not exists eingangsrechnung_positionen_rechnung_idx on public.eingangsrechnung_positionen (rechnung_id, sortierung);
create index if not exists eingangsrechnung_positionen_geraet_idx on public.eingangsrechnung_positionen (geraet_id);

-- ---------------------------------------------------------------------------
-- Dokumente (Gerät, Vertrag, Verlauf, Partner)
-- ---------------------------------------------------------------------------

create table if not exists public.geraet_dokumente (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid references public.geraete (id) on delete cascade,
  vertrag_id uuid references public.geraet_vertraege (id) on delete cascade,
  eintrag_id uuid references public.geraet_eintraege (id) on delete cascade,
  partner_id uuid references public.partner (id) on delete cascade,
  art text not null default 'sonstiges' check (art in ('rechnung', 'anleitung', 'betriebsanweisung', 'protokoll', 'konformitaet', 'foto', 'vertrag', 'sonstiges')),
  name text not null default '',
  pfad text not null,
  mime text not null default '',
  groesse integer not null default 0,
  -- In der Team-App sichtbar (Anleitung, Betriebsanweisung); Rechnungen und Verträge nie
  fuer_team boolean not null default false,
  hochgeladen_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists geraet_dokumente_geraet_idx on public.geraet_dokumente (geraet_id);
create index if not exists geraet_dokumente_vertrag_idx on public.geraet_dokumente (vertrag_id);
create index if not exists geraet_dokumente_partner_idx on public.geraet_dokumente (partner_id);

-- Privat: Rechnungen, Anleitungen, Protokolle, Fotos. Angezeigt über kurzlebige signierte Links vom Server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('geraete', 'geraete', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Startwerte (frei änderbar unter Geräte → Einrichtung)
-- ---------------------------------------------------------------------------

-- Nutzungsdauer nach der amtlichen AfA-Tabelle (Vorschlag), Konten nach SKR03. Computer und Software seit 2021
-- ein Jahr (BMF-Schreiben „digitale Wirtschaftsgüter“).
insert into public.geraet_kategorien (name, nutzungsdauer_jahre, anlagenkonto, sortierung)
select x.* from (values
  ('Hebebühnen', 14, '0210', 0),
  ('Werkstatttechnik', 10, '0210', 1),
  ('Diagnose und Prüfgeräte', 8, '0210', 2),
  ('Kompressor und Druckluft', 10, '0210', 3),
  ('Werkzeug', 5, '0440', 4),
  ('IT und Software', 1, '0410', 5),
  ('Fahrzeuge', 6, '0320', 6),
  ('Einrichtung', 13, '0420', 7)
) as x (name, nutzungsdauer_jahre, anlagenkonto, sortierung)
where not exists (select 1 from public.geraet_kategorien);

insert into public.geraet_standorte (name, sortierung)
select x.* from (values ('Werkstatt', 0), ('Büro', 1), ('Lager', 2)) as x (name, sortierung)
where not exists (select 1 from public.geraet_standorte);

-- Prüfpflichten aus DGUV und BetrSichV mit üblichen Intervallen; die Gefährdungsbeurteilung des Betriebs kann
-- kürzere verlangen.
insert into public.geraet_vorlagen (art, name, beschreibung, intervall_wert, intervall_einheit, kategorie_ids, sortierung)
select x.art, x.name, x.beschreibung, x.wert, x.einheit,
       coalesce((select array_agg(k.id) from public.geraet_kategorien k where k.name = any (x.kategorien)), '{}'),
       x.sortierung
from (values
  ('pruefung', 'Sachkundigenprüfung Hebebühne', 'Jährliche Prüfung durch einen Sachkundigen (DGUV Grundsatz 308-002), Prüfbuch führen.', 12, 'monat', array['Hebebühnen'], 0),
  ('pruefung', 'Elektroprüfung ortsveränderlich (DGUV V3)', 'Ortsveränderliche elektrische Betriebsmittel in der Werkstatt.', 12, 'monat', array['Werkstatttechnik', 'Diagnose und Prüfgeräte', 'Werkzeug', 'IT und Software'], 1),
  ('pruefung', 'Elektroprüfung ortsfest (DGUV V3)', 'Ortsfeste elektrische Anlagen und Betriebsmittel.', 4, 'jahr', array['Hebebühnen', 'Kompressor und Druckluft'], 2),
  ('pruefung', 'Druckbehälter: äußere Prüfung', 'Prüfung nach Betriebssicherheitsverordnung; Fristen laut Prüfbescheinigung.', 2, 'jahr', array['Kompressor und Druckluft'], 3),
  ('pruefung', 'Druckbehälter: innere Prüfung', 'Prüfung nach Betriebssicherheitsverordnung; Fristen laut Prüfbescheinigung.', 5, 'jahr', array['Kompressor und Druckluft'], 4),
  ('wartung', 'Wartung', 'Wartung nach Herstellervorgabe.', 12, 'monat', array['Hebebühnen', 'Werkstatttechnik', 'Kompressor und Druckluft'], 5),
  ('kalibrierung', 'Kalibrierung', 'Messgenauigkeit prüfen lassen (Drehmomentschlüssel, Klimaservice, Achsvermessung).', 12, 'monat', array['Diagnose und Prüfgeräte'], 6),
  ('pflege', 'Kondenswasser ablassen', 'Kessel des Kompressors entwässern.', 1, 'woche', array['Kompressor und Druckluft'], 7),
  ('pflege', 'Sichtprüfung vor Arbeitsbeginn', 'Tragarme, Sicherungen und Hydraulik auf Schäden und Undichtigkeit ansehen.', 1, 'tag', array['Hebebühnen'], 8)
) as x (art, name, beschreibung, wert, einheit, kategorien, sortierung)
where not exists (select 1 from public.geraet_vorlagen);

-- ---------------------------------------------------------------------------
-- Systemcheck: Kernabläufe der Geräteverwaltung schreiben und zurücknehmen
-- ---------------------------------------------------------------------------

create or replace function public.systemcheck_geraete()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ergebnis jsonb := '[]'::jsonb;
  v_schritt text := 'Vorbereitung';
  v_start timestamptz := clock_timestamp();
  v_partner uuid;
  v_partner_nr integer;
  v_geraet uuid;
  v_nummer text;
  v_aufgabe uuid;
  v_er uuid;
  v_er_nr integer;
  v_seq text;
  v_letzte bigint;
  v_inv bigint;
begin
  begin
    v_schritt := 'Partner anlegen';
    v_start := clock_timestamp();
    insert into public.partner (name, rollen) values ('Systemcheck', array['lieferant']) returning id, nummer into v_partner, v_partner_nr;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Gerät anlegen';
    v_start := clock_timestamp();
    insert into public.geraete (name, lieferant_id, anschaffung_am, ek_netto_cent, ist_arbeitsplatz)
    values ('Systemcheck', v_partner, current_date, 100000, true) returning id, inventarnummer into v_geraet, v_nummer;
    v_inv := nullif(regexp_replace(v_nummer, '\D', '', 'g'), '')::bigint;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, 'Inventarnummer ' || v_nummer);

    v_schritt := 'Prüfung anlegen und erledigen';
    v_start := clock_timestamp();
    insert into public.geraet_aufgaben (geraet_id, art, name, naechste_am) values (v_geraet, 'pruefung', 'Systemcheck', current_date)
    returning id into v_aufgabe;
    insert into public.geraet_eintraege (geraet_id, typ, titel, ergebnis, aufgabe_id) values (v_geraet, 'pruefung', 'Systemcheck', 'bestanden', v_aufgabe);
    update public.geraet_aufgaben set letzte_am = current_date, naechste_am = current_date + 365 where id = v_aufgabe;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Defekt melden und beheben';
    v_start := clock_timestamp();
    insert into public.geraet_stoerungen (geraet_id, art, beschreibung) values (v_geraet, 'defekt', 'Systemcheck');
    update public.geraet_stoerungen set behoben_am = now() where geraet_id = v_geraet;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Vertrag anlegen';
    v_start := clock_timestamp();
    insert into public.geraet_vertraege (typ, bezeichnung, geraet_ids, partner_id, ende) values ('garantie', 'Systemcheck', array[v_geraet], v_partner, current_date + 30);
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Eingangsrechnung anlegen';
    v_start := clock_timestamp();
    insert into public.eingangsrechnungen (partner_id, rechnungsnummer, summe_netto_cent, summe_steuer_cent, summe_brutto_cent)
    values (v_partner, 'SC-1', 100000, 19000, 119000) returning id, nummer into v_er, v_er_nr;
    insert into public.eingangsrechnung_positionen (rechnung_id, bezeichnung, netto_cent, kostenart, geraet_id)
    values (v_er, 'Systemcheck', 100000, 'anschaffung', v_geraet);
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, 'Beleg ER-' || v_er_nr);

    v_schritt := 'Inventarnummer bleibt';
    v_start := clock_timestamp();
    begin
      update public.geraete set inventarnummer = 'INV-X' where id = v_geraet;
      raise exception 'Die Inventarnummer ließ sich ändern.';
    exception when sqlstate 'P0001' then
      if sqlerrm <> 'Die Inventarnummer lässt sich nicht ändern.' then raise; end if;
    end;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Gerät und Partner löschen';
    v_start := clock_timestamp();
    delete from public.eingangsrechnungen where id = v_er;
    delete from public.geraet_vertraege where bezeichnung = 'Systemcheck' and v_geraet = any (geraet_ids);
    delete from public.geraete where id = v_geraet;
    delete from public.partner where id = v_partner;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Zurücknehmen';
    raise exception 'SYSTEMCHECK_ZURUECK' using errcode = 'P0001';
  exception when others then
    if sqlerrm <> 'SYSTEMCHECK_ZURUECK' then
      v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, false, sqlerrm, sqlstate);
    end if;
  end;

  -- Zähler laufen beim Rollback nicht zurück: nur zurücksetzen, wenn seitdem niemand eine Nummer gezogen hat.
  if v_inv is not null then
    select last_value into v_letzte from public.geraet_inventar_seq;
    if v_letzte = v_inv then perform setval('public.geraet_inventar_seq', greatest(v_inv - 1, 1), v_inv > 1); end if;
  end if;
  if v_partner_nr is not null then
    v_seq := pg_get_serial_sequence('public.partner', 'nummer');
    execute format('select last_value from %s', v_seq) into v_letzte;
    if v_letzte = v_partner_nr then perform setval(v_seq, greatest(v_partner_nr - 1, 1), v_partner_nr > 1); end if;
  end if;
  if v_er_nr is not null then
    v_seq := pg_get_serial_sequence('public.eingangsrechnungen', 'nummer');
    execute format('select last_value from %s', v_seq) into v_letzte;
    if v_letzte = v_er_nr then perform setval(v_seq, greatest(v_er_nr - 1, 1), v_er_nr > 1); end if;
  end if;

  return v_ergebnis;
end;
$$;

revoke execute on function public.systemcheck_geraete() from public, anon, authenticated;
grant execute on function public.systemcheck_geraete() to service_role;
revoke execute on function public.geraet_nummer() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Zugriff nur serverseitig (wie alle Tabellen)
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'partner', 'partner_kontakte', 'geraet_kategorien', 'geraet_standorte', 'geraet_vorlagen', 'geraete',
    'geraet_aufgaben', 'geraet_stoerungen', 'geraet_vertraege', 'geraet_ausgaben', 'geraet_unterweisungen',
    'geraet_eintraege', 'eingangsrechnungen', 'eingangsrechnung_positionen', 'geraet_dokumente'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;
revoke all on sequence public.geraet_inventar_seq from anon, authenticated;
