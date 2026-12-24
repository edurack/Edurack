// src/server-functions/blog-public.ts
//
// Public reads only — no admin token, callable from anyone's browser. The
// one rule every function here must never break: a draft, scheduled,
// archived, or soft-deleted post must NEVER be returned, and a lookup that
// finds one must respond exactly like it found nothing at all — same
// status, same shape — so a guessed or leaked slug can't be used to tell
// "doesn't exist" apart from "exists but isn't public yet."
import { createServerFn } from "@tanstack/react-start";
import { getDb } from "@/lib/mongo";
import { blogSettings, published, jeePublished, summary, recordBlogView } from "@/lib/blog-db";
import { contentDb, docs, one, type Sql } from "@/lib/content-db";
import { getCurrentRequest } from "@/lib/get-request";
import type {
  BlogCategory,
  BlogDocument,
  BlogPromoAudience,
  BlogPromoConfig,
  PublicBlogDocument,
  PublicBlogPost,
  PublicBlogPostSummary,
} from "@/lib/blog-types";
import { DEFAULT_BLOG_PROMO_SETTINGS, MAX_FEATURED_POSTS } from "@/lib/blog-types";
import type { ExamKey } from "@/lib/admin-types";
import { EMPTY_JEE_LANDING_BLOG, JEE_UPDATES_CATEGORY, type JeeLandingBlog } from "@/lib/jee-landing-types";

// Same header-based lookup used for session/device tracking elsewhere
// (see server-functions/sessions.ts) — the IP is read server-side from
// the request, never trusted from the client body.
function getClientIp(): string {
  const request = getCurrentRequest();
  return request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request?.headers.get("x-real-ip") ?? "unknown";
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) return value;
  return null;
}

function mapToSummary(r: any): PublicBlogPostSummary {
  return {
    id: String(r._id),
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt ?? "",
    category: r.category as BlogCategory,
    tags: (r.tags as string[]) ?? [],
    examKey: (r.examKey as ExamKey | null) ?? null,
    track: r.track ?? null,
    coverImageUrl: (r.coverImageUrl as string | null) ?? null,
    coverImageAlt: r.coverImageAlt ?? "",
    readingTimeMinutes: (r.readingTimeMinutes as number) ?? 1,
    author: r.author ?? { name: "Edurack Team", photoUrl: null, bio: null, mentorId: null },
    pinned: Boolean(r.pinned),
    relatedBundleId: (r.relatedBundleId as string | null) ?? null,
    relatedBatchId: (r.relatedBatchId as string | null) ?? null,
    viewCount: (r.viewCount as number) ?? 0,
    publishedAt: toIso(r.publishedAt),
    updatedAt: toIso(r.updatedAt),
    substantiveUpdate: Boolean(r.substantiveUpdate),
  };
}

// Metadata only. The bucket/path/externalUrl of a document must never be part
// of a public response — the file is released one request at a time by
// getBlogDocumentDownload, after the caller's login is verified.
function toPublicDocuments(raw: unknown): PublicBlogDocument[] {
  if (!Array.isArray(raw)) return [];
  return (raw as BlogDocument[]).map((d) => ({
    id: String(d.id),
    title: String(d.title ?? d.fileName ?? "Document"),
    description: String(d.description ?? ""),
    fileName: String(d.fileName ?? "document"),
    mimeType: String(d.mimeType ?? "application/octet-stream"),
    sizeBytes: typeof d.sizeBytes === "number" ? d.sizeBytes : 0,
  }));
}

function mapToFull(r: any): PublicBlogPost {
  const summary = mapToSummary(r);
  return {
    ...summary,
    documents: toPublicDocuments(r.documents),
    bodyMarkdown: r.bodyMarkdown ?? "",
    seoTitle: (r.seoTitleOverride as string) || r.title,
    seoDescription: (r.seoDescriptionOverride as string) || r.excerpt || "",
  };
}

const PAGE_SIZE = 12;

export const listPublishedPosts = createServerFn({ method: "GET" })
  .validator((data: { page?: number; category?: BlogCategory; examKey?: ExamKey } = {}) => data)
  .handler(async ({ data }) => {
    const db = await contentDb();
    const page = Math.min(1000000, Math.max(1, Math.trunc(Number(data.page)) || 1));
    const where = published + " and ($1::text is null or category=$1) and ($2::text is null or exam_key=$2)";
    const filters = [data.category || null, data.examKey || null];
    const [rows, count, featured] = await Promise.all([
      docs(
        db,
        "select " +
          summary +
          " from public.blog_posts where " +
          where +
          " order by published_at desc nulls last,id limit $3 offset $4",
        [...filters, PAGE_SIZE, (page - 1) * PAGE_SIZE],
      ),
      one(db, "select count(*)::int n from public.blog_posts where " + where, filters),
      page === 1 && !data.category && !data.examKey
        ? docs(
            db,
            "select " +
              summary +
              " from public.blog_posts where " +
              published +
              " and pinned order by published_at desc nulls last,id limit $1",
            [MAX_FEATURED_POSTS],
          )
        : Promise.resolve([]),
    ]);
    const total = count?.n ?? 0;
    return {
      posts: rows.map(mapToSummary),
      featured: featured.map(mapToSummary),
      page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    };
  });

// Used by the SSR route loader for /blog/$slug — must be a full, deliberate
// "is this actually public right now" check, not just "find by slug."
export const getPublishedPostBySlug = createServerFn({ method: "GET" })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    const row = await one(await contentDb(), "select * from public.blog_posts where " + published + " and slug=$1", [
      data.slug,
    ]);
    if (!row) return { post: null };
    return { post: mapToFull(row) };
  });

// ─── JEE Main 2027 landing page ───────────────────────────────────────────
// The two article blocks on /jee-main-2027: "Latest updates" (JEE posts in the Exam News category) and
// "Preparation guides" (every other JEE post, never repeating one already shown above). Same publication filter as
// every read in this file, so a draft, scheduled, archived or soft-deleted post can never appear here — and a post
// drops out the moment it is unpublished (the next uncached read no longer matches it). bodyMarkdown is never loaded.
// A failure returns an empty result: the landing page must still render without its article blocks.
const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export async function loadJeeBlogSections(
  opts: { updatesLimit?: number; guidesLimit?: number } = {},
): Promise<JeeLandingBlog> {
  try {
    const db = await contentDb();
    const sql = "select " + summary + " from public.blog_posts where " + jeePublished;
    const [updateRows, count] = await Promise.all([
      docs(db, sql + " and category=$1 order by published_at desc nulls last,id limit $2", [
        JEE_UPDATES_CATEGORY,
        clampInt(opts.updatesLimit, 1, 6, 3),
      ]),
      one(db, "select count(*)::int n from public.blog_posts where " + jeePublished),
    ]);
    const guideRows = await docs(db, sql + " and id<>all($1::text[]) order by published_at desc nulls last,id limit $2", [
      updateRows.map((r) => r._id),
      clampInt(opts.guidesLimit, 1, 6, 3),
    ]);
    return { updates: updateRows.map(mapToSummary), guides: guideRows.map(mapToSummary), total: count?.n ?? 0 };
  } catch (e) {
    console.error("[blog-public] JEE landing posts failed:", e);
    return EMPTY_JEE_LANDING_BLOG;
  }
}

// Shared by listRelatedPosts and getBlogSidebarData.
async function queryRelated(db: Sql, data: { postId: string; category: BlogCategory; examKey?: ExamKey | null }) {
  const rows = await docs(
    db,
    "select " +
      summary +
      " from public.blog_posts where " +
      published +
      " and id<>$1 and (category=$2 or exam_key=$3) order by (category=$2) desc nulls last,published_at desc nulls last,id limit 4",
    [data.postId, data.category, data.examKey ?? null],
  );
  return rows.map(mapToSummary);
}

export const listRelatedPosts = createServerFn({ method: "GET" })
  .validator((data: { postId: string; category: BlogCategory; examKey?: ExamKey | null }) => data)
  .handler(async ({ data }) => {
    return { posts: await queryRelated(await contentDb(), data) };
  });

// ─── Blog post sidebar ────────────────────────────────────────────────────
// Everything the right-hand rail and the "Keep reading" row show, fetched in
// the route LOADER so it is part of the server-rendered HTML. That is the point:
// crawlers that read a post also follow the links to related, latest and
// popular posts and to each category — instead of seeing an empty rail that
// only fills in after JavaScript runs.
export const getBlogSidebarData = createServerFn({ method: "GET" })
  .validator((data: { postId: string; category: BlogCategory; examKey?: ExamKey | null }) => data)
  .handler(async ({ data }) => {
    const db = await contentDb();
    const [related, latestRows, categoryRows, thisPost] = await Promise.all([
      queryRelated(db, data),
      docs(
        db,
        "select " +
          summary +
          " from public.blog_posts where " +
          published +
          " and id<>$1 order by published_at desc nulls last,id limit 5",
        [data.postId],
      ),
      docs(db, "select category as id,count(*)::int n from public.blog_posts where " + published + " group by category"),
      one(db, "select title,tags from public.blog_posts where " + published + " and id=$1", [data.postId]),
    ]);
    // NEET chapter pages this post is about + the most repeated topics, so a crawler on
    // a post can reach the weightage pages. Blueprint data stays server-side (dynamic import).
    const { neetLinksForPost } = await import("@/lib/blog-links-server");
    const neet = neetLinksForPost({
      title: String(thisPost?.title ?? ""),
      tags: Array.isArray(thisPost?.tags) ? thisPost.tags.map(String) : [],
      category: data.category,
      examKey: data.examKey ?? null,
    });

    // "Most read" skips anything already shown under "Latest" so the two lists never repeat.
    const popularRows = await docs(
      db,
      "select " +
        summary +
        " from public.blog_posts where " +
        published +
        " and id<>all($1::text[]) order by view_count desc,published_at desc nulls last,id limit 5",
      [[data.postId, ...latestRows.map((r) => r._id)]],
    );
    return {
      related,
      latest: latestRows.map(mapToSummary),
      popular: popularRows.map(mapToSummary),
      categories: categoryRows
        .map((r: any) => ({ category: r._id as BlogCategory, count: r.n as number }))
        .sort((a: any, b: any) => b.count - a.count),
      chapters: neet.chapters,
      topics: neet.topics,
    };
  });

// Only the first visit per public slug and IP increases the public view count.
export const incrementBlogViewCount = createServerFn({ method: "POST" })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }) => {
    await recordBlogView(data.slug, getClientIp(), getCurrentRequest()?.headers.get("user-agent") ?? "unknown");
    return { ok: true };
  });

// ─── Free-test popup (public) ─────────────────────────────────────────────
// Returns the popup config for one audience, or null when nothing should be
// shown. A JEE/NEET audience with no usable link of its own falls back to the
// "general" popup, so switching on just the general one still covers every
// blog page until a dedicated link is added.
function usablePromo(c: any): BlogPromoConfig | null {
  if (!c?.enabled || typeof c.url !== "string" || !c.url) return null;
  const okUrl = (c.url.startsWith("/") && !c.url.startsWith("//")) || /^https:\/\//i.test(c.url);
  if (!okUrl) return null;
  const d = DEFAULT_BLOG_PROMO_SETTINGS.general;
  return {
    enabled: true,
    url: c.url,
    title: c.title || d.title,
    message: c.message || d.message,
    buttonLabel: c.buttonLabel || d.buttonLabel,
  };
}

export const getBlogPromoPopup = createServerFn({ method: "GET" })
  .validator((data: { audience: BlogPromoAudience }) => data)
  .handler(async ({ data }) => {
    const s = (await blogSettings()) ?? {};
    const audience: BlogPromoAudience = ["jee", "neet", "general"].includes(data.audience) ? data.audience : "general";
    const popup = usablePromo(s[audience]) ?? (audience !== "general" ? usablePromo(s.general) : null);
    return { popup };
  });

// ─── Callback request from a blog page ────────────────────────────────────
// Writes into the SAME `callbackRequests` collection the /contact form uses,
// so these leads show up in the admin dashboard's existing callback list with
// no admin changes. The blog origin is visible there in the topic chip
// ("Blog: <post slug>").
//
// Public + unauthenticated, so it defends itself: a hidden honeypot field
// (bots fill it, people never see it), a 24h de-dupe per phone number, and a
// per-IP hourly cap.
const BLOG_CALLBACK_EXAMS = ["NEET", "JEE", "CUET", "IPMAT", "Dual Track"] as const;
const BLOG_CALLBACK_CLASSES = ["11th", "12th", "Dropper", "Other"] as const;

export const requestBlogCallback = createServerFn({ method: "POST" })
  .validator(
    (data: {
      studentName: string;
      mobileNumber: string;
      examTrack: string;
      academicClass: string;
      postSlug?: string;
      website?: string; // honeypot
    }) => data,
  )
  .handler(async ({ data }) => {
    // Honeypot tripped: pretend success, store nothing.
    if (data.website && data.website.trim()) return { ok: true };

    const name = (data.studentName ?? "").trim().slice(0, 80);
    if (name.length < 2) throw new Error("Please enter your name.");
    if (!/^[6-9]\d{9}$/.test(data.mobileNumber ?? "")) throw new Error("Enter a valid 10-digit mobile number.");
    if (!(BLOG_CALLBACK_EXAMS as readonly string[]).includes(data.examTrack)) throw new Error("Select your target exam.");
    if (!(BLOG_CALLBACK_CLASSES as readonly string[]).includes(data.academicClass))
      throw new Error("Select your current class.");

    const slug = (data.postSlug ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);
    const db = await getDb();
    const col = db.collection("callbackRequests");
    const now = Date.now();

    // Same number already asked in the last 24h → treat as done, don't
    // create a second lead for the team to call twice.
    const dupe = await col.findOne({
      mobileNumber: data.mobileNumber,
      requestedAt: { $gte: new Date(now - 24 * 60 * 60 * 1000) },
    });
    if (dupe) return { ok: true };

    const ip = getClientIp();
    if (ip !== "unknown") {
      const recent = await col.countDocuments({ ip, requestedAt: { $gte: new Date(now - 60 * 60 * 1000) } });
      if (recent >= 8) throw new Error("Too many requests from your network. Please try again later.");
    }

    await col.insertOne({
      studentName: name,
      mobileNumber: data.mobileNumber,
      examTrack: data.examTrack,
      academicClass: data.academicClass,
      discussionTopic: slug ? `Blog: ${slug}`.slice(0, 60) : "Blog enquiry",
      source: "blog",
      sourcePostSlug: slug || null,
      ip,
      status: "pending",
      requestedAt: new Date(),
      contactedAt: null,
    });
    return { ok: true };
  });
