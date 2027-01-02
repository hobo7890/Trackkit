-- Höchstgewinn: Spiel speichern und für bestätigte Freunde lesbar machen
begin;

alter table public.record_wins add column if not exists game text not null default '';

-- Nur lesen, ändern kann jeder weiterhin nur den eigenen Rekord
drop policy if exists record_wins_friends_select on public.record_wins;
create policy record_wins_friends_select on public.record_wins for select to authenticated
  using (exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester_id = auth.uid() and f.addressee_id = record_wins.user_id)
         or (f.addressee_id = auth.uid() and f.requester_id = record_wins.user_id))
  ));

commit;
