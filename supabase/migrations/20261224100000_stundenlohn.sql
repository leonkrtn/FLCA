-- Personalkosten: Wer nach Stunden bezahlt wird, bekommt einen Stundenlohn statt eines Monatsgehalts.
-- Vorhandene Einträge bleiben Monatsgehälter. Jederzeit wiederholbar.
alter table public.personalkosten add column if not exists lohnart text not null default 'monat';
alter table public.personalkosten add column if not exists stundenlohn_cent integer;
alter table public.personalkosten alter column gehalt_monat_cent set default 0;

alter table public.personalkosten drop constraint if exists personalkosten_lohn;
alter table public.personalkosten add constraint personalkosten_lohn check (
  (lohnart = 'monat' and stundenlohn_cent is null)
  or (lohnart = 'stunde' and stundenlohn_cent is not null and stundenlohn_cent > 0 and gehalt_monat_cent = 0)
);

notify pgrst, 'reload schema';
