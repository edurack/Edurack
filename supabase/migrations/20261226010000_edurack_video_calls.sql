-- Edurack 1:1 video calls. Server access only (direct Postgres via SUPABASE_DB_URL):
-- the schema is closed to the anon and authenticated API roles and RLS has no policies.
-- Safe to run more than once, on an empty database or after 20261226000000_edurack_video_calls.sql.

-- The earlier tables (text ids) don't fit the current code. Keep them, under another name.
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'edurack_video' and table_name = 'rooms' and column_name = 'id' and data_type = 'text') then
    alter schema edurack_video rename to edurack_video_previous;
  end if;
end $$;

create schema if not exists edurack_video;
revoke all on schema edurack_video from public, anon, authenticated;

create table if not exists edurack_video.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  source_type text not null check (source_type in ('booking', 'batch_one_on_one', 'admin_test')),
  booking_id text,
  batch_session_id text,
  created_by_admin_uid text,
  title text not null default '1:1 session',
  duration_minutes int not null default 30,
  scheduled_start_at timestamptz not null default now(),
  scheduled_end_at timestamptz not null default now() + interval '30 minutes',
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  -- Bumped on every join, so a reload or a second tab replaces the older connection.
  mentor_generation int not null default 0,
  student_generation int not null default 0,
  mentor_seen_at timestamptz,
  student_seen_at timestamptz,
  mentor_joined_at timestamptz,
  student_joined_at timestamptz,
  ended_at timestamptz,
  ended_by text,
  force_turn_relay boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists video_call_rooms_booking on edurack_video.rooms (booking_id) where booking_id is not null;
create unique index if not exists video_call_rooms_batch on edurack_video.rooms (batch_session_id) where batch_session_id is not null;
create index if not exists video_call_rooms_recent on edurack_video.rooms (source_type, created_at desc);

create table if not exists edurack_video.signals (
  id bigint generated always as identity primary key,
  room_id uuid not null references edurack_video.rooms (id) on delete cascade,
  sender_role text not null check (sender_role in ('mentor', 'student')),
  sender_generation int not null,
  target_generation int not null,
  kind text not null check (kind in ('offer', 'answer', 'ice', 'restart')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists video_call_signals_cursor on edurack_video.signals (room_id, id);
create index if not exists video_call_signals_age on edurack_video.signals (created_at);

alter table edurack_video.rooms enable row level security;
alter table edurack_video.signals enable row level security;

-- Keep links that were already emailed to students working: copy booking and batch rooms across.
do $$ begin
  if to_regclass('edurack_video_previous.rooms') is not null then
    insert into edurack_video.rooms (room_code, source_type, booking_id, batch_session_id, title, duration_minutes,
                                     scheduled_start_at, scheduled_end_at, status, force_turn_relay, created_at)
    select room_code, source_type, booking_id, batch_session_id, title, duration_minutes,
           scheduled_start_at, scheduled_end_at, case when status = 'ended' then 'ended' else 'scheduled' end,
           force_turn_relay, created_at
    from edurack_video_previous.rooms
    where source_type <> 'admin_test'
    on conflict do nothing;
  end if;
end $$;
