-- Beendete Trips sind nur noch zum Ansehen da
begin;

create or replace function public.block_closed_trip_entries()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.group_id is not null and new.entry_type is distinct from 'trip_summary'
     and exists (select 1 from groups where id = new.group_id and status = 'closed') then
    raise exception 'Dieser Trip ist bereits beendet';
  end if;
  return new;
end;
$$;

drop trigger if exists entries_block_closed_trip on public.entries;
create trigger entries_block_closed_trip
  before insert or update on public.entries
  for each row execute function public.block_closed_trip_entries();

create or replace function public.block_closed_trip_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from groups where id = new.group_id and status = 'closed') then
    raise exception 'Dieser Trip ist bereits beendet';
  end if;
  return new;
end;
$$;

drop trigger if exists group_members_block_closed_trip on public.group_members;
create trigger group_members_block_closed_trip
  before insert or update on public.group_members
  for each row execute function public.block_closed_trip_members();

commit;
