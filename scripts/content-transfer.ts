// One-way refresh from Edurack MongoDB. No writes to the source or the initial mongo.* copy.
import { createHash } from "node:crypto";
import type { Client } from "pg";
import type { Row } from "../src/lib/content-db";

export const mapping = {
  blogPosts: "blog_posts",
  blogSettings: "blog_settings",
  blogPostViews: "blog_post_views",
  blogDocumentDownloads: "blog_document_downloads",
  resources: "free_resources",
  resourceDownloads: "resource_downloads",
  jeeResources: "jee_resources",
  jeeResourceEvents: "jee_resource_events",
} as const;
type Name = keyof typeof mapping;
export type ReadSource = (name: Name) => AsyncIterable<Row>;
export class CheckError extends Error {}
const entries = Object.entries(mapping) as [Name, (typeof mapping)[Name]][];
const ident = (s: string) => {
  if (!/^[a-z_][a-z_0-9]*$/.test(s)) throw new CheckError("Unrecognised column. Inspect target schema.");
  return '"' + s + '"';
};

export async function status(pg: Client) {
  const { rows } = await pg.query(`select name, fingerprint, initial_rows, switched_at, final_rows, rowsecurity as rls
    from edurack_content.cutover c join pg_tables t on t.schemaname='public' and t.tablename=c.name order by name`);
  if (rows.length !== entries.length || entries.some(([, t]) => !rows.find((r) => r.name === t && r.rls)))
    throw new CheckError("Wrong database, missing migration or RLS is off. Stop and check the target.");
  return rows;
}

// Fingerprint the source twice during cutover. Changed input invalidates the whole transaction.
async function scan(read: ReadSource, name: Name, write?: (batch: Row[]) => Promise<void>) {
  const hash = createHash("sha256");
  let count = 0;
  let batch: Row[] = [];
  for await (const doc of read(name)) {
    if (doc._id == null) throw new CheckError(name + ": missing source identifier");
    const json = JSON.stringify(doc);
    hash.update(json).update("\n");
    count++;
    if (write) {
      batch.push({ id: String(doc._id), doc: JSON.parse(json) });
      if (batch.length === 250) {
        await write(batch);
        batch = [];
      }
    }
  }
  if (batch.length && write) await write(batch);
  return { hash: hash.digest("hex"), count };
}

function normalize(table: string, columns: string[], { id, doc }: Row): Row {
  const out: Row = { id };
  const extra: Row = Object.create(null);
  const recognized = new Map(columns.map((c) => [c.replace(/_([a-z])/g, (_, x: string) => x.toUpperCase()), c]));
  for (const [k, v] of Object.entries(doc)) {
    if (k === "_id") continue;
    const key = recognized.get(k);
    if (key && key !== "extra" && key !== "id") out[key] = v;
    else extra[k] = v;
  }
  if (columns.includes("extra")) out.extra = extra;
  else if (Object.keys(extra).length) throw new CheckError(table + ": new source fields require review.");
  if (table === "blog_posts") {
    out.title ??= "";
    out.excerpt ??= "";
    out.status ??= "draft";
    out.tags ??= [];
    out.cover_image_alt ??= "";
    out.body_markdown ??= "";
    out.reading_time_minutes ??= 1;
    out.author ??= {};
    out.pinned ??= false;
    out.documents ??= [];
    out.view_count ??= 0;
    out.substantive_update ??= false;
    if (!Array.isArray(out.documents) || !Array.isArray(out.tags))
      throw new CheckError("Unexpected blog document or tag format.");
  }
  if (table === "blog_settings") out.settings ??= {};
  if (table === "free_resources" || table === "jee_resources") {
    out.published ??= false;
    out.download_count ??= 0;
    if (table === "jee_resources") {
      out.preview_count ??= 0;
      out.display_order ??= 0;
      out.source_confirmed ??= false;
    }
  }
  return out;
}

export async function transfer(pg: Client, read: ReadSource, apply: boolean) {
  const checks: Row[] = [];
  const hashes = new Map<Name, string>();
  await pg.query("begin");
  try {
    await pg.query("set local timezone to 'UTC'");
    await pg.query("set local lock_timeout='5s'");
    await pg.query("select pg_advisory_xact_lock(58410791)");
    const manifest = await status(pg);
    if (manifest.some((r) => r.switched_at)) throw new CheckError("Already switched. Do not refresh from MongoDB again.");
    if (apply)
      await pg.query("lock table " + entries.map(([, t]) => "public." + t).join(",") + " in share row exclusive mode");
    for (const [name, table] of entries) {
      const target = "public." + table,
        temp = "incoming_" + table;
      const {
        rows: [base],
      } = await pg.query(
        "select md5(coalesce(string_agg(h,'' order by h),'')) fingerprint from (select md5(to_jsonb(x)::text) h from " +
          target +
          " x) hashes",
      );
      if (base.fingerprint !== manifest.find((r) => r.name === table)?.fingerprint)
        throw new CheckError(table + ": Supabase changed after staging. No overwrite. Compare edits first.");
      const cols = (
        await pg.query(
          "select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position",
          [table],
        )
      ).rows.map((r) => String(r.column_name));
      const views = name === "blogPostViews";
      const keys = views ? ["slug", "ip"] : ["id"];
      const key = keys.join(",");
      const join = keys.map((k) => "t." + k + "=i." + k).join(" and ");
      await pg.query("create temp table " + temp + " (like " + target + " including indexes) on commit drop");
      const raw = "input_" + table;
      await pg.query("create temp table " + raw + "(id text primary key,doc jsonb not null) on commit drop");
      const source = await scan(read, name, async (batch) => {
        const copies = views ? batch : batch.map((r) => ({ id: r.id, doc: normalize(table, cols, r) }));
        await pg.query("insert into " + raw + " select * from jsonb_to_recordset($1::jsonb) as d(id text,doc jsonb)", [
          JSON.stringify(copies),
        ]);
      });
      hashes.set(name, source.hash);
      const absent = await pg.query(
        'select 1 from mongo."' + name + '" m where not exists (select 1 from ' + raw + " r where r.id=m.id) limit 1",
      );
      if (absent.rowCount)
        throw new CheckError(name + ": original source IDs missing. Review deletions or source selection.");
      if (views) {
        // Group in Postgres using exactly the semantics of 001_blog_tables.sql.
        const bad = await pg.query("select 1 from " + raw + " where doc->>'slug' is null limit 1");
        if (bad.rowCount) throw new CheckError("View without a slug. Review before migrating.");
        await pg.query(`insert into incoming_blog_post_views
          select doc->>'slug',coalesce(doc->>'ip','unknown'),max(doc->>'userAgent'),
           min((doc->>'firstViewedAt')::timestamptz),max((doc->>'lastViewedAt')::timestamptz),
           sum(coalesce((doc->>'hitCount')::numeric::int,1))
          from input_blog_post_views group by 1,2`);
      } else {
        // Older posts can have no creation date. Keep the date from the first import.
        const defaults =
          table === "blog_posts"
            ? " || jsonb_build_object('created_at',coalesce(r.doc->>'created_at',(select created_at::text from public.blog_posts where id=r.id),now()::text))"
            : table === "blog_document_downloads"
              ? " || jsonb_build_object('at',coalesce(r.doc->>'at',(select at::text from public.blog_document_downloads where id=r.id),now()::text))"
              : "";
        await pg.query(
          "insert into " +
            temp +
            " select p.* from " +
            raw +
            " r cross join lateral jsonb_populate_record(null::" +
            target +
            ",r.doc" +
            defaults +
            ") p",
        );
      }
      const compare = " from " + target + " t full join " + temp + " i on " + join;
      const {
        rows: [delta],
      } = await pg.query(
        "select count(*) filter(where t." +
          keys[0] +
          " is null)::int additions,count(*) filter(where i." +
          keys[0] +
          " is null)::int missing,count(*) filter(where t." +
          keys[0] +
          " is not null and to_jsonb(t) is distinct from to_jsonb(i))::int changes, count(*)::int rows" +
          compare,
      );
      if (delta.missing || (!views && source.count !== delta.rows))
        throw new CheckError(table + ": target IDs absent from source. Stopped.");
      const monotonic = views
        ? ["hit_count"]
        : table === "blog_posts"
          ? ["view_count"]
          : table === "free_resources"
            ? ["download_count"]
            : table === "jee_resources"
              ? ["download_count", "preview_count"]
              : [];
      if (cols.includes("updated_at")) monotonic.push("updated_at");
      if (monotonic.length) {
        const stale = await pg.query(
          "select 1" +
            compare +
            " where " +
            monotonic
              .map((c) => "(t." + c + " is not null and (i." + c + " is null or i." + c + "<t." + c + "))")
              .join(" or ") +
            " limit 1",
        );
        if (stale.rowCount) throw new CheckError(table + ": source has older dates or lower counters. Stopped.");
      }
      // Print column names and aggregate counts only. Exclude newly added rows.
      // Never print visitor addresses, slugs, user IDs, post text or secrets.
      const result: Row = {
        table,
        source: source.count,
        targetAfter: delta.rows,
        added: delta.additions,
        updated: delta.changes,
      };
      if (!apply && table === "blog_posts") {
        const {
          rows: [detail],
        } = await pg.query(`
          with changed as (
            select to_jsonb(t) previous, to_jsonb(i) incoming, i.view_count - t.view_count as view_delta
            from public.blog_posts t join incoming_blog_posts i using(id)
            where to_jsonb(t) is distinct from to_jsonb(i)
          )
          select count(*) filter (where (previous - 'view_count') = (incoming - 'view_count'))::int as views_only,
                 count(*) filter (where (previous - 'view_count') <> (incoming - 'view_count'))::int as other_changes,
                 coalesce(sum(view_delta),0)::text as added_views,
                 (select string_agg(distinct k, ', ' order by k)
                  from changed c cross join lateral jsonb_object_keys(c.incoming) as col(k)
                  where c.previous->k is distinct from c.incoming->k) as fields
          from changed`);
        result.viewsOnly = detail.views_only;
        result.otherChanges = detail.other_changes;
        result.viewIncrease = detail.added_views;
        result.fields = detail.fields ?? "none";
      }
      checks.push(result);
      if (apply) {
        const set = cols
          .filter((c) => !keys.includes(c))
          .map((c) => ident(c) + "=excluded." + ident(c))
          .join(",");
        await pg.query(
          "insert into " +
            target +
            " as old select * from " +
            temp +
            " where true on conflict (" +
            key +
            ") do update set " +
            set +
            " where to_jsonb(old) is distinct from to_jsonb(excluded)",
        );
        const diff = await pg.query("select 1" + compare + " where to_jsonb(t) is distinct from to_jsonb(i) limit 1");
        if (diff.rowCount) throw new CheckError(table + ": verification failed.");
        await pg.query("update edurack_content.cutover set switched_at=now(),final_rows=$1 where name=$2", [
          delta.rows,
          table,
        ]);
      }
    }
    if (apply) {
      for (const [name] of entries)
        if ((await scan(read, name)).hash !== hashes.get(name))
          throw new CheckError(name + ": MongoDB changed during transfer. Keep all writers paused and retry.");
    }
    await pg.query(apply ? "commit" : "rollback");
    return checks;
  } catch (e) {
    await pg.query("rollback").catch(() => {});
    throw e;
  }
}
