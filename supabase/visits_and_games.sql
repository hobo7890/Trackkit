-- Besuche (B) und Spiele (C): Spielart, Spiel und Top-ups, die zu einem Besuch/Spiel gehören
begin;

alter table public.entries
  add column if not exists parent_entry_id uuid references public.entries(id) on delete cascade,
  add column if not exists game_type text,
  add column if not exists game_name text;

-- Ein Trip kann erst beendet werden, wenn kein Besuch oder Spiel mehr offen ist
create or replace function public.block_close_with_open_items()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed'
     and exists (select 1 from entries e
                   join group_members m on m.group_id = e.group_id and m.user_id = e.user_id
                  where e.group_id = new.id and m.status = 'accepted'
                    and m.tracking_mode in ('sub_session', 'per_game')
                    and e.entry_type not in ('reload', 'trip_summary')
                    and e.result is null) then
    raise exception 'Es ist noch ein Besuch oder Spiel offen';
  end if;
  return new;
end;
$$;

drop trigger if exists groups_block_close_with_open_items on public.groups;
create trigger groups_block_close_with_open_items
  before update on public.groups
  for each row execute function public.block_close_with_open_items();

commit;
