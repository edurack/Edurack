// Server only. Secrets and Node drivers stay behind server handlers.
import type { Pool, PoolClient, PoolConfig } from "pg";
export type Row = Record<string, any>;
export type Sql = Pick<PoolClient, "query">;
export type ContentTable = "blog_posts" | "free_resources" | "jee_resources";
let pending: Promise<Pool> | undefined;

export async function databaseOptions(): Promise<PoolConfig> {
  const raw = process.env.SUPABASE_DB_URL;
  if (!raw) throw new Error("Missing server SUPABASE_DB_URL.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid server database URL.");
  }
  if (!["postgresql:", "postgres:"].includes(url.protocol) || !url.hostname || url.hash)
    throw new Error("Check the Postgres URL and encode special characters in its password.");
  const localTest =
    process.env.NODE_ENV === "test" && url.hostname === "127.0.0.1" && url.pathname === "/edurack_content_test";
  // A certificate pasted into the path variable would otherwise surface as ENAMETOOLONG and echo into logs.
  if (/-----BEGIN|\n/.test(process.env.SUPABASE_CA_CERT ?? ""))
    throw new Error("SUPABASE_CA_CERT must be a file path. Put certificate text in SUPABASE_CA_PEM.");
  const ca =
    process.env.SUPABASE_CA_PEM?.replace(/\\n/g, "\n").trim() ||
    (process.env.SUPABASE_CA_CERT
      ? (await import("node:fs/promises")).readFile(process.env.SUPABASE_CA_CERT, "utf8")
      : undefined);
  // Do not forward URL options that can override certificate verification.
  return {
    host: url.hostname,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1) || "postgres"),
    ssl: localTest ? false : { rejectUnauthorized: true, ...(ca ? { ca: await ca } : {}) },
    // A small pool per warm instance, behind the Supabase pooler.
    max: 3,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
    application_name: "edurack-content",
  };
}

async function openPool() {
  const { Pool } = await import("pg");
  const pool = new Pool(await databaseOptions());
  pool.on("error", () => console.error("[content-db] idle connection failed"));
  try {
    const { rows } = await pool.query(
      "select count(*)::int as n from edurack_content.cutover where switched_at is not null",
    );
    if (rows[0].n !== 8) throw new Error("Content transfer has not been sealed. Check the deployment instructions.");
    return pool;
  } catch (e) {
    await pool.end();
    throw e;
  }
}
export function contentDb(): Promise<Pool> {
  return (pending ??= openPool().catch((e) => {
    pending = undefined;
    throw e;
  }));
}
export async function closeContentDb() {
  const pool = await pending;
  pending = undefined;
  await pool?.end();
}
export async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await (await contentDb()).connect();
  try {
    await c.query("begin");
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
export function asDoc(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k === "id" ? "_id" : k.replace(/_([a-z])/g, (_, x: string) => x.toUpperCase()), v]),
  );
}
export async function docs(db: Sql, sql: string, args: unknown[] = []): Promise<Row[]> {
  return (await db.query(sql, args)).rows.map(asDoc);
}
export async function one(db: Sql, sql: string, args: unknown[] = []): Promise<Row | undefined> {
  return (await docs(db, sql, args))[0];
}
export async function newId() {
  return (await import("node:crypto")).randomBytes(12).toString("hex");
}
// All identifiers originate in this static allowlist. Unrecognised form keys cannot change
// SQL or overwrite counters, timestamps, publication state, IDs or private metadata.
const fields = {
  blog_posts:
    "slug title excerpt category tags exam_key track cover_image_url cover_image_alt body_markdown reading_time_minutes author pinned related_bundle_id related_batch_id documents seo_title_override seo_description_override substantive_update",
  free_resources: "title description exam category subject file_name mime_type size_bytes bucket path published",
  jee_resources:
    "title description exam exam_year subject_key chapter_slug type file_name mime_type size_bytes bucket path version last_reviewed_at display_order source_confirmed published published_at file_replaced_at",
};
function params(table: ContentTable, input: Row, system: Row) {
  const columns: string[] = [],
    values: unknown[] = [];
  for (const name of (
    fields[table] + " id status publish_at published_at updated_at created_at deleted_at created_by"
  ).split(" ")) {
    const k = name.replace(/_([a-z])/g, (_, x: string) => x.toUpperCase());
    const trusted = Object.hasOwn(system, k);
    if (!trusted && (!fields[table].split(" ").includes(name) || !Object.hasOwn(input, k))) continue;
    const value = trusted ? system[k] : input[k];
    if (value === undefined || columns.includes(name)) continue;
    columns.push(name);
    values.push(name === "documents" || name === "author" ? JSON.stringify(value) : value);
  }
  return { columns, values };
}
export async function insertDoc(db: Sql, table: ContentTable, form: Row, system: Row = {}, skipExistingSlug = false) {
  const id = await newId();
  const { columns, values } = params(table, form, { ...system, id, updatedAt: new Date() });
  const sql =
    "insert into public." +
    table +
    " (" +
    columns.join(",") +
    ") values (" +
    values.map((_, i) => "$" + (i + 1)).join(",") +
    ")" +
    (skipExistingSlug ? " on conflict(slug) do nothing" : "") +
    " returning id";
  const result = await db.query(sql, values);
  return result.rowCount ? id : null;
}
export async function changeDoc(db: Sql, table: ContentTable, id: string, form: Row, system: Row = {}) {
  const { columns, values } = params(table, form, system);
  if (!columns.length) return;
  const sql =
    "update public." +
    table +
    " set " +
    columns.map((n, i) => n + "=$" + (i + 1)).join(",") +
    " where id=$" +
    (values.length + 1) +
    " and deleted_at is null";
  if (!(await db.query(sql, [...values, id])).rowCount) throw new Error("Record not found.");
}
