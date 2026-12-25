-- json, not jsonb: subject and class order must stay as stored.
create table edurack_learning."syllabus" (id text primary key, "syllabus" json, "version" double precision, extra jsonb not null default '{}');
alter table edurack_learning."syllabus" enable row level security;
