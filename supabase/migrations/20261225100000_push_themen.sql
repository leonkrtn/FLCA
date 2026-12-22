-- Push je Thema abschalten (Werkstatt-App → Mehr → Benachrichtigungen).
-- Gespeichert ist, was AUS ist: Kommt später ein Thema dazu, bekommt es erst einmal jeder. Welche Themen es gibt,
-- steht in src/lib/push-themen.ts. Ohne diese Migration geht wie bisher alles raus, nur die Schalter fehlen.
alter table public.profile add column if not exists push_aus text[] not null default '{}';

notify pgrst, 'reload schema';
