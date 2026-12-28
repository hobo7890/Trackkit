-- Angenommene Mitglieder eines Trips sehen gegenseitig ihre Trip-Einträge und Namen
begin;

create or replace function public.is_accepted_trip_member(p_group_id uuid, p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members
                  where group_id = p_group_id and user_id = p_user_id and status = 'accepted');
$$;

create or replace function public.shares_trip_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members mine
                   join group_members other on other.group_id = mine.group_id
                  where mine.user_id = auth.uid() and mine.status = 'accepted'
                    and other.user_id = p_user_id and other.status = 'accepted');
$$;

-- Nur Einträge dieses Trips, private Einträge bleiben privat
drop policy if exists entries_trip_members_select on public.entries;
create policy entries_trip_members_select on public.entries
  for select to authenticated
  using (group_id is not null
         and public.is_accepted_trip_member(group_id, auth.uid())
         and public.is_accepted_trip_member(group_id, user_id));

drop policy if exists profiles_trip_members_select on public.profiles;
create policy profiles_trip_members_select on public.profiles
  for select to authenticated
  using (public.shares_trip_with(id));

commit;
