-- End-to-end 1:1 mentorship video calls (Cloudflare TURN + server-validated signaling).
-- Stored in a dedicated private schema so anon/public PostgREST clients can never
-- read or inject signaling payloads or join unauthorized rooms.

create schema if not exists edurack_video;
revoke all on schema edurack_video from public, anon, authenticated;

create table if not exists edurack_video.rooms (
  id text primary key,
  room_code text not null unique,
  source_type text not null check (source_type in ('booking', 'batch_one_on_one', 'admin_test')),
  booking_id text,
  batch_session_id text,
  batch_id text,
  mentor_id text,
  student_uid text,
  created_by_admin_uid text,
  title text not null,
  mentor_name text not null default 'Mentor',
  student_name text not null default 'Student',
  duration_minutes int not null default 30 check (duration_minutes between 5 and 240),
  scheduled_start_at timestamptz not null,
  scheduled_end_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  force_turn_relay boolean not null default false,
  mentor_generation int not null default 0,
  student_generation int not null default 0,
  mentor_joined_at timestamptz,
  student_joined_at timestamptz,
  ended_at timestamptz,
  ended_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists video_rooms_booking_uidx
  on edurack_video.rooms (booking_id) where booking_id is not null;
create unique index if not exists video_rooms_batch_session_uidx
  on edurack_video.rooms (batch_session_id) where batch_session_id is not null;
create index if not exists video_rooms_source_created_idx
  on edurack_video.rooms (source_type, created_at desc);

create table if not exists edurack_video.signals (
  id bigserial primary key,
  room_id text not null references edurack_video.rooms(id) on delete cascade,
  sender_role text not null check (sender_role in ('mentor', 'student')),
  sender_generation int not null,
  kind text not null check (kind in ('join', 'offer', 'answer', 'ice', 'ice_restart', 'bye')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists video_signals_room_cursor_idx
  on edurack_video.signals (room_id, id);

alter table edurack_video.rooms enable row level security;
alter table edurack_video.signals enable row level security;

revoke all on edurack_video.rooms, edurack_video.signals
  from public, anon, authenticated;
