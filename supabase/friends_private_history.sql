-- Freunde sehen nur den privaten Verlauf: aus Trips ausschließlich die Abschlussbilanz
begin;

drop policy if exists entries_friends_select on public.entries;
create policy entries_friends_select on public.entries
  for select to authenticated
  using (
    auth.uid() = user_id
    or (
      (group_id is null or entry_type = 'trip_summary')
      and exists (select 1 from public.friendships f
                   where f.status = 'accepted'
                     and ((f.requester_id = auth.uid() and f.addressee_id = entries.user_id)
                       or (f.addressee_id = auth.uid() and f.requester_id = entries.user_id)))
    )
  );

commit;
