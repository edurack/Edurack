create schema if not exists edurack_learning;
revoke all on schema edurack_learning from public, anon, authenticated;
create table edurack_learning."simulator_live_attempts" (id text primary key, "track" text, "score" double precision, "total_marks" double precision, "correct_count" double precision, "incorrect_count" double precision, "unanswered_count" double precision, "time_taken_minutes" double precision, "subject_breakdown" jsonb, "created_at" timestamptz, extra jsonb not null default '{}');
alter table edurack_learning."simulator_live_attempts" enable row level security;
