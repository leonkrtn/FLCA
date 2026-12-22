-- Zusatzarbeiten mit Freigabe durch den Kunden, Fahrzeugakte, Personalkosten und Suche.
--
-- 1. zusatzarbeiten: Mangel, der während der Arbeit auffällt. Das Büro schreibt Positionen und Preis dazu, der Kunde
--    genehmigt oder lehnt jede Arbeit einzeln über seinen Terminlink ab. Genehmigtes kommt in einem Schritt in den
--    Werkstattauftrag (zusatz_entscheiden) und von dort in die Rechnung. Abgelehntes bleibt in der Fahrzeugakte.
-- 2. Meldungen aus der Team-App bekommen Fotos und eine geschätzte Arbeitszeit, Fotos außerdem „vorher“/„nachher“.
-- 3. personalkosten: Gehalt und Nebenkosten je Person, nur für den Inhaber. Eigene Tabelle, damit keine Abfrage auf
--    profile die Zahlen nebenbei mitliefert.
-- 4. Suche über alle Einträge statt nur über die ersten 200 bis 300 der Liste (Fehlerbuch 2026-12-22).
begin;

-- ---------------------------------------------------------------------------
-- 1. Zusatzarbeiten
-- ---------------------------------------------------------------------------
create table if not exists public.zusatzarbeiten (
  id uuid primary key default gen_random_uuid(),
  termin_id uuid not null references public.termine (id) on delete cascade,
  meldung_id uuid references public.auftrag_meldungen (id) on delete set null,
  titel text not null check (btrim(titel) <> ''),
  beschreibung text not null default '',
  positionen jsonb not null default '[]',
  summe_brutto_cent bigint not null default 0,
  -- entwurf: nur intern; offen: beim Kunden; zurueckgezogen: vom Büro zurückgenommen, bevor der Kunde geantwortet hat
  status text not null default 'entwurf' check (status in ('entwurf', 'offen', 'genehmigt', 'abgelehnt', 'zurueckgezogen')),
  gesendet_am timestamptz,
  gesendet_an text not null default '',
  entschieden_am timestamptz,
  entschieden_name text not null default '',
  -- „online“ oder einer der Wege aus FREIGABE_WEGE (telefonisch, per WhatsApp …)
  entschieden_wie text not null default '',
  -- wer die Antwort eingetragen hat; leer, wenn der Kunde selbst geantwortet hat
  entschieden_von uuid references public.profile (id) on delete set null,
  -- Kunde verlangt den Beginn vor Ablauf der Widerrufsfrist (§ 356 Abs. 4 BGB), nur online
  vorab_am timestamptz,
  -- Zurückgestelltes, das später doch gemacht wurde oder sich erledigt hat: verschwindet aus der Fahrzeugakte
  abgehakt_am timestamptz,
  erstellt_von uuid references public.profile (id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create index if not exists zusatzarbeiten_termin_idx on public.zusatzarbeiten (termin_id);
create index if not exists zusatzarbeiten_offen_idx on public.zusatzarbeiten (gesendet_am) where status = 'offen';

-- Zahl der übernommenen Zusatzarbeiten. Der Editor des Auftrags schickt den Stand mit, auf dem er geöffnet wurde: Hat der
-- Kunde inzwischen etwas genehmigt, darf ein Speichern aus dem alten Stand es nicht wieder aus dem Auftrag werfen.
alter table public.termine add column if not exists auftrag_zusatz_anzahl integer not null default 0;

-- Was der Kunde gesehen und entschieden hat, bleibt wie es war: Es ist der Nachweis über den Umfang.
create or replace function public.zusatz_schuetzen()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'entwurf' and (new.titel, new.beschreibung, new.positionen, new.summe_brutto_cent, new.termin_id)
     is distinct from (old.titel, old.beschreibung, old.positionen, old.summe_brutto_cent, old.termin_id) then
    raise exception 'ZUSATZ_GESENDET' using errcode = 'P0001';
  end if;
  if old.status in ('genehmigt', 'abgelehnt') and (new.status, new.entschieden_am, new.entschieden_name, new.entschieden_wie, new.vorab_am)
     is distinct from (old.status, old.entschieden_am, old.entschieden_name, old.entschieden_wie, old.vorab_am) then
    raise exception 'ZUSATZ_ENTSCHIEDEN' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists zusatz_schuetzen on public.zusatzarbeiten;
create trigger zusatz_schuetzen before update on public.zusatzarbeiten for each row execute function public.zusatz_schuetzen();

/*
 * Antwort des Kunden (online oder vom Büro eingetragen) in einem Schritt: Entscheidungen festhalten und Genehmigtes
 * in den Werkstattauftrag übernehmen. Positionen und Summe rechnet die App (berechnung.ts); p_alt ist der Stand, aus
 * dem sie gerechnet hat. Hat sich der Auftrag inzwischen geändert, bricht die Funktion mit GEAENDERT ab, statt eine
 * Änderung zu überschreiben, und die App rechnet neu.
 */
create or replace function public.zusatz_entscheiden(
  p_termin uuid, p_ja uuid[], p_nein uuid[], p_alt jsonb, p_neu jsonb, p_summe bigint,
  p_name text, p_wie text, p_vorab boolean, p_von uuid default null
)
returns integer language plpgsql set search_path = '' as $$
declare
  t public.termine%rowtype;
  v_alle uuid[] := coalesce(p_ja, '{}') || coalesce(p_nein, '{}');
  v_anzahl integer;
  v_grenze bigint;
  v_frei boolean;
begin
  select * into t from public.termine where id = p_termin for update;
  if not found then raise exception 'NICHT_GEFUNDEN' using errcode = 'P0001'; end if;
  if cardinality(v_alle) = 0 then raise exception 'NICHTS_GEWAEHLT' using errcode = 'P0001'; end if;

  if cardinality(coalesce(p_ja, '{}')) > 0 then
    if t.status not in ('bestaetigt', 'ungeplant') or t.auftrag_status = 'fertig' or t.auftrag_erteilt_am is null then
      raise exception 'NICHT_MOEGLICH' using errcode = 'P0001';
    end if;
    -- Eine Rechnung (auch als Entwurf) ist schon aus dem Auftrag entstanden und bekäme die neuen Positionen nicht mehr.
    if exists (select 1 from public.rechnungen r where r.termin_id = p_termin and r.storno_zu is null and r.status <> 'storniert') then
      raise exception 'RECHNUNG_DA' using errcode = 'P0001';
    end if;
    if t.auftrag_positionen is distinct from p_alt then raise exception 'GEAENDERT' using errcode = 'P0001'; end if;
  end if;

  update public.zusatzarbeiten z set
    status = case when z.id = any (coalesce(p_ja, '{}')) then 'genehmigt' else 'abgelehnt' end,
    entschieden_am = now(),
    entschieden_name = coalesce(p_name, ''),
    entschieden_wie = p_wie,
    entschieden_von = p_von,
    vorab_am = case when p_vorab and z.id = any (coalesce(p_ja, '{}')) then now() end
  where z.termin_id = p_termin and z.id = any (v_alle)
    -- Das Büro darf auch eine Antwort zu etwas eintragen, das es nur am Telefon vorgelesen hat.
    and (z.status = 'offen' or (z.status = 'entwurf' and p_von is not null));
  get diagnostics v_anzahl = row_count;
  if v_anzahl <> cardinality(v_alle) then raise exception 'SCHON_ENTSCHIEDEN' using errcode = 'P0001'; end if;

  if cardinality(coalesce(p_ja, '{}')) > 0 then
    -- Geht die Summe über die Kostengrenze, ist mit der Genehmigung auch der Mehrbetrag freigegeben. War der Auftrag
    -- schon vorher ohne Zustimmung darüber, bleibt genau dieser Teil offen und die Warnung stehen.
    v_grenze := greatest(t.auftrag_kostengrenze_cent, coalesce(t.auftrag_freigabe_bis_cent, 0));
    v_frei := t.auftrag_kostengrenze_cent is not null and p_summe > v_grenze;
    update public.termine set
      auftrag_positionen = p_neu,
      auftrag_zusatz_anzahl = t.auftrag_zusatz_anzahl + cardinality(p_ja),
      auftrag_summe_brutto_cent = p_summe,
      auftrag_freigabe_bis_cent = case when v_frei then least(p_summe, v_grenze + greatest(p_summe - t.auftrag_summe_brutto_cent, 0)) else t.auftrag_freigabe_bis_cent end,
      auftrag_freigabe_am = case when v_frei then now() else t.auftrag_freigabe_am end,
      auftrag_freigabe_wie = case when v_frei then p_wie else t.auftrag_freigabe_wie end,
      auftrag_freigabe_von = case when v_frei then p_von else t.auftrag_freigabe_von end
    where id = p_termin;
  end if;
  return v_anzahl;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Meldungen und Fotos
-- ---------------------------------------------------------------------------
alter table public.auftrag_meldungen add column if not exists minuten integer check (minuten between 1 and 6000);
alter table public.termin_fotos add column if not exists meldung_id uuid references public.auftrag_meldungen (id) on delete set null;
-- Nur Fotos mit zusatz_id sieht der Kunde bei der Freigabe; das Büro wählt sie aus.
alter table public.termin_fotos add column if not exists zusatz_id uuid references public.zusatzarbeiten (id) on delete set null;
create index if not exists termin_fotos_zusatz_idx on public.termin_fotos (zusatz_id) where zusatz_id is not null;
alter table public.termin_fotos drop constraint if exists termin_fotos_art_check;
alter table public.termin_fotos add constraint termin_fotos_art_check check (art in ('arbeit', 'vorschaden', 'vorher', 'nachher', 'mangel'));

-- Löschen eines Termins: wie bisher, der archivierte Auftrag enthält jetzt auch die Zusatzarbeiten.
create or replace function public.termin_loeschen(p_id uuid, p_pdf_pfad text default null, p_von uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_nummer integer;
  v_t public.termine%rowtype;
begin
  -- Dieselbe Sperre wie beim Anlegen: Solange gelöscht und nachnummeriert wird, vergibt niemand eine Nummer.
  perform pg_advisory_xact_lock(hashtextextended('termine', 0));

  select * into v_t from public.termine where id = p_id;
  if not found then raise exception 'NICHT_GEFUNDEN' using errcode = 'P0001'; end if;

  -- Verschickter oder erteilter Werkstattauftrag: mit Kunde, Fahrzeug, Unterschrift, Fotos und Verlauf ins Archiv
  if v_t.auftrag_nummer is not null and (v_t.auftrag_gesendet_am is not null or v_t.auftrag_erteilt_am is not null) then
    insert into public.archiv_auftraege
      (termin_nummer, auftrag_nummer, kunde_name, kennzeichen, summe_brutto_cent, erteilt_am, gesendet_am, pdf_pfad, daten, archiviert_von)
    select
      v_t.nummer,
      v_t.auftrag_nummer,
      coalesce(k.name, ''),
      coalesce(f.kennzeichen, ''),
      coalesce(v_t.auftrag_summe_brutto_cent, 0),
      v_t.auftrag_erteilt_am,
      v_t.auftrag_gesendet_am,
      p_pdf_pfad,
      jsonb_build_object(
        'termin', to_jsonb(v_t),
        'kunde', to_jsonb(k),
        'fahrzeug', to_jsonb(f),
        'unterschrift', (select u.bild from public.auftrag_unterschriften u where u.termin_id = p_id),
        'fotos', coalesce((select jsonb_agg(to_jsonb(x)) from public.termin_fotos x where x.termin_id = p_id), '[]'::jsonb),
        -- Zusatzarbeiten sind Teil des Auftrags: was angeboten, genehmigt und abgelehnt wurde, mit Zeitpunkt und Weg
        'zusatzarbeiten', coalesce((select jsonb_agg(to_jsonb(z) order by z.erstellt_am) from public.zusatzarbeiten z where z.termin_id = p_id), '[]'::jsonb),
        'verlauf', coalesce((select jsonb_agg(jsonb_build_object('text', v.text, 'von', v.von, 'am', v.erstellt_am) order by v.erstellt_am)
                             from public.verlauf v where v.bezug_typ = 'termin' and v.bezug_id = p_id), '[]'::jsonb)
      ),
      p_von
    from (select 1) eins
    left join public.kunden k on k.id = v_t.kunde_id
    left join public.fahrzeuge f on f.id = v_t.fahrzeug_id;
  end if;

  -- Verschickte Kostenvoranschläge bleiben, nur ohne Termin und im Archiv; Entwürfe gehen mit dem Termin.
  update public.kostenvoranschlaege set termin_id = null, archiviert_am = now() where termin_id = p_id and status <> 'entwurf';
  delete from public.kostenvoranschlaege where termin_id = p_id and status = 'entwurf';

  delete from public.termine where id = p_id returning nummer into v_nummer;

  -- In zwei Schritten über negative Zahlen: Rückt man direkt um eins nach, stößt je nach Reihenfolge der
  -- Zeilen eine Nummer kurz auf die noch belegte nächste und die Eindeutigkeit schlägt an.
  update public.termine set nummer = -nummer where nummer > v_nummer;
  update public.termine set nummer = -nummer - 1 where nummer < 0;

  -- Zähler hinter die höchste Nummer setzen (ohne Termine wieder auf 1001).
  perform setval(pg_get_serial_sequence('public.termine', 'nummer'), coalesce((select max(nummer) from public.termine), 1000));
  return v_nummer;
end;
$$;
revoke execute on function public.termin_loeschen(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.termin_loeschen(uuid, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Personalkosten (nur Inhaber)
-- ---------------------------------------------------------------------------
create table if not exists public.personalkosten (
  profil_id uuid primary key references public.profile (id) on delete cascade,
  gehalt_monat_cent bigint not null check (gehalt_monat_cent >= 0),
  nebenkosten_prozent numeric(5, 2) not null default 21 check (nebenkosten_prozent between 0 and 100),
  sonderzahlung_jahr_cent bigint not null default 0 check (sonderzahlung_jahr_cent >= 0),
  -- Feiertage und Krankheit: bezahlt, aber nicht gearbeitet. Der Urlaub kommt aus profile.urlaubstage.
  fehltage integer not null default 15 check (fehltage between 0 and 200),
  geaendert_am timestamptz not null default now(),
  geaendert_von uuid references public.profile (id) on delete set null
);

-- ---------------------------------------------------------------------------
-- 4. Suche
-- ---------------------------------------------------------------------------
/*
 * Passt der Text zur Suche? Jedes Wort muss vorkommen („müller golf“ findet beides), oder Kennzeichen, FIN und
 * Nummern ohne Striche und Leerzeichen („ofab123“, „re20260001“).
 */
create or replace function public.suche_passt(suche text, texte text, nummern text default '')
returns boolean language sql immutable set search_path = '' as $$
  select btrim(coalesce(suche, '')) = ''
    or (select bool_and(strpos(lower(concat_ws(' ', texte, nummern)), w) > 0)
        from regexp_split_to_table(lower(btrim(suche)), '\s+') w)
    or coalesce(strpos(regexp_replace(upper(coalesce(nummern, '')), '[^A-ZÄÖÜ0-9]', '', 'g'),
        nullif(regexp_replace(upper(suche), '[^A-ZÄÖÜ0-9]', '', 'g'), '')) > 0, false)
$$;

create or replace function public.termine_suchen(suche text)
returns setof public.termine language sql stable set search_path = '' as $$
  select t.* from public.termine t
  left join public.kunden k on k.id = t.kunde_id left join public.fahrzeuge f on f.id = t.fahrzeug_id
  where public.suche_passt(suche, concat_ws(' ', k.name, k.firma, k.telefon, k.email, f.marke_modell, t.leistung_name),
    concat_ws(' / ', f.kennzeichen, t.auftrag_nummer, t.nummer))
$$;

create or replace function public.fahrzeuge_suchen(suche text)
returns setof public.fahrzeuge language sql stable set search_path = '' as $$
  select f.* from public.fahrzeuge f left join public.kunden k on k.id = f.kunde_id
  where (k.id is null or k.in_kartei) and public.suche_passt(suche, concat_ws(' ', f.marke_modell, k.name, k.firma), concat_ws(' / ', f.kennzeichen, f.fin))
$$;

create or replace function public.rechnungen_suchen(suche text)
returns setof public.rechnungen language sql stable set search_path = '' as $$
  select r.* from public.rechnungen r
  where public.suche_passt(suche, concat_ws(' ', r.empfaenger->>'name', r.empfaenger->>'firma', r.empfaenger->>'email', r.fahrzeug->>'marke', r.fahrzeug->>'modell'),
    concat_ws(' / ', r.nummer, r.fahrzeug->>'kennzeichen'))
$$;

create or replace function public.kostenvoranschlaege_suchen(suche text)
returns setof public.kostenvoranschlaege language sql stable set search_path = '' as $$
  select v.* from public.kostenvoranschlaege v
  where public.suche_passt(suche, concat_ws(' ', v.empfaenger->>'name', v.empfaenger->>'firma', v.empfaenger->>'email', v.fahrzeug->>'marke', v.fahrzeug->>'modell'),
    concat_ws(' / ', v.nummer, v.fahrzeug->>'kennzeichen'))
$$;

create or replace function public.ablaufplaene_suchen(suche text)
returns setof public.ablaufplaene language sql stable set search_path = '' as $$
  select a.* from public.ablaufplaene a
  left join public.termine t on t.id = a.termin_id left join public.kunden k on k.id = t.kunde_id
  left join public.fahrzeuge f on f.id = t.fahrzeug_id
  left join public.profile p on p.id = coalesce(a.zugewiesen_an, t.zugewiesen_an)
  where public.suche_passt(suche, concat_ws(' ', a.titel, k.name, p.name), concat_ws(' / ', 'AP ' || a.nummer, f.kennzeichen))
$$;

-- ---------------------------------------------------------------------------
-- Systemcheck: Zusatzarbeit anbieten, genehmigen, geschützt, im Auftrag
-- ---------------------------------------------------------------------------
create or replace function public.systemcheck_zusatz()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ergebnis jsonb := '[]'::jsonb;
  v_schritt text := 'Vorbereitung';
  v_start timestamptz := clock_timestamp();
  v_pos constant jsonb := '[{"text": "Systemcheck", "menge": 1, "einheit": "Stk", "einzel_netto_cent": 100, "mwst_satz": 19}]';
  v_termin uuid;
  v_nr integer;
  v_zusatz uuid;
  v_seq text;
  v_letzte bigint;
begin
  -- Wie in systemcheck(): niemand vergibt eine Terminnummer, bis der Zähler zurückgesetzt ist
  perform pg_advisory_xact_lock(hashtextextended('termine', 0));
  begin
    v_schritt := 'Zusatzarbeit anbieten';
    insert into public.termine (status, beginn, ende, belegt_bis, leistung_name, quelle, auftrag_erteilt_am, auftrag_positionen, auftrag_summe_brutto_cent)
    values ('ungeplant', null, null, null, 'Systemcheck', 'admin', now(), v_pos, 119) returning id, nummer into v_termin, v_nr;
    insert into public.zusatzarbeiten (termin_id, titel, positionen, summe_brutto_cent, status, gesendet_am)
    values (v_termin, 'Systemcheck', v_pos, 119, 'offen', now()) returning id into v_zusatz;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Zusatzarbeit genehmigen';
    v_start := clock_timestamp();
    perform public.zusatz_entscheiden(v_termin, array[v_zusatz], '{}', v_pos, v_pos || v_pos, 238, 'Systemcheck', 'online', true);
    if (select jsonb_array_length(auftrag_positionen) from public.termine where id = v_termin) <> 2 then
      raise exception 'Die genehmigte Arbeit steht nicht im Auftrag.';
    end if;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Genehmigtes bleibt unverändert';
    v_start := clock_timestamp();
    begin
      update public.zusatzarbeiten set titel = 'geändert' where id = v_zusatz;
      raise exception 'Eine genehmigte Zusatzarbeit ließ sich ändern.';
    exception when sqlstate 'P0001' then
      if sqlerrm <> 'ZUSATZ_GESENDET' then raise; end if;
    end;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Suche';
    v_start := clock_timestamp();
    perform 1 from public.termine_suchen('systemcheck');
    if not found then raise exception 'Die Suche findet den Testauftrag nicht.'; end if;
    v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, true, null);

    v_schritt := 'Zurücknehmen';
    raise exception 'SYSTEMCHECK_ZURUECK' using errcode = 'P0001';
  exception when others then
    if sqlerrm <> 'SYSTEMCHECK_ZURUECK' then
      v_ergebnis := v_ergebnis || public.systemcheck_eintrag(v_schritt, v_start, false, sqlerrm, sqlstate);
    end if;
  end;
  if v_nr is not null then
    v_seq := pg_get_serial_sequence('public.termine', 'nummer');
    execute format('select last_value from %s', v_seq) into v_letzte;
    if v_letzte = v_nr then perform setval(v_seq, v_nr - 1); end if;
  end if;
  return v_ergebnis;
end;
$$;

-- ---------------------------------------------------------------------------
-- Zugriff nur serverseitig (wie alle Tabellen)
-- ---------------------------------------------------------------------------
alter table public.zusatzarbeiten enable row level security;
alter table public.personalkosten enable row level security;
revoke all on public.zusatzarbeiten, public.personalkosten from public, anon, authenticated;
grant select, insert, update, delete on public.zusatzarbeiten, public.personalkosten to service_role;

revoke all on function public.zusatz_entscheiden(uuid, uuid[], uuid[], jsonb, jsonb, bigint, text, text, boolean, uuid),
  public.zusatz_schuetzen(), public.suche_passt(text, text, text), public.termine_suchen(text), public.fahrzeuge_suchen(text),
  public.rechnungen_suchen(text), public.kostenvoranschlaege_suchen(text), public.ablaufplaene_suchen(text), public.systemcheck_zusatz()
  from public, anon, authenticated;
grant execute on function public.zusatz_entscheiden(uuid, uuid[], uuid[], jsonb, jsonb, bigint, text, text, boolean, uuid),
  public.suche_passt(text, text, text), public.termine_suchen(text), public.fahrzeuge_suchen(text),
  public.rechnungen_suchen(text), public.kostenvoranschlaege_suchen(text), public.ablaufplaene_suchen(text), public.systemcheck_zusatz()
  to service_role;

commit;
