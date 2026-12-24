// Run only against an empty disposable local Postgres database. Zero remote service calls.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";
import { compareArchive } from "../scripts/compare-archive";
import { mapping, status, transfer, type ReadSource } from "../scripts/content-transfer";
import {
  contentDb,
  closeContentDb,
  databaseOptions,
  docs,
  insertDoc,
  changeDoc,
  one,
  type Row,
} from "../src/lib/content-db";
import { recordBlogView, publishScheduled, importPosts, matchingSlugs, published, blogSettings } from "../src/lib/blog-db";
import { findFree, freeMetrics, logAccess } from "../src/lib/resource-db";
import { adminList, librarySummary, chapterResources, featuredChapters, setPublished } from "../src/lib/jee-resource-core";
import { buildResourceStats, uniqueDownloadersByResource } from "../src/lib/resource-core";

const id = (n: number) => n.toString(16).padStart(24, "0");
const createdAt = new Date("2026-01-01T00:00:00Z");
const files = {
  title: "Lesson 100%",
  fileName: "sheet.pdf",
  mimeType: "application/pdf",
  sizeBytes: 700,
  exam: "neet",
  published: true,
  bucket: "test",
  path: "a.pdf",
  createdAt,
  updatedAt: createdAt,
};
const source: Record<string, Row[]> = {
  blogPosts: [
    {
      _id: id(1),
      slug: "hello",
      title: "Hello",
      status: "published",
      viewCount: 1,
      updatedAt: createdAt,
      tags: ["tag"],
      documents: [{ id: "paper1", title: "paper", externalUrl: "https://example.invalid/test" }],
      legacyNote: "preserve",
    },
  ],
  blogSettings: [{ _id: "promoPopup", settings: { general: { enabled: true, url: "/pyq" } }, updatedAt: createdAt }],
  blogPostViews: [
    { _id: id(2), slug: "hello", ip: "a", hitCount: 2 },
    { _id: id(3), slug: "hello", ip: "a", hitCount: 1 },
  ],
  blogDocumentDownloads: [{ _id: id(4), postId: id(1), slug: "hello", documentId: "paper1", uid: "fixture", at: createdAt }],
  resources: [{ _id: id(5), ...files, category: "other", downloadCount: 1 }],
  resourceDownloads: [
    { _id: id(6), resourceId: id(5), title: files.title, exam: "neet", category: "other", visitorId: "past", at: createdAt },
  ],
  jeeResources: [
    {
      _id: id(7),
      ...files,
      exam: "jee-main",
      examYear: 2027,
      subjectKey: "physics",
      chapterSlug: "current-electricity",
      type: "full-notes",
      sourceConfirmed: true,
      downloadCount: 1,
    },
  ],
  jeeResourceEvents: [{ _id: id(8), resourceId: id(7), type: "download", visitorId: "past", at: createdAt }],
};
const read: ReadSource = async function* (name) {
  yield* source[name];
};
async function fixture(c: Client) {
  await c.query("begin");
  await c.query(`create schema mongo;
  do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
    if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;end$$;
  create table public.blog_posts (
    id text primary key,slug text not null unique,title text not null default '',excerpt text not null default '',
    status text not null default 'draft' check(status in ('published','archived','scheduled','draft')),
    category text,tags text[] not null default '{}',exam_key text,track text,cover_image_url text,
    cover_image_alt text not null default '',body_markdown text not null default '',reading_time_minutes int not null default 1,
    author jsonb not null default '{}',pinned boolean not null default false,related_bundle_id text,related_batch_id text,
    documents jsonb not null default '[]',seo_title_override text,seo_description_override text,view_count int not null default 0,
    publish_at timestamptz,published_at timestamptz,updated_at timestamptz,substantive_update boolean not null default false,
    deleted_at timestamptz,created_at timestamptz not null default now(),extra jsonb not null default '{}');
  create table public.blog_settings(id text primary key,settings jsonb,updated_at timestamptz);
  create table public.blog_post_views(slug text,ip text,user_agent text,first_viewed_at timestamptz,last_viewed_at timestamptz,hit_count int,primary key(slug,ip));
  create table public.blog_document_downloads(id text primary key default gen_random_uuid()::text,post_id text,slug text,document_id text,title text,uid text,at timestamptz default now());
  alter table public.blog_posts enable row level security;
  alter table public.blog_settings enable row level security;
  alter table public.blog_post_views enable row level security;
  alter table public.blog_document_downloads enable row level security;`);
  for (const name of Object.keys(mapping)) {
    await c.query('create table mongo."' + name + '"(id text primary key,doc jsonb)');
    for (const doc of source[name])
      await c.query('insert into mongo."' + name + '" values ($1,$2)', [doc._id, JSON.stringify(doc)]);
  }
  await c.query("insert into public.blog_posts(id,slug,view_count,created_at) values ($1,'hello',1,$2)", [id(1), createdAt]);
  await c.query("insert into public.blog_post_views(slug,ip,hit_count) values ('hello','a',3)");
  const ddl = readdirSync("supabase/migrations").find((n) => n.endsWith("_edurack_content.sql"))!;
  await c.query(readFileSync("supabase/migrations/" + ddl, "utf8"));
  await c.query("commit");
}

test("Edurack content integration", async (t) => {
  const options = await databaseOptions();
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(options.host, "127.0.0.1");
  assert.equal(options.database, "edurack_content_test");
  const pg = new Client(options);
  await pg.connect();
  try {
    await fixture(pg);
    await t.test("archive inventory detects JSON changes without mutating data", async () => {
      const fake = {
        listCollections: () => ({ toArray: async () => Object.keys(mapping).map((name) => ({ name })) }),
        collection: (name: string) => ({ find: () => ({ sort: () => ({ batchSize: () => source[name] }) }) }),
      };
      const rows = await compareArchive(pg, fake as any);
      assert.equal(rows.length, 8);
      assert.ok(rows.every((r) => r.state === "same JSON"));
      source.blogPosts[0].title = "New title";
      assert.equal((await compareArchive(pg, fake as any)).find((r) => r.name === "blogPosts")?.changed, 1);
      source.blogPosts[0].title = "Hello";
    });
    await t.test("unsealed app is blocked and dry run changes nothing", async () => {
      await assert.rejects(contentDb(), /sealed/);
      assert.equal((await status(pg)).length, 8);
      const delta = await transfer(pg, read, false);
      assert.equal(delta.find((r) => r.table === "blog_post_views")?.targetAfter, 1);
      assert.equal((await one(pg, "select title from public.blog_posts"))?.title, "");
    });
    await t.test("dry run separates counter changes from edits without exposing content", async () => {
      const fixture = async function* (name: keyof typeof mapping) {
        if (name === "blogPosts") {
          yield { _id: id(1), slug: "hello", viewCount: 4, createdAt };
          yield { _id: id(25), slug: "new", title: "private example", viewCount: 9, createdAt };
        } else yield* source[name];
      };
      const results = await transfer(pg, fixture, false);
      const row = results.find((r) => r.table === "blog_posts")!;
      assert.equal(row.viewsOnly, 1);
      assert.equal(row.otherChanges, 0);
      assert.equal(row.fields, "view_count");
      assert.equal(row.viewIncrease, "3");
      assert.equal(row.added, 1);
      assert.ok(!JSON.stringify(results).includes("private example"));
      const changed = (await transfer(pg, read, false)).find((r) => r.table === "blog_posts")!;
      assert.equal(changed.viewsOnly, 0);
      assert.equal(changed.otherChanges, 1);
      assert.ok(changed.fields.includes("title"));
    });
    await t.test("blocks edits in Supabase, disappearing IDs and concurrent Mongo writes", async () => {
      await pg.query("update public.blog_posts set title='edit'");
      await assert.rejects(transfer(pg, read, true), /Supabase changed/);
      await pg.query("update public.blog_posts set title=''");
      await assert.rejects(
        transfer(
          pg,
          async function* (name) {
            if (name !== "jeeResources") yield* source[name];
          },
          true,
        ),
        /missing/,
      );
      let n = 0;
      await assert.rejects(
        transfer(
          pg,
          async function* (name) {
            yield* source[name];
            if (name === "blogPosts" && ++n === 2) yield { _id: id(100), slug: "new" };
          },
          true,
        ),
        /changed during/,
      );
      assert((await status(pg)).every((r) => !r.switched_at));
      assert.equal((await one(pg, "select title from public.blog_posts"))?.title, "");
    });
    await t.test("refreshes all eight together, carries legacy dates and refuses rerun", async () => {
      source.blogPosts.push({ _id: id(50), title: "Later", slug: "late", createdAt });
      await transfer(pg, read, true);
      assert((await status(pg)).every((r) => !!r.switched_at));
      await assert.rejects(transfer(pg, read, true), /Already switched/);
      const a = await one(pg, "select * from public.blog_posts where slug='hello'");
      assert.equal(a?.title, "Hello");
      assert.equal(a?.extra.legacyNote, "preserve");
      assert.deepEqual(a?.createdAt, createdAt);
      assert.equal(a?.documents[0].title, "paper");
      assert.equal((await blogSettings()).general.url, "/pyq");
      assert.equal((await one(pg, "select hit_count from public.blog_post_views"))?.hitCount, 3);
    });
    const db = await contentDb();
    await t.test("parallel views count one visitor and all hits, ignoring draft posts", async () => {
      await Promise.all(Array.from({ length: 12 }, () => recordBlogView("hello", "new", "fixture")));
      await recordBlogView("late", "new", "fixture");
      assert.equal((await one(db, "select view_count from public.blog_posts where slug='hello'"))?.viewCount, 2);
      assert.equal((await one(db, "select hit_count from public.blog_post_views where ip='new'"))?.hitCount, 12);
      assert.equal((await docs(db, "select * from public.blog_post_views where slug='late'")).length, 0);
    });
    await t.test("draft import, publication filters, atomic cron and identifier allowlist", async () => {
      const d = {
        slug: "draft",
        title: "hello",
        author: { name: "A" },
        tags: ["x"],
        documents: [{ title: "x" }],
        status: "published",
        viewCount: 500,
      };
      assert.equal((await importPosts([d, d])).size, 1);
      assert.equal((await matchingSlugs(["draft"])).size, 1);
      const row = await one(db, "select * from public.blog_posts where slug='draft'");
      assert.equal(row?.status, "draft");
      assert.equal(row?.viewCount, 0);
      assert.equal(row?.documents[0].title, "x");
      assert.match(row?._id, /^[a-f0-9]{24}$/);
      await changeDoc(
        db,
        "blog_posts",
        row?._id,
        { status: "published", viewCount: 250, bodyMarkdown: "Body" },
        { status: "scheduled", publishAt: createdAt },
      );
      await db.query("update public.blog_posts set status='scheduled',deleted_at=now(),publish_at=now() where slug='late'");
      assert.equal((await docs(db, "select id from public.blog_posts where " + published)).length, 1);
      const r = await Promise.all([publishScheduled(), publishScheduled()]);
      assert.equal(r[0].published + r[1].published, 1);
      assert.equal((await docs(db, "select id from public.blog_posts where " + published)).length, 2);
    });
    await t.test("free resources, search, event deduplication, guest and student stats", async () => {
      const [doc] = await findFree("neet", null, "100%");
      assert.equal(doc._id, id(5));
      assert.equal((await findFree("jee", null, "")).length, 0);
      await Promise.all(Array.from({ length: 8 }, () => logAccess("free", doc, "download", "new", "fixture")));
      const stats = await buildResourceStats();
      assert.equal(stats.totals.downloads, 2);
      assert.equal(stats.totals.loggedIn, 1);
      assert.equal(stats.totals.guests, 1);
      assert.equal(stats.daily.at(-1)?.n, 1);
      assert.equal((await uniqueDownloadersByResource()).get(id(5)), 2);
      assert.equal((await freeMetrics()).top[0].n, 2);
      await changeDoc(db, "free_resources", id(5), { published: false });
      await assert.rejects(logAccess("free", doc, "download", "third", null), /no longer/);
      assert.equal((await findFree(null, null, "")).length, 0);
    });
    await t.test("JEE totals and independent preview/download deduplication", async () => {
      const doc = await one(db, "select * from public.jee_resources");
      await Promise.all(
        ["preview", "download", "preview", "download"].map((m) =>
          logAccess("jee", doc!, m as "preview" | "download", "new", null),
        ),
      );
      const a = await adminList({ q: "100%" });
      assert.equal(a.total, 1);
      assert.equal(a.totals.previews, 1);
      assert.equal(a.totals.downloads, 2);
      assert.equal((await librarySummary()).total, 1);
      assert.equal((await chapterResources("physics", "current-electricity")).length, 1);
      assert.equal((await featuredChapters()).length, 1);
      await setPublished(id(7), false);
      assert.equal((await librarySummary()).total, 0);
      const key = await insertDoc(db, "jee_resources", {
        ...files,
        path: "b.pdf",
        subjectKey: "physics",
        chapterSlug: "current-electricity",
        examYear: 2027,
        type: "full-notes",
        published: false,
      });
      await assert.rejects(setPublished(key!, true), /confirm/);
    });
    await t.test("admin lifecycle, duplicate slugs, featured listing, sidebar and JEE landing", async () => {
      const admin = await import("../src/server-functions/blog-admin");
      const pub = await import("../src/server-functions/blog-public");
      const post = {
        title: "Example",
        slug: "try",
        bodyMarkdown: "Some content",
        excerpt: "Summary",
        category: "examNews",
        examKey: "jee",
        tags: ["JEE"],
        pinned: true,
      };
      const token = "admin";
      await assert.rejects(admin.createBlogPost({ data: { token: "student", post } as any }), /Forbidden/);
      const created = await admin.createBlogPost({ data: { token, post } as any });
      const data = { token, id: created.id };
      await assert.rejects(admin.createBlogPost({ data: { token, post } as any }), /already in use/);
      const get = () => pub.getPublishedPostBySlug({ data: { slug: "try" } });
      assert.equal((await get()).post, null);
      await admin.updateBlogPost({ data: { ...data, post: { title: "Edited" } } });
      await admin.scheduleBlogPost({ data: { ...data, publishAt: new Date(Date.now() + 3600000).toISOString() } });
      assert.equal((await get()).post, null);
      await admin.publishBlogPost({ data });
      const time = (await get()).post?.publishedAt;
      assert.ok(time);
      await admin.updateBlogPost({ data: { ...data, post: { slug: "moved" } } });
      assert.equal((await get()).post?.title, "Edited");
      assert.equal((await pub.listPublishedPosts({ data: {} })).featured[0].slug, "try");
      assert.equal((await pub.loadJeeBlogSections()).updates[0].slug, "try");
      assert.equal(
        (await pub.getBlogSidebarData({ data: { postId: created.id, category: "examNews", examKey: "jee" } })).latest.some(
          (r) => r.slug === "try",
        ),
        false,
      );
      const actions = await admin.bulkUpdateBlogPosts({ data: { token, action: "archive", ids: [created.id, "wrong"] } });
      assert.deepEqual(
        actions.results.map((r) => r.ok),
        [true, false],
      );
      assert.equal((await get()).post, null);
      await admin.publishBlogPost({ data });
      assert.equal((await get()).post?.publishedAt, time);
      await admin.softDeleteBlogPost({ data });
      assert.equal((await get()).post, null);
      assert.equal((await admin.checkBlogSlugAvailable({ data: { token, slug: "try" } })).available, false);
      await admin.restoreBlogPost({ data });
      assert.equal((await get()).post?.title, "Edited");
      await admin.revertBlogPostToDraft({ data });
      assert.equal((await get()).post, null);
      assert.equal((await admin.getBlogPostAdmin({ data })).post.status, "draft");
      await admin.saveBlogPromoSettings({ data: { token, settings: { general: { enabled: true, url: "/test" } } as any } });
      assert.equal((await pub.getBlogPromoPopup({ data: { audience: "neet" } })).popup?.url, "/test");
    });
    await t.test("public payload keeps locations private, logged-in downloads and stats", async () => {
      const pub = await import("../src/server-functions/blog-public");
      const downloads = await import("../src/server-functions/blog-documents");
      const stats = await import("../src/server-functions/blog-download-stats");
      const post = (await pub.getPublishedPostBySlug({ data: { slug: "hello" } })).post!;
      assert.equal("externalUrl" in post.documents[0], false);
      const request = { slug: post.slug, documentId: "paper1" };
      await assert.rejects(downloads.getBlogDocumentDownload({ data: { ...request, token: "" } }), /log in/);
      const result = await downloads.getBlogDocumentDownload({ data: { ...request, token: "student" } });
      assert.equal(result.url, "https://example.invalid/test");
      await assert.rejects(stats.getBlogDownloadStats({ data: { postId: post.id, token: "student" } }), /Forbidden/);
      const output = await stats.getBlogDownloadStats({ data: { postId: post.id, token: "admin" } });
      assert.equal(output.docs[0].total, 2);
      assert.equal(output.docs[0].unique, 1);
      assert.equal(output.recent.length, 2);
    });
    await t.test("admin free resource create, edit, publish and soft deletion", async () => {
      const a = await import("../src/server-functions/resources-admin");
      const pub = await import("../src/server-functions/resources");
      const token = "admin";
      const input = {
        ...files,
        category: "notes",
        exam: "all",
        title: "All exams",
        description: "sample",
        subject: "test",
        published: false,
      };
      const { id: key } = await a.adminCreateResource({ data: { token, input } as any });
      const data = { id: key, token };
      const list = async () => (await pub.listPublicResources({ data: { exam: "neet", category: "notes" } })).items;
      assert.equal((await list()).length, 0);
      await a.adminUpdateResource({ data: { ...data, input: { ...input, title: "New" } } as any });
      await a.adminSetResourcePublished({ data: { ...data, published: true } });
      assert.equal((await list())[0].title, "New");
      assert.equal("path" in (await list())[0], false);
      await a.adminDeleteResource({ data });
      assert.equal((await list()).length, 0);
    });
  } finally {
    await closeContentDb();
    await pg.end();
  }
});
