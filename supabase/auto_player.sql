-- Neuer Account: automatisch einen Spieler mit dem Anzeigenamen anlegen
begin;

create or replace function public.create_first_player()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if btrim(coalesce(new.display_name, '')) <> ''
     and not exists (select 1 from players where user_id = new.id) then
    insert into players (user_id, name) values (new.id, btrim(new.display_name));
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_create_first_player on public.profiles;
create trigger profiles_create_first_player
  after insert on public.profiles
  for each row execute function public.create_first_player();

commit;
