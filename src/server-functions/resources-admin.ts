// Admin → Free Resources: upload/manage the files and see who is downloading them.
import { createServerFn } from "@tanstack/react-start";
import { changeDoc, contentDb, insertDoc, docs } from "@/lib/content-db";
import { logAdminAction, requireTeamAdmin } from "@/lib/team-core";
import { buildResourceStats, cleanInput, toAdmin, uniqueDownloadersByResource } from "@/lib/resource-core";
import type { AdminResource, ResourceInput, ResourceStats } from "@/lib/resource-types";

const MODULE = "Free Resources";

export const adminListResources = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }): Promise<{ items: AdminResource[]; stats: ResourceStats }> => {
    await requireTeamAdmin(data.token);
    const db = await contentDb();
    const [items, unique, stats] = await Promise.all([
      docs(db, "select * from public.free_resources where deleted_at is null order by created_at desc,id limit 500"),
      uniqueDownloadersByResource(),
      buildResourceStats(),
    ]);
    return { items: items.map((d) => toAdmin(d, unique.get(String(d._id)) ?? 0)), stats };
  });

export const adminCreateResource = createServerFn({ method: "POST" })
  .validator((data: { token: string; input: ResourceInput }) => data)
  .handler(async ({ data }) => {
    await requireTeamAdmin(data.token);
    await logAdminAction(data.token, "createResource", { title: data.input?.title, exam: data.input?.exam }, MODULE);
    const clean = cleanInput(data.input);
    const db = await contentDb();
    const id = await insertDoc(db, "free_resources", clean);
    return { id: String(id) };
  });

export const adminUpdateResource = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string; input: ResourceInput }) => data)
  .handler(async ({ data }) => {
    await requireTeamAdmin(data.token);
    await logAdminAction(data.token, "updateResource", { title: data.input?.title, exam: data.input?.exam }, MODULE);
    if (!/^[a-f0-9]{24}$/i.test(data.id)) throw new Error("Resource not found.");
    const clean = cleanInput(data.input);
    await changeDoc(await contentDb(), "free_resources", data.id, clean, { updatedAt: new Date() });
    return { ok: true };
  });

export const adminSetResourcePublished = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string; published: boolean }) => data)
  .handler(async ({ data }) => {
    await requireTeamAdmin(data.token);
    await logAdminAction(data.token, "setResourcePublished", { id: data.id, published: !!data.published }, MODULE);
    if (!/^[a-f0-9]{24}$/i.test(data.id)) throw new Error("Resource not found.");
    await changeDoc(
      await contentDb(),
      "free_resources",
      data.id,
      { published: !!data.published },
      { updatedAt: new Date() },
    );
    return { ok: true };
  });

/** Soft delete: the file disappears from the public page but its download history stays in the stats. */
export const adminDeleteResource = createServerFn({ method: "POST" })
  .validator((data: { token: string; id: string }) => data)
  .handler(async ({ data }) => {
    await requireTeamAdmin(data.token);
    await logAdminAction(data.token, "deleteResource", { id: data.id }, MODULE);
    if (!/^[a-f0-9]{24}$/i.test(data.id)) throw new Error("Resource not found.");
    await changeDoc(
      await contentDb(),
      "free_resources",
      data.id,
      { published: false },
      { deletedAt: new Date(), updatedAt: new Date() },
    );
    return { ok: true };
  });
