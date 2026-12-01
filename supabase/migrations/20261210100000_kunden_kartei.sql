-- Kunden nur für einen Auftrag.
--
-- Wer einen Termin, Werkstattauftrag oder eine Einlagerung einträgt, ohne einen Kunden aus der Kartei zu wählen,
-- wird gefragt, ob die Person in die Kartei soll. Bei „Nein“ braucht der Auftrag die Angaben trotzdem (Name,
-- Telefon, E-Mail für Bestätigung und Rechnung): Sie stehen dann in einer Kundenzeile mit in_kartei = false.
-- Die erscheint nicht unter Kunden, nicht in der Suche und wird nicht als Treffer für neue Einträge genommen;
-- auf ihrer Seite lässt sie sich jederzeit doch in die Kartei übernehmen.
--
-- Vor dem Deploy ausführen: Kundenliste und Kundensuche fragen die Spalte ab.

alter table public.kunden add column if not exists in_kartei boolean not null default true;
create index if not exists kunden_ausserhalb_kartei_idx on public.kunden (id) where not in_kartei;
