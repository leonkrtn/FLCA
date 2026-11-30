-- Abholung: Kunden geben das Auto zur gebuchten Uhrzeit ab und holen es, wenn die Werkstatt sich meldet, nicht
-- zum geplanten Ende der Arbeit. Ist das Auto fertig, schicken Büro oder Inhaber eine Zeit zum Abholen (Mail mit
-- Kalenderdatei). Hier steht, ab wann der Kunde es holen kann; die Terminseite des Kunden zeigt es an.

alter table public.termine add column if not exists abholung_am timestamptz;
