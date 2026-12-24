-- Read-only. This compares the original staging snapshot, not the live MongoDB server.
with src as (
 select doc->>'slug' slug,coalesce(doc->>'ip','unknown') ip,coalesce((doc->>'hitCount')::numeric::int,1) hits
 from mongo."blogPostViews"
), grouped as (
 select slug,ip,sum(hits) hits from src where slug is not null group by slug,ip
)
select (select count(*) from src) raw_views,(select count(*) from src where slug is null) missing_slug,
 (select count(*) from grouped) distinct_pairs,(select count(*) from public.blog_post_views) imported_pairs,
 (select sum(hits) from src) raw_hits,(select sum(hit_count) from public.blog_post_views) imported_hits,
 (select count(*) from grouped g full join public.blog_post_views v using(slug,ip)
 where g.hits is distinct from v.hit_count) pair_differences,
 (select count(*) from mongo."blogPosts" m full join public.blog_posts p using(id)
 where m.doc->>'slug' is distinct from p.slug or m.doc->>'bodyMarkdown' is distinct from p.body_markdown
 or (m.doc->>'updatedAt')::timestamptz is distinct from p.updated_at) post_differences;
