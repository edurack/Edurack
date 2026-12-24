// src/server-functions/blog-documents.ts
//
// The ONE place a blog document's real file location is ever released.
//
// Flow: a student clicks Download → the browser sends its Firebase ID token →
// we verify it → look the document up on the published post → return a URL
// that is valid for two minutes. Logged-out callers get an error and no URL.
// The public post payload (blog-public.ts) carries document metadata only,
// so there is nothing for a crawler or a curious visitor to copy.
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { adminAuth } from "@/lib/firebase-admin";
import { contentDb, one } from "@/lib/content-db";
import { published } from "@/lib/blog-db";
import type { BlogDocument } from "@/lib/blog-types";

const SIGNED_URL_SECONDS = 120;

async function resolveDownloadUrl(doc: BlogDocument): Promise<string> {
  if (doc.bucket && doc.path) {
    // Preferred: private bucket + service-role key → short-lived signed URL.
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const baseUrl =
      process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined);
    if (serviceKey && baseUrl) {
      const admin = createClient(baseUrl, serviceKey, { auth: { persistSession: false } });
      const { data, error } = await admin.storage
        .from(doc.bucket)
        .createSignedUrl(doc.path, SIGNED_URL_SECONDS, { download: doc.fileName });
      if (!error && data?.signedUrl) return data.signedUrl;
    }
    throw new Error("This file could not be signed. Please try again later.");
  }
  if (doc.externalUrl && /^https:\/\//i.test(doc.externalUrl)) return doc.externalUrl;
  throw new Error("This document isn't available.");
}

export const getBlogDocumentDownload = createServerFn({ method: "POST" })
  .validator((data: { token: string; slug: string; documentId: string }) => data)
  .handler(async ({ data }) => {
    let uid: string;
    try {
      uid = (await adminAuth.verifyIdToken(data.token)).uid;
    } catch {
      throw new Error("Please log in to download this file.");
    }

    const db = await contentDb();
    const post = await one(db, "select id,documents from public.blog_posts where " + published + " and slug=$1", [
      data.slug,
    ]);
    const doc = ((post?.documents as BlogDocument[] | undefined) ?? []).find((d) => d.id === data.documentId);
    if (!post || !doc) throw new Error("This document isn't available.");

    const url = await resolveDownloadUrl(doc);

    // Await the log so a serverless instance cannot freeze with a pending insert.
    await db
      .query("insert into public.blog_document_downloads(post_id,slug,document_id,title,uid) values ($1,$2,$3,$4,$5)", [
        post._id,
        data.slug,
        doc.id,
        doc.title,
        uid,
      ])
      .catch(() => console.error("[blog] download log failed"));
    return { url, fileName: doc.fileName };
  });
