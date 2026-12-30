-- Getroffene Zahlen bei Roulette (Modus C)
begin;
alter table public.entries add column if not exists roulette_numbers smallint[] not null default '{}';
alter table public.entries drop constraint if exists entries_roulette_numbers_range;
alter table public.entries add constraint entries_roulette_numbers_range
  check (0 <= all (roulette_numbers) and 36 >= all (roulette_numbers));
commit;
