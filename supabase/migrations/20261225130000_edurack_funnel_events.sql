create schema edurack_analytics;
revoke all on schema edurack_analytics from public, anon, authenticated;
create table edurack_analytics.funnel_events (
  id text primary key, event text, path text, source text, landing boolean, detail text, at timestamptz not null
);
alter table edurack_analytics.funnel_events enable row level security;
create index on edurack_analytics.funnel_events (at);
create index on edurack_analytics.funnel_events (event, at desc);
