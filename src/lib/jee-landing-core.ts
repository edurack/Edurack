// src/lib/jee-landing-core.ts
//
// SERVER-ONLY. Cheap "how much real content is there" counts for the JEE Main 2027 landing page. Used by the
// sitemap (to list the page only when it is indexable) so it applies the exact same rule as the page's own
// <head>. Every number comes from an existing source of truth and an existing published-only filter.
import { getDb } from "@/lib/mongo";
import { librarySummary } from "@/lib/jee-resource-core";
import { loadTreeRows } from "@/lib/pyq-server";
import { jeePublished } from "@/lib/blog-db";
import { contentDb, one } from "@/lib/content-db";

/** Total JEE questions in the PYQ bank. Reuses the PYQ page's own (10-minute cached) tree, so no extra query. */
export async function jeePyqTotal(): Promise<number> {
  const db = await getDb();
  const rows = await loadTreeRows(db, "jee");
  return rows.reduce((n, r) => n + r.count, 0);
}

/**
 * Published JEE posts: how many, and when the newest was published or edited. Same published rule as
 * blog-public.ts (status "published", not soft-deleted) plus the shared JEE classifier.
 */
export async function jeePostStats(): Promise<{ total: number; latestAt: string | null }> {
  const row = await one(
    await contentDb(),
    "select count(*)::int n,max(greatest(published_at,updated_at)) latest from public.blog_posts where " + jeePublished,
  );
  return { total: row?.n ?? 0, latestAt: row?.latest?.toISOString() ?? null };
}

/** Everything the sitemap needs to decide whether, and with what lastmod, to list /jee-main-2027. Throws on a DB failure. */
export async function jeeLandingMeta(): Promise<{ resources: number; posts: number; pyq: number; lastmod: string | null }> {
  const [sum, posts, pyq] = await Promise.all([librarySummary(), jeePostStats(), jeePyqTotal()]);
  const times = [sum.lastUpdated, posts.latestAt].filter((x): x is string => !!x).map((x) => Date.parse(x));
  return {
    resources: sum.total,
    posts: posts.total,
    pyq,
    lastmod: times.length ? new Date(Math.max(...times)).toISOString() : null,
  };
}
