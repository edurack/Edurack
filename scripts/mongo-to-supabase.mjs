// Copies every MongoDB collection into Supabase Postgres. It only READS from MongoDB.
//
// Each collection becomes a table in a private "mongo" schema: (id text primary key, doc jsonb).
// ObjectIds become strings and dates become ISO strings.
// Running it again replaces each table with a fresh copy, so never run it after
// your app has started writing to these tables.
//
// .env needs:
//   MONGODB_URI       (you already have it)
//   SUPABASE_DB_URL   Supabase → Connect → "Session pooler" connection string
//   SUPABASE_CA_CERT  path to the certificate from Database Settings → SSL Configuration
//
// Run:  node scripts/mongo-to-supabase.mjs --check   (counts only, writes nothing)
//       node scripts/mongo-to-supabase.mjs           (copy)
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const BATCH = 200;
const ident = (name) => `"${name.replaceAll('"', '""')}"`;
// Postgres jsonb cannot hold the NUL character, so strip it from strings and keys.
const clean = (_key, v) => {
  if (typeof v === "string") return v.replaceAll("\u0000", "");
  if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).some((k) => k.includes("\u0000")))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replaceAll("\u0000", ""), x]));
  return v;
};
const idText = (id) => (id && typeof id === "object" && !id.toHexString ? JSON.stringify(id) : String(id));

export async function migrate(mongo, pg, { check = false, log = console.log } = {}) {
  const names = (await mongo.listCollections({}, { nameOnly: true }).toArray())
    .filter((c) => c.type !== "view" && !c.name.startsWith("system."))
    .map((c) => c.name)
    .sort();
  if (!check) await pg.query("create schema if not exists mongo");

  const failed = [];
  for (const name of names) {
    const col = mongo.collection(name);
    if (check) {
      log(`${name}: ${await col.countDocuments()}`);
      continue;
    }
    const table = `mongo.${ident(name)}`;
    try {
      await pg.query("begin");
      await pg.query(`create table if not exists ${table} (id text primary key, doc jsonb not null)`);
      // No policies on purpose: the public anon key can read nothing.
      await pg.query(`alter table ${table} enable row level security`);
      await pg.query(`delete from ${table}`);

      let read = 0;
      let rows = [];
      const flush = async () => {
        if (!rows.length) return;
        const values = rows.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2}::jsonb)`).join(",");
        await pg.query(`insert into ${table} (id, doc) values ${values}`, rows.flat());
        rows = [];
      };
      for await (const doc of col.find({})) {
        rows.push([idText(doc._id), JSON.stringify(doc, clean)]);
        read++;
        if (rows.length >= BATCH) await flush();
      }
      await flush();

      const { rows: [{ n }] } = await pg.query(`select count(*)::int as n from ${table}`);
      if (n !== read) throw new Error(`read ${read} documents but the table has ${n}`);
      await pg.query("commit");
      log(`OK   ${name}: ${n}`);
    } catch (err) {
      await pg.query("rollback");
      failed.push(name);
      log(`FAIL ${name}: ${err.message}`);
    }
  }
  return { collections: names.length, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import("dotenv/config");
  const check = process.argv.includes("--check");
  const need = check ? ["MONGODB_URI"] : ["MONGODB_URI", "SUPABASE_DB_URL", "SUPABASE_CA_CERT"];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(", ")}`);

  const { MongoClient } = await import("mongodb");
  const mongoClient = new MongoClient(process.env.MONGODB_URI);
  await mongoClient.connect();
  const mongo = mongoClient.db("Edurack");

  let pg;
  if (!check) {
    const { default: { Client } } = await import("pg");
    pg = new Client({
      connectionString: process.env.SUPABASE_DB_URL,
      ssl: { ca: readFileSync(process.env.SUPABASE_CA_CERT, "utf8") },
    });
    await pg.connect();
  }

  try {
    const { collections, failed } = await migrate(mongo, pg, { check });
    console.log(`\n${collections} collections, ${failed.length} failed${failed.length ? `: ${failed.join(", ")}` : ""}`);
    if (!check) {
      const { rows } = await pg.query("select pg_size_pretty(pg_database_size(current_database())) as size");
      console.log(`Supabase database size: ${rows[0].size} (Free plan limit: 500 MB)`);
    }
    if (failed.length) process.exitCode = 1;
  } finally {
    await mongoClient.close();
    await pg?.end();
  }
}
