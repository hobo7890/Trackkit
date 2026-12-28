-- Trip beenden: jedes angenommene Mitglied bekommt seine Bilanz, danach wird der Trip geschlossen.
-- Alles läuft in einer Transaktion: Geht etwas schief, wird nichts gespeichert.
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
                    then coalesce(m.planned_budget, 0) + s.reloads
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
   where m.group_id = p_group_id and m.status = 'accepted';

  update groups set status = 'closed' where id = p_group_id;
end;
$$;

revoke all on function public.close_trip(uuid) from public, anon;
grant execute on function public.close_trip(uuid) to authenticated;
