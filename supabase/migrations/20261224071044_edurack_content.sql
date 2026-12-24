-- Run once after the existing four blog tables have been populated.
-- Preserve the original mongo schema and all four blog tables.
set local timezone to 'UTC';
create schema edurack_content;
revoke all on schema edurack_content from public, anon, authenticated;

create table public.free_resources (
 id text primary key, title text not null, description text, exam text not null, category text not null,
 subject text, file_name text not null, mime_type text, size_bytes integer not null,
 bucket text not null, path text not null, published boolean not null default false,
 download_count integer not null default 0, last_downloaded_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz, deleted_at timestamptz,
 extra jsonb not null default '{}'
);
create table public.resource_downloads (
 id text primary key, resource_id text not null, title text, exam text, category text, visitor_id text not null,
 uid text, ip_hash text, at timestamptz not null default now(), extra jsonb not null default '{}'
);
create table public.jee_resources (
 id text primary key, title text not null, description text, exam text not null, exam_year int not null,
 subject_key text not null, chapter_slug text not null, type text not null, file_name text not null,
 mime_type text, size_bytes integer not null, bucket text not null, path text not null unique,
 version text, last_reviewed_at text, display_order integer not null default 0,
 source_confirmed boolean not null default false, published boolean not null default false, published_at timestamptz,
 download_count integer not null default 0, preview_count integer not null default 0, created_by text,
 created_at timestamptz not null default now(), updated_at timestamptz, file_replaced_at timestamptz, deleted_at timestamptz,
 extra jsonb not null default '{}'
);
create table public.jee_resource_events (
 id text primary key, resource_id text not null, type text not null check(type in ('preview','download')),
 subject_key text, chapter_slug text, visitor_id text not null, uid text,
 at timestamptz not null default now(), extra jsonb not null default '{}'
);
alter table public.free_resources enable row level security;
alter table public.resource_downloads enable row level security;
alter table public.jee_resources enable row level security;
alter table public.jee_resource_events enable row level security;
revoke all on public.free_resources,public.resource_downloads,public.jee_resources,public.jee_resource_events
 from public, anon, authenticated;
create index free_library on public.free_resources (exam,category,created_at desc) where published and deleted_at is null;
create index resource_access on public.resource_downloads (resource_id,visitor_id,at desc);
create index resource_recent on public.resource_downloads (at desc);
create index jee_library on public.jee_resources (exam,exam_year,subject_key,chapter_slug) where published and deleted_at is null;
create index jee_access on public.jee_resource_events (resource_id,type,visitor_id,at desc);
create index blog_scheduled_due on public.blog_posts (publish_at) where status='scheduled' and deleted_at is null;
create index blog_dl_history on public.blog_document_downloads (post_id,at desc);
create index blog_popular on public.blog_posts (view_count desc,published_at desc) where status='published' and deleted_at is null;

-- Keep unknown source fields separately, including fields added by later uploads.
insert into public.free_resources
select id,doc->>'title',doc->>'description',doc->>'exam',doc->>'category',doc->>'subject',
 doc->>'fileName',doc->>'mimeType',(doc->>'sizeBytes')::numeric::int,doc->>'bucket',doc->>'path',
 coalesce((doc->>'published')::boolean,false),coalesce((doc->>'downloadCount')::numeric::int,0),
 (doc->>'lastDownloadedAt')::timestamptz,(doc->>'createdAt')::timestamptz,(doc->>'updatedAt')::timestamptz,
 (doc->>'deletedAt')::timestamptz,doc-array['_id','title','description','exam','category','subject','fileName','mimeType',
 'sizeBytes','bucket','path','published','downloadCount','lastDownloadedAt','createdAt','updatedAt','deletedAt']
from mongo.resources;
insert into public.resource_downloads
select id,doc->>'resourceId',doc->>'title',doc->>'exam',doc->>'category',doc->>'visitorId',
 doc->>'uid',doc->>'ipHash',(doc->>'at')::timestamptz,
 doc-array['_id','resourceId','title','exam','category','visitorId','uid','ipHash','at']
from mongo."resourceDownloads";
insert into public.jee_resources
select id,doc->>'title',doc->>'description',doc->>'exam',(doc->>'examYear')::numeric::int,
 doc->>'subjectKey',doc->>'chapterSlug',doc->>'type',doc->>'fileName',doc->>'mimeType',
 (doc->>'sizeBytes')::numeric::int,doc->>'bucket',doc->>'path',doc->>'version',doc->>'lastReviewedAt',
 coalesce((doc->>'displayOrder')::numeric::int,0),coalesce((doc->>'sourceConfirmed')::boolean,false),
 coalesce((doc->>'published')::boolean,false),(doc->>'publishedAt')::timestamptz,
 coalesce((doc->>'downloadCount')::numeric::int,0),coalesce((doc->>'previewCount')::numeric::int,0),
 doc->>'createdBy',(doc->>'createdAt')::timestamptz,(doc->>'updatedAt')::timestamptz,
 (doc->>'fileReplacedAt')::timestamptz,(doc->>'deletedAt')::timestamptz,
 doc-array['_id','title','description','exam','examYear','subjectKey','chapterSlug','type','fileName','mimeType',
 'sizeBytes','bucket','path','version','lastReviewedAt','displayOrder','sourceConfirmed','published','publishedAt',
 'downloadCount','previewCount','createdBy','createdAt','updatedAt','fileReplacedAt','deletedAt']
from mongo."jeeResources";
insert into public.jee_resource_events
select id,doc->>'resourceId',doc->>'type',doc->>'subjectKey',doc->>'chapterSlug',
 doc->>'visitorId',doc->>'uid',(doc->>'at')::timestamptz,
 doc-array['_id','resourceId','type','subjectKey','chapterSlug','visitorId','uid','at']
from mongo."jeeResourceEvents";

-- Only the owner can compare the initial copies and seal the final transfer.
create table edurack_content.cutover (
 name text primary key, initial_rows int not null, fingerprint text not null,
 switched_at timestamptz, final_rows int
);
alter table edurack_content.cutover enable row level security;
revoke all on edurack_content.cutover from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['blog_posts','blog_settings','blog_post_views','blog_document_downloads',
       'free_resources','resource_downloads','jee_resources','jee_resource_events'] loop
   execute format('insert into edurack_content.cutover (name,initial_rows,fingerprint)
     select %L,count(*),md5(coalesce(string_agg(h, %L order by h),%L)) from
       (select md5(to_jsonb(x)::text) h from public.%I x) hashes',t,'','',t);
 end loop;
end $$;
