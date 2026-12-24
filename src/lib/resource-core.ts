// SERVER-ONLY core of the open Free Resources library: shaping, validation,
// download logging and the admin statistics. Imported by server functions only.
import { createClient } from "@supabase/supabase-js";
import { contentDb, docs, one } from "@/lib/content-db";
import { logAccess, freeMetrics } from "@/lib/resource-db";
import { addDays, istDayKey } from "@/lib/practice-schedule";
import {
  FREE_RESOURCES_BUCKET,
  MAX_RESOURCE_BYTES,
  RESOURCE_ALLOWED_EXTENSIONS,
  RESOURCE_CATEGORIES,
  RESOURCE_EXAMS,
  type AdminResource,
  type PublicResource,
  type ResourceCategory,
  type ResourceExam,
  type ResourceInput,
  type ResourceStats,
} from "@/lib/resource-types";

const SIGNED_URL_SECONDS = 120;
const clip = (s: unknown, n: number) =>
  String(s ?? "")
    .trim()
    .slice(0, n);
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : null);

export function toPublic(d: any): PublicResource {
  return {
    id: String(d._id),
    title: d.title ?? "",
    description: d.description ?? "",
    exam: RESOURCE_EXAMS.includes(d.exam) ? d.exam : "all",
    category: RESOURCE_CATEGORIES.includes(d.category) ? d.category : "other",
    subject: d.subject ?? "",
    fileName: d.fileName ?? "",
    mimeType: d.mimeType ?? "",
    sizeBytes: d.sizeBytes ?? 0,
    downloads: d.downloadCount ?? 0,
    createdAt: iso(d.createdAt) ?? new Date(0).toISOString(),
  };
}

export function toAdmin(d: any, unique = 0): AdminResource {
  return {
    ...toPublic(d),
    published: d.published === true,
    bucket: d.bucket ?? null,
    path: d.path ?? null,
    uniqueDownloaders: unique,
    lastDownloadedAt: iso(d.lastDownloadedAt),
  };
}

/** Validates admin input and returns a clean document. Throws a readable message. */
export function cleanInput(raw: ResourceInput): Omit<ResourceInput, never> {
  const title = clip(raw.title, 120);
  if (!title) throw new Error("Please give the resource a title.");
  if (!RESOURCE_EXAMS.includes(raw.exam)) throw new Error("Pick which exam this is for.");
  if (!RESOURCE_CATEGORIES.includes(raw.category)) throw new Error("Pick a category.");
  const path = clip(raw.path, 400);
  if (!path || path.includes("..")) throw new Error("The file is missing — upload it first.");
  const fileName = clip(raw.fileName, 160);
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();
  if (!RESOURCE_ALLOWED_EXTENSIONS.includes(ext)) throw new Error(`.${ext || "?"} files aren't allowed.`);
  const sizeBytes = Number(raw.sizeBytes) || 0;
  if (sizeBytes > MAX_RESOURCE_BYTES) throw new Error("That file is too large.");
  return {
    title,
    description: clip(raw.description, 400),
    exam: raw.exam as ResourceExam,
    category: raw.category as ResourceCategory,
    subject: clip(raw.subject, 60),
    fileName,
    mimeType: clip(raw.mimeType, 100) || "application/octet-stream",
    sizeBytes,
    bucket: FREE_RESOURCES_BUCKET, // never trust a bucket name from the browser
    path,
    published: raw.published === true,
  };
}

async function signedUrlFor(doc: { bucket?: string; path?: string; fileName?: string }): Promise<string> {
  if (!doc.bucket || !doc.path) throw new Error("This file isn't available.");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const baseUrl =
    process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined);

  if (serviceKey && baseUrl) {
    const admin = createClient(baseUrl, serviceKey, { auth: { persistSession: false } });
    const { data, error } = await admin.storage
      .from(doc.bucket)
      .createSignedUrl(doc.path, SIGNED_URL_SECONDS, { download: doc.fileName });
    if (!error && data?.signedUrl) return data.signedUrl;
    console.error("[resources] createSignedUrl failed:", error?.message ?? "no url returned", {
      bucket: doc.bucket,
      path: doc.path,
    });
    throw new Error("This file couldn't be prepared for download. Please try again in a minute.");
  }

  // No service key on the server. A PRIVATE bucket's public link answers "Bucket not found", so only
  // hand it out if it really works (i.e. the bucket is public) — never send a visitor to a dead link.
  console.error("[resources] SUPABASE_SERVICE_ROLE_KEY is not set on the server — falling back to the public URL.");
  const { supabase } = await import("@/lib/supabase");
  const { data } = supabase.storage.from(doc.bucket).getPublicUrl(doc.path, { download: doc.fileName });
  try {
    const head = await fetch(data.publicUrl, { method: "HEAD" });
    if (head.ok) return data.publicUrl;
  } catch {
    /* fall through */
  }
  throw new Error("Downloads aren't set up yet. (Admin: set SUPABASE_SERVICE_ROLE_KEY on the server and redeploy.)");
}

async function hashIp(): Promise<string | null> {
  try {
    const { getCurrentRequest } = await import("@/lib/get-request");
    const req = getCurrentRequest();
    const fwd = req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req?.headers.get("x-real-ip") || "";
    if (!fwd) return null;
    const { createHash } = await import("node:crypto");
    // One-way hash: lets us spot abuse without ever storing a raw IP address.
    return createHash("sha256")
      .update(`${fwd}|${process.env.RESOURCE_IP_SALT ?? "edurack"}`)
      .digest("hex")
      .slice(0, 24);
  } catch {
    return null;
  }
}

/**
 * The only place a file's real location is released. Logs the download FIRST, so a
 * download can't happen without being counted. `uid` is set when the visitor happens
 * to be logged in; otherwise they're a guest, identified only by a random browser id.
 */
export async function recordDownloadAndSign(opts: {
  resourceId: string;
  visitorId: string;
  uid: string | null;
}): Promise<{ url: string; fileName: string }> {
  if (!/^[a-f0-9]{24}$/i.test(opts.resourceId)) throw new Error("This file isn't available.");
  const doc = await one(
    await contentDb(),
    "select * from public.free_resources where id=$1 and published and deleted_at is null",
    [opts.resourceId],
  );
  if (!doc) throw new Error("This file isn't available.");

  // Sign first: if the file can't be served, nothing is counted.
  const url = await signedUrlFor(doc as any);

  const visitorId = clip(opts.visitorId, 80) || "unknown";
  await logAccess("free", doc, "download", visitorId, opts.uid, await hashIp());
  return { url, fileName: doc.fileName as string };
}

export async function buildResourceStats(): Promise<ResourceStats> {
  const { tot, daily, byExam, byCategory, top, recent } = await freeMetrics();
  const dayMap = new Map(daily.map((r) => [r.day, r.n]));
  const today = istDayKey(new Date());
  const labels = (rows: Record<string, any>[]) => rows.map((r) => ({ label: String(r.label ?? "—"), n: Number(r.n) }));
  return {
    totals: tot as ResourceStats["totals"],
    daily: Array.from({ length: 30 }, (_, i) => {
      const day = addDays(today, i - 29);
      return { day, n: dayMap.get(day) ?? 0 };
    }),
    byExam: labels(byExam),
    byCategory: labels(byCategory),
    top: top.map((r) => ({ id: r.resourceId, title: r.title ?? "", exam: r.exam, n: r.n })),
    recent: recent.map((r) => ({
      id: r.resourceId,
      title: r.title ?? "",
      exam: r.exam,
      who: r.uid ? "student" : "guest",
      at: r.at.toISOString(),
    })),
  };
}

export async function uniqueDownloadersByResource(): Promise<Map<string, number>> {
  const rows = await docs(
    await contentDb(),
    "select resource_id,count(distinct visitor_id)::int n from public.resource_downloads group by resource_id",
  );
  return new Map(rows.map((r) => [String(r.resourceId), Number(r.n)]));
}
