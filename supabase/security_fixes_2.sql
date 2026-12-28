begin;

-- Ersteller darf andere nur als offene Einladung eintragen, und nur eigene Freunde
drop policy if exists group_members_insert on public.group_members;
create policy group_members_insert on public.group_members
  for insert to authenticated
  with check (
    exists (select 1 from public.groups g
             where g.id = group_members.group_id and g.owner_id = auth.uid())
    and (
      group_members.user_id = auth.uid()
      or (group_members.status = 'pending'
          and exists (select 1 from public.friendships f
                       where f.status = 'accepted'
                         and ((f.requester_id = auth.uid() and f.addressee_id = group_members.user_id)
                           or (f.addressee_id = auth.uid() and f.requester_id = group_members.user_id))))
    )
  );

-- Suche per Freundescode nur für angemeldete Nutzer
revoke execute on function public.lookup_profile_by_friend_code(text) from public, anon;
grant execute on function public.lookup_profile_by_friend_code(text) to authenticated;

-- Übliche Absicherung für Funktionen mit erhöhten Rechten
alter function public.is_group_member(uuid) set search_path = public;

commit;
