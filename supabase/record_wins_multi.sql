-- Mehrere Höchstgewinne je Account: eigene id als Schlüssel statt user_id
begin;
alter table public.record_wins add column if not exists id uuid not null default gen_random_uuid();
alter table public.record_wins drop constraint if exists record_wins_pkey;
alter table public.record_wins add constraint record_wins_pkey primary key (id);
create index if not exists record_wins_user_idx on public.record_wins (user_id);
commit;
