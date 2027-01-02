-- Höchstgewinn-Kachel: ein von Hand eingetragener Rekord je Account, getrennt von den Einträgen
begin;

create table if not exists public.record_wins (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  amount numeric not null check (amount > 0),
  result numeric not null check (result >= 0),
  happened_at timestamptz not null
);

alter table public.record_wins enable row level security;
revoke all on public.record_wins from anon;
grant select, insert, update, delete on public.record_wins to authenticated;

drop policy if exists record_wins_own on public.record_wins;
create policy record_wins_own on public.record_wins for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
