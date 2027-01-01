-- Konto löschen. Gemeinsame Trips und Splits bleiben für die anderen erhalten.
begin;

create or replace function public.delete_my_account(p_confirm text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_group record;
  v_next uuid;
begin
  if v_uid is null then raise exception 'Nicht angemeldet'; end if;
  if p_confirm is distinct from 'LÖSCHEN' then raise exception 'Bestätigung fehlt'; end if;

  -- Eigene Trips an das dienstälteste Mitglied übergeben, sonst löschen
  for v_group in select id, status from groups where owner_id = v_uid for update loop
    select user_id into v_next from group_members
     where group_id = v_group.id and user_id <> v_uid and status = 'accepted'
     order by joined_at nulls last, id limit 1;
    if v_next is null then
      delete from groups where id = v_group.id;
    else
      update groups set owner_id = v_next where id = v_group.id;
      -- Beendete Trips sind gesperrt, dort zählt nur owner_id
      if v_group.status is distinct from 'closed' then
        update group_members set role = 'owner' where group_id = v_group.id and user_id = v_next;
      end if;
    end if;
  end loop;

  -- Sonst würden auch Sitzungsdaten anderer Mitglieder mitgelöscht
  update group_sessions s set created_by = g.owner_id
    from groups g where g.id = s.group_id and s.created_by = v_uid and g.owner_id <> v_uid;

  -- Splits von anderen: Der Anteil bleibt für die Summe stehen, ohne Namen
  update shared_split_slots s set player_name = 'Gelöschter Account', user_id = null, entry_id = null
    from shared_splits o where o.id = s.split_id and s.user_id = v_uid and o.owner_id <> v_uid;

  -- Eigene geteilte Splits bleiben vollständig: Ein Teilnehmer wird Ersteller
  for v_group in select id from shared_splits where owner_id = v_uid for update loop
    select user_id into v_next from shared_split_slots
     where split_id = v_group.id and user_id is not null and user_id <> v_uid
     order by position limit 1;
    if v_next is null then
      delete from shared_splits where id = v_group.id;
    else
      update shared_split_slots set player_name = 'Gelöschter Account', user_id = null, entry_id = null, invite_code = null
       where split_id = v_group.id and user_id = v_uid;
      update shared_splits set owner_id = v_next where id = v_group.id;
    end if;
  end loop;

  -- Login-Account. Alles Persönliche hängt daran und wird mitgelöscht
  delete from auth.users where id = v_uid;
  if not found then raise exception 'Konto nicht gefunden'; end if;
end;
$$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

commit;
