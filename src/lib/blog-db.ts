import { contentDb, docs, insertDoc, one, transaction, type Row, type Sql } from "./content-db";

export const published = "status='published' and deleted_at is null";
export const jeePublished = published + " and (exam_key='jee' or category='jeeStrategy')";
export const summary =
  "id,slug,title,excerpt,category,tags,exam_key,track,cover_image_url,cover_image_alt,reading_time_minutes,author,pinned,related_bundle_id,related_batch_id,view_count,published_at,updated_at,substantive_update";

export async function slugTaken(db: Sql, slug: string, except?: string) {
  return !!(await one(db, "select id from public.blog_posts where slug=$1 and id<>$2", [slug, except ?? ""]));
}
export async function blogSettings() {
  return (await one(await contentDb(), "select settings from public.blog_settings where id='promoPopup'"))?.settings;
}
export async function matchingSlugs(slugs: string[]) {
  const rows = await docs(await contentDb(), "select slug from public.blog_posts where slug=any($1::text[])", [slugs]);
  return new Set(rows.map((r) => String(r.slug)));
}
export async function importPosts(posts: Row[], publish = false) {
  return transaction(async (db) => {
    const inserted = new Set<string>();
    for (const post of posts) {
      const id = await insertDoc(
        db,
        "blog_posts",
        post,
        {
          status: publish ? "published" : "draft",
          publishedAt: publish ? new Date() : null,
        },
        true,
      );
      if (id) inserted.add(post.slug);
    }
    return inserted;
  });
}
export async function lockedPost(db: Sql, id: string) {
  const row = await one(db, "select * from public.blog_posts where id=$1 and deleted_at is null for update", [id]);
  if (!row) throw new Error("Post not found.");
  return row;
}
export async function recordBlogView(slug: string, ip: string, agent: string) {
  return transaction(async (db) => {
    // Lock in post, then visitor order. Two first views cannot both increment the post.
    const post = await one(db, "select id from public.blog_posts where " + published + " and slug=$1 for update", [slug]);
    if (!post) return;
    const res = await db.query(
      "insert into public.blog_post_views (slug,ip,user_agent,first_viewed_at,last_viewed_at,hit_count) values ($1,$2,$3,now(),now(),1) on conflict (slug,ip) do nothing",
      [slug, ip, agent],
    );
    if (res.rowCount) await db.query("update public.blog_posts set view_count=view_count+1 where id=$1", [post._id]);
    else
      await db.query(
        "update public.blog_post_views set last_viewed_at=greatest(last_viewed_at,now()),hit_count=hit_count+1 where slug=$1 and ip=$2",
        [slug, ip],
      );
  });
}
export async function publishScheduled() {
  const db = await contentDb();
  const result = await db.query(
    "update public.blog_posts set status='published',publish_at=null,published_at=coalesce(published_at,now()),updated_at=now() where status='scheduled' and publish_at<=now() and deleted_at is null",
  );
  return { published: result.rowCount ?? 0 };
}
