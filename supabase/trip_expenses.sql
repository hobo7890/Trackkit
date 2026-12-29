-- Ausgaben während eines Trips. Eigene Tabelle, damit sie nie in die Spielstatistik rutschen.
begin;

create table if not exists public.trip_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.trip_expenses enable row level security;
revoke all on public.trip_expenses from anon;
grant select, insert, update, delete on public.trip_expenses to authenticated;

-- Sehen: alle angenommenen Mitglieder des Trips
drop policy if exists trip_expenses_select on public.trip_expenses;
create policy trip_expenses_select on public.trip_expenses
  for select to authenticated
  using (public.is_accepted_trip_member(group_id, auth.uid()));

-- Anlegen, ändern, löschen: nur eigene und nur solange der Trip läuft
drop policy if exists trip_expenses_write on public.trip_expenses;
drop policy if exists trip_expenses_insert on public.trip_expenses;
create policy trip_expenses_insert on public.trip_expenses
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_accepted_trip_member(group_id, auth.uid())
    and exists (select 1 from public.groups g where g.id = group_id and g.status is distinct from 'closed'));

drop policy if exists trip_expenses_update on public.trip_expenses;
create policy trip_expenses_update on public.trip_expenses
  for update to authenticated
  using (user_id = auth.uid()
    and exists (select 1 from public.groups g where g.id = group_id and g.status is distinct from 'closed'))
  with check (user_id = auth.uid() and public.is_accepted_trip_member(group_id, auth.uid())
    and exists (select 1 from public.groups g where g.id = group_id and g.status is distinct from 'closed'));

drop policy if exists trip_expenses_delete on public.trip_expenses;
create policy trip_expenses_delete on public.trip_expenses
  for delete to authenticated
  using (user_id = auth.uid()
    and exists (select 1 from public.groups g where g.id = group_id and g.status is distinct from 'closed'));

-- Trip beenden: in Modus A zählen Ausgaben nicht als Einsatz
create or replace function public.close_trip(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  -- Nur der Ersteller darf, und nur solange der Trip noch offen ist
  select name into v_name
    from groups
   where id = p_group_id and owner_id = auth.uid() and status is distinct from 'closed'
     for update;
  if not found then
    raise exception 'Trip nicht gefunden, schon beendet oder du bist nicht der Ersteller';
  end if;

  if exists (select 1 from group_members
              where group_id = p_group_id and status = 'accepted'
                and coalesce(tracking_mode, 'trip_total') = 'trip_total'
                and final_cash_out is null) then
    raise exception 'Es fehlt noch mindestens ein finaler Cashout';
  end if;

  delete from entries where group_id = p_group_id and entry_type = 'trip_summary';

  insert into entries (user_id, player_name, type, amount, location_name, note, result,
                       group_id, entry_type, trip_summary_group_id, "timestamp")
  select m.user_id,
         coalesce(p.display_name, 'Spieler'),
         'deposit',
         round(case when coalesce(m.tracking_mode, 'trip_total') = 'trip_total'
                    then greatest(coalesce(m.planned_budget, 0) + s.reloads - x.spent, 0)
                    else s.buy_in + s.reloads end, 2),
         v_name,
         'Trip-Bilanz (' || case coalesce(m.tracking_mode, 'trip_total')
                              when 'trip_total' then 'Modus A'
                              when 'sub_session' then 'Modus B'
                              else 'Modus C' end || ')',
         round(case when coalesce(m.tracking_mode, 'trip_total') = 'trip_total'
                    then m.final_cash_out
                    else s.cash_out end, 2),
         p_group_id, 'trip_summary', p_group_id, now()
    from group_members m
    left join profiles p on p.id = m.user_id
    cross join lateral (
      select coalesce(sum(e.amount) filter (where e.entry_type = 'reload'), 0) as reloads,
             coalesce(sum(e.amount) filter (where e.entry_type is distinct from 'reload'), 0) as buy_in,
             coalesce(sum(e.result) filter (where e.entry_type is distinct from 'reload'), 0) as cash_out
        from entries e
       where e.group_id = p_group_id and e.user_id = m.user_id
         and e.entry_type is distinct from 'trip_summary'
    ) s
   cross join lateral (
      -- Ausgaben (Getränke, Essen …) sind kein Spieleinsatz
      select coalesce(sum(t.amount), 0) as spent
        from trip_expenses t
       where t.group_id = p_group_id and t.user_id = m.user_id
    ) x
   where m.group_id = p_group_id and m.status = 'accepted';

  update groups set status = 'closed' where id = p_group_id;
end;
$$;

revoke all on function public.close_trip(uuid) from public, anon;
grant execute on function public.close_trip(uuid) to authenticated;

commit;
