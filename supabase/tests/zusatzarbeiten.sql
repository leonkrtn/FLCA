-- Freigabe von Zusatzarbeiten: übernehmen, einzeln entscheiden, Schutz vor Doppelklick und veraltetem Stand.
-- Nur in einer isolierten Testdatenbank nach den Migrationen ausführen.
begin;
do $$
declare
  t uuid;
  a uuid;
  b uuid;
  alt jsonb := '[{"text":"Ölwechsel","menge":1,"einheit":"Stk","einzel_netto_cent":10000,"mwst_satz":19}]';
  neu jsonb := '[{"text":"Bremsbeläge","menge":1,"einheit":"Stk","einzel_netto_cent":20000,"mwst_satz":19}]';
  fehler text;
begin
  insert into public.termine (status, leistung_name, auftrag_nummer, auftrag_erteilt_am, auftrag_positionen, auftrag_summe_brutto_cent, auftrag_kostengrenze_cent)
    values ('ungeplant', 'Ölwechsel', 'WA-TEST-1', now(), alt, 11900, 15000) returning id into t;
  insert into public.zusatzarbeiten (termin_id, titel, positionen, summe_brutto_cent) values (t, 'Bremsbeläge', neu, 23800) returning id into a;
  insert into public.zusatzarbeiten (termin_id, titel, positionen, summe_brutto_cent) values (t, 'Stoßdämpfer', neu, 23800) returning id into b;

  -- Der Kunde kann online nur beantworten, was ihm vorliegt
  begin
    perform public.zusatz_entscheiden(t, array[a], '{}', alt, alt || neu, 35700, 'Test', 'online', true);
    raise exception 'Entwurf online genehmigt';
  exception when others then
    get stacked diagnostics fehler = message_text;
    assert fehler = 'SCHON_ENTSCHIEDEN', fehler;
  end;
  update public.zusatzarbeiten set status = 'offen', gesendet_am = now() where termin_id = t;

  -- Nach dem Senden steht fest, was der Kunde gesehen hat
  begin
    update public.zusatzarbeiten set summe_brutto_cent = 1 where id = a;
    raise exception 'Gesendetes geändert';
  exception when others then
    get stacked diagnostics fehler = message_text;
    assert fehler = 'ZUSATZ_GESENDET', fehler;
  end;

  -- Veralteter Auftragsstand wird abgelehnt
  begin
    perform public.zusatz_entscheiden(t, array[a], array[b], '[]', neu, 23800, 'Test', 'online', true);
    raise exception 'Veralteten Stand übernommen';
  exception when others then
    get stacked diagnostics fehler = message_text;
    assert fehler = 'GEAENDERT', fehler;
  end;

  perform public.zusatz_entscheiden(t, array[a], array[b], alt, alt || neu, 35700, 'Test', 'online', true);
  assert (select auftrag_positionen = alt || neu and auftrag_summe_brutto_cent = 35700 and auftrag_zusatz_anzahl = 1
          and auftrag_freigabe_bis_cent >= 35700 and auftrag_kostengrenze_cent = 15000 from public.termine where id = t);
  assert (select status = 'genehmigt' and entschieden_name = 'Test' and vorab_am is not null from public.zusatzarbeiten where id = a);
  assert (select status = 'abgelehnt' from public.zusatzarbeiten where id = b);

  -- Doppelklick: die zweite Antwort ändert nichts
  begin
    perform public.zusatz_entscheiden(t, array[a], '{}', alt || neu, alt || neu || neu, 59500, 'Test', 'online', true);
    raise exception 'Zweimal genehmigt';
  exception when others then
    get stacked diagnostics fehler = message_text;
    assert fehler = 'SCHON_ENTSCHIEDEN', fehler;
  end;
  assert (select auftrag_summe_brutto_cent = 35700 from public.termine where id = t);
end;
$$;
rollback;
