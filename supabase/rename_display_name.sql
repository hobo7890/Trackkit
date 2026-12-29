-- Anzeigename ändern: Profil und gespeicherte Namenskopien in einem Schritt
begin;

create or replace function public.rename_display_name(p_name text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_new text := btrim(coalesce(p_name, ''));
  v_old text;
  v_conflict boolean := false;
begin
  if v_uid is null then raise exception 'Nicht angemeldet'; end if;
  if v_new = '' or length(v_new) > 40 then raise exception 'Ungültiger Name'; end if;

  select display_name into v_old from profiles where id = v_uid for update;
  if not found then raise exception 'Profil nicht gefunden'; end if;

  update profiles set display_name = v_new where id = v_uid;

  -- Trip-Bilanzen gehören immer zum Account
  update entries set player_name = v_new
   where user_id = v_uid and entry_type = 'trip_summary';

  if v_old is distinct from v_new then
    -- Gibt es den neuen Namen schon als Spieler, wird nichts zusammengeworfen
    v_conflict := exists (select 1 from players where user_id = v_uid and name = v_new)
      and (exists (select 1 from players where user_id = v_uid and name = v_old)
        or exists (select 1 from entries where user_id = v_uid and player_name = v_old and group_id is null));
    if not v_conflict then
      update players set name = v_new where user_id = v_uid and name = v_old;
      update entries set player_name = v_new
       where user_id = v_uid and player_name = v_old and group_id is null;
    end if;
  end if;

  return v_conflict;
end;
$$;

revoke all on function public.rename_display_name(text) from public, anon;
grant execute on function public.rename_display_name(text) to authenticated;

commit;
