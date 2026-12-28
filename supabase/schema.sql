-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.profiles (
  id uuid NOT NULL,
  display_name text NOT NULL DEFAULT ''::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  friend_code text DEFAULT generate_friend_code() UNIQUE,
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);
CREATE TABLE public.players (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT players_pkey PRIMARY KEY (id),
  CONSTRAINT players_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.locations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT locations_pkey PRIMARY KEY (id),
  CONSTRAINT locations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.games (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT games_pkey PRIMARY KEY (id),
  CONSTRAINT games_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.entries (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  player_name text NOT NULL,
  type text NOT NULL DEFAULT 'deposit'::text,
  amount numeric NOT NULL,
  location_name text NOT NULL,
  note text NOT NULL DEFAULT ''::text,
  result numeric,
  split_group_id text,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  group_id uuid,
  group_session_id uuid,
  participant_session_id uuid,
  entry_type text NOT NULL DEFAULT 'game_entry'::text,
  is_over_budget boolean NOT NULL DEFAULT false,
  trip_summary_group_id uuid,
  parent_entry_id uuid,
  game_type text,
  game_name text,
  CONSTRAINT entries_pkey PRIMARY KEY (id),
  CONSTRAINT entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
  CONSTRAINT entries_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id),
  CONSTRAINT entries_group_session_id_fkey FOREIGN KEY (group_session_id) REFERENCES public.group_sessions(id),
  CONSTRAINT entries_participant_session_id_fkey FOREIGN KEY (participant_session_id) REFERENCES public.participant_sessions(id),
  CONSTRAINT entries_trip_summary_group_id_fkey FOREIGN KEY (trip_summary_group_id) REFERENCES public.groups(id),
  CONSTRAINT entries_parent_entry_id_fkey FOREIGN KEY (parent_entry_id) REFERENCES public.entries(id)
);
CREATE TABLE public.friendships (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL,
  addressee_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT friendships_pkey PRIMARY KEY (id),
  CONSTRAINT friendships_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES auth.users(id),
  CONSTRAINT friendships_addressee_id_fkey FOREIGN KEY (addressee_id) REFERENCES auth.users(id)
);
CREATE TABLE public.groups (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  invite_code text DEFAULT upper(SUBSTRING(replace((gen_random_uuid())::text, '-'::text, ''::text) FROM 1 FOR 8)) UNIQUE,
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'active'::text,
  CONSTRAINT groups_pkey PRIMARY KEY (id),
  CONSTRAINT groups_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id)
);
CREATE TABLE public.group_members (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text DEFAULT 'member'::text,
  joined_at timestamp with time zone DEFAULT now(),
  status text NOT NULL DEFAULT 'accepted'::text,
  tracking_mode text NOT NULL DEFAULT 'trip_total'::text CHECK (tracking_mode = ANY (ARRAY['trip_total'::text, 'sub_session'::text, 'per_game'::text])),
  planned_budget numeric NOT NULL DEFAULT 0,
  final_cash_out numeric,
  CONSTRAINT group_members_pkey PRIMARY KEY (id),
  CONSTRAINT group_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id),
  CONSTRAINT group_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.group_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  created_by uuid NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'active'::text CHECK (status = ANY (ARRAY['open'::text, 'closed'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  start_date date,
  end_date date,
  is_permanent boolean NOT NULL DEFAULT false,
  CONSTRAINT group_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT group_sessions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id),
  CONSTRAINT group_sessions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id)
);
CREATE TABLE public.participant_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  user_id uuid NOT NULL,
  tracking_mode text NOT NULL DEFAULT 'trip_total'::text CHECK (tracking_mode = ANY (ARRAY['trip_total'::text, 'sub_session'::text, 'per_game'::text])),
  planned_budget numeric NOT NULL DEFAULT 0,
  final_cash_out numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT participant_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT participant_sessions_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.group_sessions(id),
  CONSTRAINT participant_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);