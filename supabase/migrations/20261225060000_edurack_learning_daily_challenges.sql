create table edurack_learning."daily_pyq" (id text primary key, "key" text, "created_at" timestamptz, "day" text, "exam" text, "question_id" text, extra jsonb not null default '{}');
alter table edurack_learning."daily_pyq" enable row level security;
create unique index on edurack_learning."daily_pyq" ("key");
create table edurack_learning."challenges" (id text primary key, "code" text, "creator_uid" text, "creator_name" text, "exam" text, "question_ids" jsonb, "duration_sec" double precision, "source_drill_id" text, "created_at" timestamptz, "expires_at" timestamptz, extra jsonb not null default '{}');
alter table edurack_learning."challenges" enable row level security;
create unique index on edurack_learning."challenges" ("code");
create index on edurack_learning."challenges" ("creator_uid","created_at");
