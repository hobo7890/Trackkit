-- Sicherheitslücken bei Freundschaften und Trip-Mitgliedern schließen
begin;

-- Freundschaften: Nur der Empfänger darf eine Anfrage beantworten
drop policy if exists friendships_update_addressee on public.friendships;
create policy friendships_update_addressee on public.friendships
  for update to authenticated
  using (auth.uid() = addressee_id)
  with check (auth.uid() = addressee_id);

-- ... und dabei nur den Status ändern, nicht wer beteiligt ist
revoke update on public.friendships from anon, authenticated;
grant update (status, updated_at) on public.friendships to authenticated;

-- Trips: Mitglieder direkt anlegen darf nur der Ersteller (Beitritt per Code läuft über die Funktion)
drop policy if exists group_members_insert on public.group_members;
create policy group_members_insert on public.group_members
  for insert to authenticated
  with check (exists (select 1 from public.groups g
                       where g.id = group_members.group_id and g.owner_id = auth.uid()));

-- Beim eigenen Eintrag darf man nicht Trip, Person oder Rolle umschreiben
revoke update on public.group_members from anon, authenticated;
grant update (status, tracking_mode, planned_budget, final_cash_out)
  on public.group_members to authenticated;

commit;
