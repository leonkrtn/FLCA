-- Nur in einer isolierten Testdatenbank nach den Migrationen ausführen.
begin;
do $$
declare
  z uuid;
  beleg uuid;
  kopf jsonb := '{"rechnungsnummer":"Test","zahlungsart":"bank","rechnungsdatum":"2026-12-01","summe_netto_cent":100,"summe_steuer_cent":19,"summe_brutto_cent":119,"notiz":""}';
  pos jsonb := '[{"bezeichnung":"Test","netto_cent":100,"mwst_satz":19,"neu":false,"kostenart":"teile","konto":"","sortierung":0}]';
begin
  insert into public.zahlungen (anzahlung_cent,voll_cent) values (1000,6000) returning id into z;
  insert into public.zahlung_sitzungen(sitzung_id,zahlung_id,art,betrag_cent)
    values ('test-a',z,'anzahlung',1000),('test-b',z,'voll',6000);
  assert public.zahlung_verbuchen(z,'test-a','test-1',1000)='anzahlung';
  assert public.zahlung_verbuchen(z,'test-a','test-1',1000)='bekannt';
  assert public.zahlung_verbuchen(z,'test-b','test-2',6000)='erstatten';
  assert (select art='anzahlung' and betrag_cent=1000 from public.zahlungen where id=z);
  assert public.versand_beginnen('test',z::text) is not null;
  assert public.versand_beginnen('test',z::text) is null;
  update public.automatik_log set erstellt_am=now()-interval '11 minutes' where art='test' and bezug=z::text;
  assert public.versand_beginnen('test',z::text) is not null;
  beleg := (public.eingangsrechnung_speichern(null,kopf,pos,null)->>'id')::uuid;
  begin
    perform public.eingangsrechnung_speichern(beleg,kopf||'{"rechnungsnummer":"Falsch"}',
      jsonb_set(pos,'{0,mwst_satz}','9'),null);
    raise exception 'Ungültige Position akzeptiert';
  exception when check_violation then null;
  end;
  assert (select rechnungsnummer='Test' from public.eingangsrechnungen where id=beleg);
  assert (select count(*)=1 from public.eingangsrechnung_positionen where rechnung_id=beleg);
end;
$$;
rollback;
