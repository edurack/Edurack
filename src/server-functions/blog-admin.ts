// src/server-functions/blog-admin.ts
//
// Admin-side functions for the Blog module (renders as its own "Blog" tab
// in admin.dashboard.tsx). Deliberately its own file, not appended to
// admin.ts — same convention promoter-admin.ts and mentor-auth.ts already
// follow: this module's admin auth check is self-contained rather than
// imported from admin.ts, because requireAdmin (or requirePromoter, in the
// promoter build) must never be exported/imported cross-file between
// server-functions/*.ts files — doing so previously broke TanStack Start's
// client-bundle stripping of node:crypto. Every file duplicates its own
// private check instead.
import { createServerFn } from "@tanstack/react-start";
import { logAdminAction } from "@/lib/team-core";
import { adminAuth } from "@/lib/firebase-admin";
import { contentDb, transaction, insertDoc, changeDoc, docs, one, type Row } from "@/lib/content-db";
import { blogSettings, slugTaken, lockedPost, publishScheduled } from "@/lib/blog-db";
import { estimateReadingTimeMinutes } from "@/lib/blog-content";
import type {
  BlogPost,
  BlogPostInput,
  BlogPostStatus,
  BlogCategory,
  BlogPromoSettings,
  BlogDocument,
} from "@/lib/blog-types";
import { BLOG_PROMO_AUDIENCES, DEFAULT_BLOG_PROMO_SETTINGS, MAX_BLOG_DOCUMENTS } from "@/lib/blog-types";
import type { ExamKey, Track } from "@/lib/admin-types";

async function requireAdmin(token: string) {
  const decoded = await adminAuth.verifyIdToken(token);
  if (decoded.admin !== true) {
    throw new Error("Forbidden: admin access required");
  }
  return decoded;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// ─── Attached documents ───────────────────────────────────────────────────
// Everything the editor sends is re-validated here: ids, names and storage
// locations end up in download responses and Content-Disposition headers, so
// nothing from the client is trusted as-is.
function cleanDocuments(raw: unknown): BlogDocument[] {
  if (!Array.isArray(raw)) return [];
  const out: BlogDocument[] = [];
  const seen = new Set<string>();
  for (const r of raw.slice(0, MAX_BLOG_DOCUMENTS)) {
    if (!r || typeof r !== "object") continue;
    const d = r as Record<string, unknown>;
    const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

    const id = str(d.id, 40);
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(id) || seen.has(id)) continue;

    const bucket = str(d.bucket, 63);
    const path = str(d.path, 300);
    const hasStorage =
      /^[a-z0-9][a-z0-9._-]{1,62}$/.test(bucket) && path.length > 0 && !path.startsWith("/") && !path.includes("..");
    const externalUrl = str(d.externalUrl, 600);
    const hasExternal = /^https:\/\//i.test(externalUrl);
    if (!hasStorage && !hasExternal) continue;

    const fileName = str(d.fileName, 120).replace(/[^\w.\- ()]/g, "-") || "document";
    seen.add(id);
    out.push({
      id,
      title: str(d.title, 120) || fileName,
      description: str(d.description, 300),
      fileName,
      mimeType: str(d.mimeType, 100) || "application/octet-stream",
      sizeBytes: typeof d.sizeBytes === "number" && d.sizeBytes >= 0 ? Math.floor(d.sizeBytes) : 0,
      bucket: hasStorage ? bucket : null,
      path: hasStorage ? path : null,
      externalUrl: !hasStorage && hasExternal ? externalUrl : null,
    });
  }
  return out;
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) return value;
  return null;
}

function mapDocToAdminPost(r: any): BlogPost {
  return {
    id: String(r._id),
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt ?? "",
    status: (r.status as BlogPostStatus) ?? "draft",
    category: (r.category as BlogCategory) ?? "platformUpdates",
    tags: (r.tags as string[]) ?? [],
    examKey: (r.examKey as ExamKey | null) ?? null,
    track: (r.track as Track | null) ?? null,
    coverImageUrl: (r.coverImageUrl as string | null) ?? null,
    coverImageAlt: r.coverImageAlt ?? "",
    bodyMarkdown: r.bodyMarkdown ?? "",
    readingTimeMinutes: (r.readingTimeMinutes as number) ?? 1,
    author: r.author ?? { name: "Edurack Team", photoUrl: null, bio: null, mentorId: null },
    pinned: Boolean(r.pinned),
    relatedBundleId: (r.relatedBundleId as string | null) ?? null,
    relatedBatchId: (r.relatedBatchId as string | null) ?? null,
    documents: cleanDocuments(r.documents),
    seoTitleOverride: (r.seoTitleOverride as string | null) ?? null,
    seoDescriptionOverride: (r.seoDescriptionOverride as string | null) ?? null,
    viewCount: (r.viewCount as number) ?? 0,
    publishAt: toIso(r.publishAt),
    publishedAt: toIso(r.publishedAt),
    updatedAt: toIso(r.updatedAt),
    substantiveUpdate: Boolean(r.substantiveUpdate),
    deletedAt: toIso(r.deletedAt),
    createdAt: toIso(r.createdAt) ?? new Date().toISOString(),
  };
}

// ─── Slug availability ───────────────────────────────────────────────────
// Called by the editor as the admin types a title (client debounces this),
// and re-checked server-side on every save regardless — never trust a
// client-side-only uniqueness check for something a duplicate would
// silently corrupt (two posts serving from the same public URL, last
// write wins).
export const checkBlogSlugAvailable = createServerFn({ method: "POST" })
  .validator((data: { token: string; slug: string; excludeId?: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    return { available: !(await slugTaken(await contentDb(), data.slug, data.excludeId)) };
  });

export const suggestBlogSlug = createServerFn({ method: "POST" })
  .validator((data: { token: string; title: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "suggestBlogSlug", data, "Blog");
    const db = await contentDb();
    const base = slugify(data.title) || "post";
    let candidate = base;
    let n = 2;
    // Bounded loop — a runaway collision chain would mean something else
    // is badly wrong (e.g. the same title submitted in a tight loop), not
    // a case worth looping forever for.
    while (n < 50) {
      const existing = await slugTaken(db, candidate);
      if (!existing) return { slug: candidate };
      candidate = `${base}-${n}`;
      n += 1;
    }
    return { slug: `${base}-${Date.now()}` };
  });

// ─── Create / update ──────────────────────────────────────────────────────
// Creating always lands as a draft — publishing is its own explicit,
// separate action (publishBlogPost below), never a side effect of saving.
export const createBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; post: BlogPostInput }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "createBlogPost", data, "Blog");
    const slug = slugify(data.post.slug || data.post.title);
    if (!slug) throw new Error("Title (or slug) is required.");
    const id = await insertDoc(
      await contentDb(),
      "blog_posts",
      {
        ...data.post,
        slug,
        documents: cleanDocuments(data.post.documents),
        readingTimeMinutes: estimateReadingTimeMinutes(data.post.bodyMarkdown),
      },
      { status: "draft" },
      true,
    );
    if (!id) throw new Error("Slug is already in use. Pick another.");
    return { ok: true, id };
  });

export const updateBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string; post: Partial<BlogPostInput> }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "updateBlogPost", data, "Blog");
    try {
      await transaction(async (db) => {
        const existing = await lockedPost(db, data.id);
        const patch: Row = { ...data.post };
        if ("documents" in patch) patch.documents = cleanDocuments(patch.documents);
        if (existing.publishedAt) delete patch.slug;
        else if ("slug" in patch) {
          patch.slug = slugify(String(patch.slug ?? ""));
          if (!patch.slug) throw new Error("Slug is required.");
        }
        // Never accept client-supplied reading times or lifecycle fields.
        delete patch.readingTimeMinutes;
        if (typeof patch.bodyMarkdown === "string")
          patch.readingTimeMinutes = estimateReadingTimeMinutes(patch.bodyMarkdown);
        await changeDoc(db, "blog_posts", data.id, patch, { updatedAt: new Date() });
      });
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new Error("Slug is already in use. Pick another.");
      throw error;
    }
    return { ok: true };
  });

export const listBlogPostsAdmin = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const rows = await docs(
      await contentDb(),
      "select * from public.blog_posts where deleted_at is null order by updated_at desc nulls last,id",
    );
    return { posts: rows.map(mapDocToAdminPost) };
  });

export const getBlogPostAdmin = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const row = await one(await contentDb(), "select * from public.blog_posts where id=$1", [data.id]);
    if (!row) throw new Error("Post not found.");
    return { post: mapDocToAdminPost(row) };
  });

// ─── Lifecycle actions — each one deliberate and separate, never a side
// effect of a generic "save" ─────────────────────────────────────────────

function assertPublishReady(doc: any) {
  const missing: string[] = [];
  if (!doc.title?.trim()) missing.push("title");
  if (!doc.excerpt?.trim()) missing.push("excerpt");
  // Cover image is optional. Alt text is only required when a cover is
  // actually attached (an image without alt text is an accessibility gap;
  // no image means nothing to describe).
  if (doc.coverImageUrl && !doc.coverImageAlt?.trim()) missing.push("cover image alt text");
  if (!doc.bodyMarkdown?.trim()) missing.push("body");
  if (missing.length > 0) {
    throw new Error(`Can't publish — missing: ${missing.join(", ")}.`);
  }
}

export const publishBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "publishBlogPost", data, "Blog");
    await applyLifecycle(data.id, "publish");
    return { ok: true };
  });

// ─── Bulk actions (select posts in the list, act without opening each) ────
// One call, many posts. Each post succeeds or fails on its own and the
// per-post result is returned, so "publish 8" where 2 are missing an
// excerpt publishes 6 and tells the admin exactly which 2 and why.
//
//   publish      → publish every selected post that's publish-ready.
//                  If `featuredIds` is given, the featured flag of every
//                  selected post that didn't fail is set to match it.
//   draft        → move selected posts back to draft
//   archive      → archive selected posts
//   setFeatured  → only touch the featured flag: selected posts in
//                  `featuredIds` become featured, the rest un-featured.
export type BulkBlogAction = "publish" | "draft" | "archive" | "setFeatured";
export type BulkBlogResult = { id: string; ok: boolean; error?: string };

async function applyLifecycle(id: string, action: BulkBlogAction | "schedule", pin?: boolean, when?: Date) {
  return transaction(async (db) => {
    const doc = await lockedPost(db, id);
    const now = new Date();
    const set: Row = {};
    if (action === "publish" || action === "schedule") {
      assertPublishReady(doc);
      if (action === "schedule") {
        if (!when || !Number.isFinite(when.getTime()) || when.getTime() <= Date.now())
          throw new Error("Pick a publish time in the future.");
        Object.assign(set, { status: "scheduled", publishAt: when, updatedAt: now });
      } else if (doc.status !== "published") {
        Object.assign(set, { status: "published", publishedAt: doc.publishedAt ?? now, publishAt: null, updatedAt: now });
      }
    } else if (action === "draft" || action === "archive") {
      Object.assign(set, { status: action === "draft" ? "draft" : "archived", publishAt: null, updatedAt: now });
      pin = false;
    }
    await changeDoc(db, "blog_posts", id, { pinned: pin }, set);
  });
}

export const bulkUpdateBlogPosts = createServerFn({ method: "POST" })
  .validator((data: { token: string; action: BulkBlogAction; ids: string[]; featuredIds?: string[] }) => data)
  .handler(async ({ data }): Promise<{ results: BulkBlogResult[] }> => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "bulkUpdateBlogPosts", data, "Blog");
    if (!["publish", "draft", "archive", "setFeatured"].includes(data.action)) throw new Error("Unknown action.");
    const ids = Array.from(new Set((Array.isArray(data.ids) ? data.ids : []).map(String))).slice(0, 100);
    if (!ids.length) throw new Error("Select at least one post.");
    const featured = new Set((data.featuredIds ?? []).map(String));
    const results: BulkBlogResult[] = [];
    for (const id of ids) {
      try {
        if (!/^[a-f0-9]{24}$/i.test(id)) throw new Error("Invalid post id.");
        const pin =
          data.action === "setFeatured" || (data.action === "publish" && data.featuredIds) ? featured.has(id) : undefined;
        await applyLifecycle(id, data.action, pin);
        results.push({ id, ok: true });
      } catch (e) {
        results.push({ id, ok: false, error: e instanceof Error ? e.message : "Failed." });
      }
    }
    return { results };
  });

export const scheduleBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string; publishAt: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "scheduleBlogPost", data, "Blog");
    await applyLifecycle(data.id, "schedule", undefined, new Date(data.publishAt));
    return { ok: true };
  });

export const revertBlogPostToDraft = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "revertBlogPostToDraft", data, "Blog");
    await applyLifecycle(data.id, "draft");
    return { ok: true };
  });

export const archiveBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "archiveBlogPost", data, "Blog");
    await applyLifecycle(data.id, "archive");
    return { ok: true };
  });

// Soft delete only — never hard-delete a post that was ever published. A
// deleted post's slug stays reserved (still blocks reuse in the slug
// uniqueness check above) so an old inbound link can later be pointed at
// a proper redirect instead of colliding with an unrelated new post.
export const softDeleteBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "softDeleteBlogPost", data, "Blog");
    await (await contentDb()).query("update public.blog_posts set deleted_at=now(),updated_at=now() where id=$1", [data.id]);
    return { ok: true };
  });

export const restoreBlogPost = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "restoreBlogPost", data, "Blog");
    await (await contentDb()).query("update public.blog_posts set deleted_at=null,updated_at=now() where id=$1", [data.id]);
    return { ok: true };
  });

// ─── Scheduled-publish sweep ──────────────────────────────────────────────
// NOT a createServerFn — this is called from a thin cron route
// (src/routes/cron.blog-publish.ts), the same "Vercel Cron hits a route
// that calls a plain exported function" shape session-reminders.ts already
// uses, not a client-callable action. Idempotent: re-running it mid-window
// just finds nothing due and does nothing, so a missed or doubled-up cron
// tick is harmless — "publish anything due, whenever we next check," not a
// promise of exact-time firing.
export async function publishDueScheduledPosts(): Promise<{ published: number }> {
  return publishScheduled();
}

// ─── Free-test popup settings ─────────────────────────────────────────────
// One document in `blogSettings` (_id "promoPopup") holding the three
// audience configs. Links are validated on save: internal paths ("/...") or
// https:// only — a javascript: or data: URL typed into this field must never
// reach a public button.
function isAllowedPromoUrl(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  return /^https:\/\//i.test(url);
}

function cleanPromoSettings(raw: any): BlogPromoSettings {
  const out = { ...DEFAULT_BLOG_PROMO_SETTINGS } as BlogPromoSettings;
  for (const key of BLOG_PROMO_AUDIENCES) {
    const d = DEFAULT_BLOG_PROMO_SETTINGS[key];
    const r = raw?.[key] ?? {};
    out[key] = {
      enabled: Boolean(r.enabled),
      url: typeof r.url === "string" ? r.url.trim().slice(0, 500) : "",
      title: (typeof r.title === "string" && r.title.trim() ? r.title.trim() : d.title).slice(0, 120),
      message: (typeof r.message === "string" && r.message.trim() ? r.message.trim() : d.message).slice(0, 300),
      buttonLabel: (typeof r.buttonLabel === "string" && r.buttonLabel.trim() ? r.buttonLabel.trim() : d.buttonLabel).slice(
        0,
        40,
      ),
    };
  }
  return out;
}

export const getBlogPromoSettingsAdmin = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    return { settings: cleanPromoSettings(await blogSettings()) };
  });

export const saveBlogPromoSettings = createServerFn({ method: "POST" })
  .validator((data: { token: string; settings: BlogPromoSettings }) => data)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "saveBlogPromoSettings", data, "Blog");
    const settings = cleanPromoSettings(data.settings);
    for (const key of BLOG_PROMO_AUDIENCES) {
      const c = settings[key];
      if (c.url && !isAllowedPromoUrl(c.url)) {
        throw new Error(`${key.toUpperCase()} link must start with "/" or "https://".`);
      }
      if (c.enabled && !c.url) {
        throw new Error(`${key.toUpperCase()} popup is switched on but has no link.`);
      }
    }
    await (
      await contentDb()
    ).query(
      "insert into public.blog_settings(id,settings,updated_at) values ('promoPopup',$1,now()) on conflict (id) do update set settings=excluded.settings,updated_at=excluded.updated_at",
      [JSON.stringify(settings)],
    );
    return { ok: true };
  });
