import { transaction, one, newId, contentDb, docs, type Row } from "./content-db";

export async function logAccess(
  kind: "free" | "jee",
  doc: Row,
  type: "preview" | "download",
  visitor: string,
  uid: string | null,
  ipHash: string | null = null,
) {
  await transaction(async (db) => {
    const jee = kind === "jee";
    const table = jee ? "jee_resources" : "free_resources";
    const id = doc._id;
    // The row lock serializes the duplicate check with its corresponding counter update.
    // Re-check the signed object's identity and visibility after the storage round trip.
    const current = await one(
      db,
      "select * from public." + table + " where id=$1 and published and deleted_at is null for update",
      [id],
    );
    if (!current || current.path !== doc.path || current.bucket !== doc.bucket)
      throw new Error("This file is no longer available.");
    const exists = await one(
      db,
      "select 1 from public." +
        (jee ? "jee_resource_events" : "resource_downloads") +
        " where resource_id=$1 and visitor_id=$2 and at>=now()-interval '1 hour'" +
        (jee ? " and type=$3" : "") +
        " limit 1",
      jee ? [id, visitor, type] : [id, visitor],
    );
    if (exists) return;
    if (jee) {
      await db.query(
        "insert into public.jee_resource_events(id,resource_id,type,subject_key,chapter_slug,visitor_id,uid) values ($1,$2,$3,$4,$5,$6,$7)",
        [await newId(), id, type, current.subjectKey, current.chapterSlug, visitor, uid],
      );
      const col = type === "preview" ? "preview_count" : "download_count";
      await db.query("update public.jee_resources set " + col + "=" + col + "+1 where id=$1", [id]);
    } else {
      await db.query(
        "insert into public.resource_downloads(id,resource_id,title,exam,category,visitor_id,uid,ip_hash) values ($1,$2,$3,$4,$5,$6,$7,$8)",
        [await newId(), id, current.title, current.exam, current.category, visitor, uid, ipHash],
      );
      await db.query(
        "update public.free_resources set download_count=download_count+1,last_downloaded_at=greatest(now(),last_downloaded_at) where id=$1",
        [id],
      );
    }
  });
}
export async function findFree(exam: string | null, category: string | null, search: string) {
  return docs(
    await contentDb(),
    `select * from public.free_resources where published and deleted_at is null
    and ($1::text is null or exam in ($1,'all')) and ($2::text is null or category=$2)
    and ($3='' or strpos(lower(title),lower($3))>0 or strpos(lower(description),lower($3))>0 or strpos(lower(subject),lower($3))>0)
    order by created_at desc,id limit 200`,
    [exam, category, search],
  );
}
export async function freeMetrics() {
  const db = await contentDb();
  const [tot, daily, byExam, byCategory, top, recent] = await Promise.all([
    one(
      db,
      `select (select count(*)::int from public.free_resources where deleted_at is null) resources,
      count(*)::int downloads,count(*) filter(where at>=date_trunc('day',now(),'Asia/Kolkata'))::int today,
      count(*) filter(where at>=now()-interval '168 hours')::int last7d,
      count(*) filter(where at>=now()-interval '720 hours')::int last30d,
      count(distinct visitor_id)::int unique_visitors,count(uid)::int logged_in,count(*) filter(where uid is null)::int guests
      from public.resource_downloads`,
    ),
    docs(
      db,
      "select to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD') as day,count(*)::int n from public.resource_downloads where at>=now()-interval '31 days' group by 1",
    ),
    docs(db, "select exam label,count(*)::int n from public.resource_downloads group by exam order by n desc"),
    docs(db, "select category label,count(*)::int n from public.resource_downloads group by category order by n desc"),
    docs(
      db,
      "select resource_id,(array_agg(title order by at desc))[1] title,(array_agg(exam order by at desc))[1] exam,count(*)::int n from public.resource_downloads group by resource_id order by n desc limit 8",
    ),
    docs(db, "select resource_id,title,exam,uid,at from public.resource_downloads order by at desc limit 15"),
  ]);
  return { tot, daily, byExam, byCategory, top, recent };
}
