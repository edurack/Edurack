// Admin-only: who downloaded a blog post's documents, and how often.
// Reads the `blogDocumentDownloads` log written by blog-documents.ts.
import { createServerFn } from "@tanstack/react-start";
import { adminAuth } from "@/lib/firebase-admin";
import { getDb } from "@/lib/mongo";
import { contentDb, docs } from "@/lib/content-db";

export type DocDownloadStat = { documentId: string; title: string; total: number; unique: number; last: string | null };
export type DownloadRow = { documentId: string; title: string; uid: string; name: string; email: string | null; at: string };

export const getBlogDownloadStats = createServerFn({ method: "POST" })
  .validator((data: { token: string; postId: string }) => data)
  .handler(async ({ data }): Promise<{ docs: DocDownloadStat[]; recent: DownloadRow[] }> => {
    const decoded = await adminAuth.verifyIdToken(data.token);
    if (decoded.admin !== true) throw new Error("Forbidden: admin access required");
    const sql = await contentDb();
    const [perDoc, recent] = await Promise.all([
      docs(
        sql,
        "select document_id as id,(array_agg(title order by at desc))[1] title,count(*)::int total,count(distinct uid)::int visitors,max(at) last from public.blog_document_downloads where post_id=$1 group by document_id",
        [String(data.postId)],
      ),
      docs(
        sql,
        "select document_id,title,uid,at from public.blog_document_downloads where post_id=$1 order by at desc limit 100",
        [String(data.postId)],
      ),
    ]);
    // Student identity remains in the profiles module until its migration.
    const uids = [...new Set(recent.map((r) => r.uid as string))];
    const profiles = uids.length
      ? await (
          await getDb()
        )
          .collection("profiles")
          .find({ uid: { $in: uids } }, { projection: { uid: 1, fullName: 1, email: 1 } })
          .toArray()
      : [];
    const byUid = new Map(profiles.map((p) => [p.uid as string, p]));

    return {
      docs: perDoc.map((d) => ({
        documentId: String(d._id),
        title: String(d.title ?? ""),
        total: d.total as number,
        unique: d.visitors as number,
        last: d.last instanceof Date ? d.last.toISOString() : null,
      })),
      recent: recent.map((r) => {
        const p = byUid.get(r.uid as string);
        return {
          documentId: String(r.documentId),
          title: String(r.title ?? ""),
          uid: r.uid as string,
          name: (p?.fullName as string) || "Student",
          email: (p?.email as string | null) ?? null,
          at: (r.at as Date).toISOString(),
        };
      }),
    };
  });
