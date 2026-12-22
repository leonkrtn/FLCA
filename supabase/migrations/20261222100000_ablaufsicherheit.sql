-- Vor dem App-Update ausführen. Bestehende erfolgreiche Läufe bleiben abgeschlossen.
begin;
create table if not exists public.zahlung_sitzungen (
  sitzung_id text primary key,
  zahlung_id uuid not null references public.zahlungen(id) on delete cascade,
  art text not null check (art in ('anzahlung','voll')),
  betrag_cent integer not null check (betrag_cent > 0),
  zahlung_ref text unique,
  erstattung_ref text,
  erstellt_am timestamptz not null default now()
);
alter table public.zahlung_sitzungen enable row level security;
revoke all on public.zahlung_sitzungen from public, anon, authenticated;
grant select,insert,update on public.zahlung_sitzungen to service_role;
create index if not exists zahlung_sitzungen_zahlung on public.zahlung_sitzungen(zahlung_id);
insert into public.zahlung_sitzungen(sitzung_id,zahlung_id,art,betrag_cent)
  select sitzung_id,id,art,betrag_cent from public.zahlungen
  where status in ('offen','verfallen') and sitzung_id is not null and art is not null and betrag_cent>0
  on conflict do nothing;

-- Alle Meldungen zu derselben Forderung serialisieren, auch bei verschiedenen Checkout-Sitzungen.
create or replace function public.zahlung_verbuchen(p_id uuid,p_sitzung text,p_ref text,p_cent integer)
returns text language plpgsql set search_path = '' as $$
declare
  z public.zahlungen;
  s public.zahlung_sitzungen;
begin
  select * into strict z from public.zahlungen where id=p_id for update;
  if z.zahlung_ref=p_ref then return 'bekannt'; end if;
  select * into strict s from public.zahlung_sitzungen where sitzung_id=p_sitzung and zahlung_id=p_id for update;
  if nullif(p_ref,'') is null or s.betrag_cent is distinct from p_cent
     or (s.zahlung_ref is not null and s.zahlung_ref<>p_ref) then
    raise exception 'Zahlung passt nicht zur Sitzung %',p_sitzung;
  end if;
  if s.erstattung_ref is not null then return 'bekannt'; end if;
  update public.zahlung_sitzungen set zahlung_ref=p_ref where sitzung_id=p_sitzung;
  if z.status<>'offen' then return 'erstatten'; end if;
  update public.zahlungen set status='bezahlt',bezahlt_am=now(),zahlung_ref=p_ref,
    betrag_cent=p_cent,art=s.art,sitzung_id=p_sitzung where id=p_id;
  return s.art;
end;
$$;
revoke all on function public.zahlung_verbuchen(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.zahlung_verbuchen(uuid,text,text,integer) to service_role;

-- Kopf, Geräte, Positionen und Kaufpreise bilden eine einzige Transaktion.
create or replace function public.eingangsrechnung_speichern(p_id uuid,p_kopf jsonb,p_positionen jsonb,p_von uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  k public.eingangsrechnungen;
  rid uuid;
  nr integer;
  alt text;
  g record;
  neues record;
  geraete jsonb := '{}'::jsonb;
begin
  if coalesce(jsonb_array_length(p_positionen),0) not between 1 and 200 then
    raise exception 'Ungültige Anzahl Positionen';
  end if;
  k := jsonb_populate_record(null::public.eingangsrechnungen,p_kopf);
  if p_id is null then
    insert into public.eingangsrechnungen(partner_id,rechnungsnummer,rechnungsdatum,faellig_am,pdf_pfad,
      summe_netto_cent,summe_steuer_cent,summe_brutto_cent,zahlungsart,bezahlt_am,notiz,mail_id,erstellt_von)
    values(k.partner_id,k.rechnungsnummer,k.rechnungsdatum,k.faellig_am,k.pdf_pfad,
      k.summe_netto_cent,k.summe_steuer_cent,k.summe_brutto_cent,k.zahlungsart,k.bezahlt_am,k.notiz,k.mail_id,p_von)
    returning id,nummer into rid,nr;
  else
    select id,nummer,pdf_pfad into strict rid,nr,alt from public.eingangsrechnungen where id=p_id for update;
    update public.eingangsrechnungen set partner_id=k.partner_id,rechnungsnummer=k.rechnungsnummer,
      rechnungsdatum=k.rechnungsdatum,faellig_am=k.faellig_am,pdf_pfad=k.pdf_pfad,summe_netto_cent=k.summe_netto_cent,
      summe_steuer_cent=k.summe_steuer_cent,summe_brutto_cent=k.summe_brutto_cent,zahlungsart=k.zahlungsart,
      bezahlt_am=k.bezahlt_am,notiz=k.notiz,mail_id=k.mail_id where id=rid;
    delete from public.eingangsrechnung_positionen where rechnung_id=rid;
  end if;
  for g in
    select neu_name, sum(netto_cent) filter(where kostenart='anschaffung') as preis
    from jsonb_to_recordset(p_positionen) as p(neu boolean,neu_name text,netto_cent bigint,kostenart text)
    where neu group by neu_name
  loop
    insert into public.geraete(name,anschaffung_am,inbetriebnahme_am,ek_netto_cent,lieferant_id,erstellt_von)
      values(g.neu_name,k.rechnungsdatum,k.rechnungsdatum,nullif(g.preis,0),k.partner_id,p_von)
      returning id,inventarnummer into neues;
    geraete := geraete || jsonb_build_object(g.neu_name,to_jsonb(neues));
  end loop;
  insert into public.eingangsrechnung_positionen(rechnung_id,bezeichnung,netto_cent,mwst_satz,kostenart,geraet_id,konto,sortierung)
    select rid,p.bezeichnung,p.netto_cent,p.mwst_satz,p.kostenart,
      case when p.neu then (geraete->p.neu_name->>'id')::uuid else p.geraet_id end,p.konto,p.sortierung
    from jsonb_to_recordset(p_positionen) as p(bezeichnung text,netto_cent bigint,mwst_satz numeric,
      kostenart text,geraet_id uuid,neu boolean,neu_name text,konto text,sortierung integer);
  update public.geraete a set ek_netto_cent=t.preis,anschaffung_am=coalesce(a.anschaffung_am,k.rechnungsdatum),
    lieferant_id=coalesce(a.lieferant_id,k.partner_id)
    from (select geraet_id,sum(netto_cent) preis from public.eingangsrechnung_positionen
      where rechnung_id=rid and kostenart='anschaffung' group by geraet_id) t
    where a.id=t.geraet_id and a.ek_netto_cent is null;
  return jsonb_build_object('id',rid,'nummer',nr,'alt',alt,'geraete',geraete);
end;
$$;
revoke all on function public.eingangsrechnung_speichern(uuid,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.eingangsrechnung_speichern(uuid,jsonb,jsonb,uuid) to service_role;

-- NULL = erledigt (auch für alte Einträge). Ein abgebrochener Versuch sperrt nur für 10 Minuten.
alter table public.automatik_log add column if not exists versuch uuid;
create or replace function public.versand_beginnen(p_art text,p_bezug text)
returns uuid language sql set search_path = '' as $$
  insert into public.automatik_log as l (art,bezug,versuch)
  values(p_art,p_bezug,gen_random_uuid())
  on conflict (art,bezug) do update set versuch=excluded.versuch,erstellt_am=now()
    where l.versuch is not null and l.erstellt_am < now()-interval '10 minutes'
  returning versuch;
$$;
revoke all on function public.versand_beginnen(text,text) from public,anon,authenticated;
grant execute on function public.versand_beginnen(text,text) to service_role;
-- Beim Ersetzen eines Scheins geht auch bei einem Storage-Ausfall kein Löschauftrag verloren.
create table if not exists public.schein_loeschliste (pfad text primary key);
alter table public.schein_loeschliste enable row level security;
revoke all on public.schein_loeschliste from public,anon,authenticated;
grant select,insert,delete on public.schein_loeschliste to service_role;
create or replace function public.schein_vormerken()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.schein_pfad is not null and (tg_op='DELETE' or
    (new.schein_pfad is not null and old.schein_pfad is distinct from new.schein_pfad)) then
    insert into public.schein_loeschliste values(old.schein_pfad) on conflict do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists schein_vormerken on public.fahrzeuge;
create trigger schein_vormerken after update of schein_pfad or delete on public.fahrzeuge
  for each row execute function public.schein_vormerken();
commit;
