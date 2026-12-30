-- Alle Beteiligten sehen alle Plätze eines Splits, den Einladungscode aber nur der Ersteller
begin;

create or replace function public.visible_split_slots()
returns table (id uuid, split_id uuid, "position" int, user_id uuid, player_name text,
               amount numeric, result numeric, invite_code text, is_free boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.split_id, s.position, s.user_id, s.player_name, s.amount, s.result,
         case when p.owner_id = auth.uid() then s.invite_code end,
         s.invite_code is not null
    from shared_split_slots s
    join shared_splits p on p.id = s.split_id
   where p.owner_id = auth.uid() or public.is_split_member(p.id);
$$;

revoke all on function public.visible_split_slots() from public, anon;
grant execute on function public.visible_split_slots() to authenticated;

commit;
