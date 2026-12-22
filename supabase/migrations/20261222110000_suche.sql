-- Erst über alle Treffer suchen, dann ein stabiles Seitenfenster ausgeben.
begin;
create or replace function public.kunden_suchen(suche text)
returns setof public.kunden language sql stable set search_path = '' as $$
  select k.* from public.kunden k where k.in_kartei and (
    suche='' or strpos(lower(concat_ws(' ', k.name,k.firma,k.telefon,k.email,k.nummer)),lower(suche))>0
    or exists(select 1 from public.fahrzeuge f where f.kunde_id=k.id
      and strpos(f.kennzeichen_norm,nullif(regexp_replace(upper(suche),'[^A-ZÄÖÜ0-9]','','g'),''))>0))
$$;

create or replace function public.raeder_suchen(suche text,aktiv boolean)
returns setof public.einlagerungen language sql stable set search_path = '' as $$
  select e.* from public.einlagerungen e
  left join public.kunden k on k.id=e.kunde_id left join public.fahrzeuge f on f.id=e.fahrzeug_id
  where (e.ausgelagert_am is null)=aktiv and (suche=''
    or strpos(lower(concat_ws(' ', k.name,f.kennzeichen,e.lagerplatz)),lower(suche))>0
    or strpos(f.kennzeichen_norm,nullif(regexp_replace(upper(suche),'[^A-ZÄÖÜ0-9]','','g'),''))>0)
$$;

create or replace function public.belege_suchen(suche text,monat date,heute date,ab integer,anzahl integer)
returns jsonb language sql stable set search_path = '' as $$
  with treffer as (
    select r.*,jsonb_build_object('name',p.name) partner
    from public.eingangsrechnungen r left join public.partner p on p.id=r.partner_id
    where ((monat is null and r.bezahlt_am is null) or (r.rechnungsdatum>=monat and r.rechnungsdatum<monat+interval '1 month'))
      and (suche='' or strpos(lower(concat_ws(' ', p.name,r.rechnungsnummer,
        'ER-'||lpad(r.nummer::text,greatest(4,length(r.nummer::text)),'0'),r.notiz)),lower(suche))>0)
  ), seite as (select * from treffer order by rechnungsdatum desc,id offset ab limit anzahl)
  select jsonb_build_object('anzahl',count(*),'summe',coalesce(sum(summe_brutto_cent),0),
    'ueberfaellig',count(*) filter(where bezahlt_am is null and faellig_am<heute and summe_brutto_cent>0),
    'liste',coalesce((select jsonb_agg(seite order by rechnungsdatum desc,id) from seite),'[]'::jsonb)) from treffer
$$;
revoke all on function public.kunden_suchen(text),public.raeder_suchen(text,boolean),public.belege_suchen(text,date,date,integer,integer) from public,anon,authenticated;
grant execute on function public.kunden_suchen(text),public.raeder_suchen(text,boolean),public.belege_suchen(text,date,date,integer,integer) to service_role;
commit;
