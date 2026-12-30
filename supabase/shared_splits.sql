-- Geteilte Splits zwischen mehreren Accounts.
-- Schreiben geht nur über die Funktionen unten, direkt kann niemand etwas ändern.
begin;

create table if not exists public.shared_splits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  location_name text not null,
  note text not null default '',
  odds numeric,
  total_amount numeric not null,
  total_result numeric,
  "timestamp" timestamptz not null
);
create table if not exists public.shared_split_slots (
  id uuid primary key default gen_random_uuid(),
  split_id uuid not null references public.shared_splits(id) on delete cascade,
  position int not null,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default '',
  amount numeric not null check (amount >= 0),
  result numeric,
  invite_code text unique,  -- nur gesetzt, solange der Platz frei ist
  entry_id uuid references public.entries(id) on delete set null
);

create or replace function public.is_split_owner(p_split uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_splits where id = p_split and owner_id = auth.uid());
$$;
create or replace function public.is_split_member(p_split uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_split_slots where split_id = p_split and user_id = auth.uid());
$$;

alter table public.shared_splits enable row level security;
alter table public.shared_split_slots enable row level security;
revoke all on public.shared_splits, public.shared_split_slots from anon, authenticated;
grant select on public.shared_splits, public.shared_split_slots to authenticated;

drop policy if exists shared_splits_select on public.shared_splits;
create policy shared_splits_select on public.shared_splits for select to authenticated
  using (owner_id = auth.uid() or public.is_split_member(id));
-- Einladungscodes sieht nur der Ersteller
drop policy if exists shared_split_slots_select on public.shared_split_slots;
create policy shared_split_slots_select on public.shared_split_slots for select to authenticated
  using (user_id = auth.uid() or public.is_split_owner(split_id));

create or replace function public.shared_split_note(p_note text)
returns text language sql immutable as $$
  select case when coalesce(p_note, '') = '' then 'Split' else p_note || ' (Split)' end;
$$;

create or replace function public.create_shared_split(
  p_location text, p_note text, p_odds numeric, p_total_result numeric,
  p_timestamp timestamptz, p_slots jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_split uuid; v_slot record; v_user uuid; v_name text; v_entry uuid;
  v_total numeric := 0; v_cum numeric := 0; v_amount numeric; v_result numeric;
  v_type text; v_own int := 0; v_other int := 0; v_seen uuid[] := '{}';
  v_location text := btrim(coalesce(p_location, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 200);
  v_res numeric := round(p_total_result, 2);
begin
  if v_uid is null then raise exception 'Nicht angemeldet'; end if;
  if v_location = '' then raise exception 'Anbieter fehlt'; end if;
  if p_timestamp is null or p_timestamp > now() + interval '5 minutes' then raise exception 'Ungültiges Datum'; end if;
  if p_slots is null or jsonb_array_length(p_slots) not between 2 and 20 then raise exception 'Ein Split braucht 2 bis 20 Plätze'; end if;

  select coalesce(sum(round((s->>'amount')::numeric, 2)), 0) into v_total from jsonb_array_elements(p_slots) s;
  if not (v_total > 0 and v_total < 1000000000) then raise exception 'Ungültiger Betrag'; end if;
  if p_odds is not null and not (p_odds >= 1.01 and p_odds < 100000) then raise exception 'Quote muss mindestens 1.01 sein'; end if;
  if p_odds is null and v_res is null then raise exception 'Endbetrag fehlt'; end if;
  if v_res is not null and not (v_res >= 0 and v_res < 1000000000) then raise exception 'Ungültiger Endbetrag'; end if;
  if p_odds is not null and v_res > round(v_total * p_odds, 2) then raise exception 'Endbetrag ist höher als der mögliche Gewinn'; end if;

  insert into shared_splits (owner_id, location_name, note, odds, total_amount, total_result, "timestamp")
  values (v_uid, v_location, v_note, p_odds, v_total, v_res, p_timestamp) returning id into v_split;

  for v_slot in select value as s, ordinality as pos from jsonb_array_elements(p_slots) with ordinality loop
    v_type := v_slot.s->>'type';
    v_amount := round((v_slot.s->>'amount')::numeric, 2);
    if v_amount is null or v_amount < 0 then raise exception 'Ungültiger Betrag'; end if;
    -- Auf den Cent verteilen: Die Summe stimmt immer
    v_result := round(v_res * (v_cum + v_amount) / v_total, 2) - round(v_res * v_cum / v_total, 2);
    v_cum := v_cum + v_amount;
    v_user := null; v_name := ''; v_entry := null;

    if v_type = 'local' then
      v_user := v_uid; v_name := btrim(coalesce(v_slot.s->>'name', '')); v_own := v_own + 1;
      if v_name = '' then raise exception 'Spielername fehlt'; end if;
    else
      v_other := v_other + 1;
      if v_amount <= 0 then raise exception 'Jeder geteilte Anteil muss größer als 0 sein'; end if;
      if v_type = 'friend' then
        v_user := (v_slot.s->>'user_id')::uuid;
        if v_user is null or v_user = any(v_seen) or not exists (
             select 1 from friendships f where f.status = 'accepted'
               and ((f.requester_id = v_uid and f.addressee_id = v_user)
                 or (f.addressee_id = v_uid and f.requester_id = v_user))) then
          raise exception 'Nur bestätigte Freunde können direkt eingebunden werden';
        end if;
        v_seen := v_seen || v_user;
        select coalesce(nullif(btrim(display_name), ''), 'Spieler') into v_name from profiles where id = v_user;
        v_name := coalesce(v_name, 'Spieler');
      elsif v_type <> 'link' then
        raise exception 'Unbekannter Platz';
      end if;
    end if;

    if v_user is not null then
      insert into entries (user_id, player_name, type, amount, location_name, note, result, split_group_id, "timestamp")
      values (v_user, v_name, 'deposit', v_amount, v_location, shared_split_note(v_note), v_result, 'sh_' || v_split, p_timestamp)
      returning id into v_entry;
    end if;

    insert into shared_split_slots (split_id, position, user_id, player_name, amount, result, invite_code, entry_id)
    values (v_split, v_slot.pos, v_user, v_name, v_amount, v_result,
            case when v_type = 'link' then replace(gen_random_uuid()::text, '-', '') end, v_entry);
  end loop;

  if v_own = 0 then raise exception 'Mindestens ein eigener Spieler muss dabei sein'; end if;
  if v_other = 0 then raise exception 'Es ist niemand zum Teilen ausgewählt'; end if;
  return v_split;
end;
$$;

create or replace function public.claim_split_slot(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_slot shared_split_slots; v_split shared_splits; v_name text; v_entry uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'Nicht angemeldet'; end if;
  select split_id into v_id from shared_split_slots where invite_code = p_code;
  if not found then raise exception 'Link ungültig oder Platz schon vergeben'; end if;
  -- Sperrt den Split, damit nicht gleichzeitig ausgewertet oder doppelt übernommen wird
  select * into v_split from shared_splits where id = v_id for update;
  select * into v_slot from shared_split_slots where invite_code = p_code for update;
  if not found then raise exception 'Link ungültig oder Platz schon vergeben'; end if;
  if v_split.owner_id = v_uid or exists (select 1 from shared_split_slots where split_id = v_id and user_id = v_uid) then
    raise exception 'Du bist bei diesem Split schon dabei';
  end if;

  select coalesce(nullif(btrim(display_name), ''), 'Spieler') into v_name from profiles where id = v_uid;
  v_name := coalesce(v_name, 'Spieler');
  insert into entries (user_id, player_name, type, amount, location_name, note, result, split_group_id, "timestamp")
  values (v_uid, v_name, 'deposit', v_slot.amount, v_split.location_name, shared_split_note(v_split.note),
          v_slot.result, 'sh_' || v_id, v_split."timestamp")
  returning id into v_entry;
  update shared_split_slots set user_id = v_uid, player_name = v_name, entry_id = v_entry, invite_code = null
   where id = v_slot.id;
  return v_id;
end;
$$;

create or replace function public.settle_shared_split(p_split_id uuid, p_result numeric, p_cashout boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_split shared_splits; v_res numeric := round(p_result, 2); v_max numeric; v_note text;
begin
  select * into v_split from shared_splits where id = p_split_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Nur der Ersteller kann diese Wette auswerten'; end if;
  if v_split.odds is null then raise exception 'Das ist keine Sportwette'; end if;
  v_max := round(v_split.total_amount * v_split.odds, 2);
  if v_res is null or not (v_res >= 0 and v_res <= v_max) then raise exception 'Ungültiger Betrag'; end if;
  if coalesce(p_cashout, false) and not (v_res > 0 and v_res < v_max) then raise exception 'Cashout muss zwischen 0 und dem Gewinn liegen'; end if;

  v_note := regexp_replace(v_split.note, '\s*·\s*Cashout', '', 'g');
  if coalesce(p_cashout, false) then
    v_note := case when v_note = '' then 'Cashout' else v_note || ' · Cashout' end;
  end if;
  update shared_splits set total_result = v_res, note = v_note where id = p_split_id;

  update shared_split_slots s
     set result = round(v_res * t.cum / v_split.total_amount, 2) - round(v_res * (t.cum - s.amount) / v_split.total_amount, 2)
    from (select id, sum(amount) over (order by position) as cum from shared_split_slots where split_id = p_split_id) t
   where s.id = t.id;
  update entries e set result = s.result, note = shared_split_note(v_note)
    from shared_split_slots s where s.split_id = p_split_id and s.entry_id = e.id;
end;
$$;

create or replace function public.delete_shared_split(p_split_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from shared_splits where id = p_split_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Nur der Ersteller kann den ganzen Split löschen'; end if;
  delete from entries where id in (select entry_id from shared_split_slots where split_id = p_split_id);
  delete from shared_splits where id = p_split_id;
end;
$$;

revoke all on function public.create_shared_split(text, text, numeric, numeric, timestamptz, jsonb),
  public.claim_split_slot(text), public.settle_shared_split(uuid, numeric, boolean),
  public.delete_shared_split(uuid) from public, anon;
grant execute on function public.create_shared_split(text, text, numeric, numeric, timestamptz, jsonb),
  public.claim_split_slot(text), public.settle_shared_split(uuid, numeric, boolean),
  public.delete_shared_split(uuid) to authenticated;

commit;
