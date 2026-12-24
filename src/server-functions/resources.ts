// Open "Free Resources" library — PUBLIC server functions. No login needed.
//
//  • listPublicResources: published files only, metadata only (never a link or storage path).
//  • downloadResource:   logs the download, then returns a link that expires in 2 minutes.
//    If the visitor happens to be logged in we attach their uid so the admin can tell
//    students from guests; a missing/invalid token just means "guest" — it never blocks.
import { createServerFn } from "@tanstack/react-start";
import { findFree } from "@/lib/resource-db";
import { adminAuth } from "@/lib/firebase-admin";
import { recordDownloadAndSign, toPublic } from "@/lib/resource-core";
import {
  RESOURCE_CATEGORIES,
  RESOURCE_EXAMS,
  type PublicResource,
  type ResourceCategory,
  type ResourceExam,
} from "@/lib/resource-types";

export type ResourceList = { items: PublicResource[]; total: number };

export const listPublicResources = createServerFn({ method: "GET" })
  .validator((data: { exam?: string; category?: string; q?: string }) => data)
  .handler(async ({ data }): Promise<ResourceList> => {
    const docs = await findFree(
      RESOURCE_EXAMS.includes(data.exam as ResourceExam) ? String(data.exam) : null,
      RESOURCE_CATEGORIES.includes(data.category as ResourceCategory) ? String(data.category) : null,
      String(data.q ?? "")
        .trim()
        .slice(0, 60),
    );
    return { items: docs.map(toPublic), total: docs.length };
  });

export const downloadResource = createServerFn({ method: "POST" })
  .validator((data: { resourceId: string; visitorId: string; token?: string | null }) => data)
  .handler(async ({ data }) => {
    let uid: string | null = null;
    if (data.token) {
      try {
        uid = (await adminAuth.verifyIdToken(data.token)).uid;
      } catch {
        uid = null;
      }
    }
    return recordDownloadAndSign({ resourceId: data.resourceId, visitorId: data.visitorId, uid });
  });
