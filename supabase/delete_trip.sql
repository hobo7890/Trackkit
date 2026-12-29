-- Trip löschen: Beendet = nur die Abschlussbilanz bleibt. Laufend = alle Trip-Einträge weg.
begin;

create or replace function public.clean_up_trip_entries()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from entries
   where group_id = old.id
     and (old.status is distinct from 'closed' or entry_type is distinct from 'trip_summary');
  return old;
end;
$$;

drop trigger if exists groups_clean_up_entries on public.groups;
create trigger groups_clean_up_entries
  before delete on public.groups
  for each row execute function public.clean_up_trip_entries();

commit;
