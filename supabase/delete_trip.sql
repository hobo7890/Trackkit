-- Trip löschen entfernt alles: Einträge und Abschlussbilanzen aller Mitglieder
begin;

create or replace function public.clean_up_trip_entries()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from entries where group_id = old.id or trip_summary_group_id = old.id;
  return old;
end;
$$;

drop trigger if exists groups_clean_up_entries on public.groups;
create trigger groups_clean_up_entries
  before delete on public.groups
  for each row execute function public.clean_up_trip_entries();

commit;
