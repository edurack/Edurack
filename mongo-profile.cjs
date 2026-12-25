// Read-only. Writes collection counts, indexes and field TYPES to mongo-profile.json. No field values.
// Run from the project root: node .\mongo-profile.cjs
require("dotenv").config({ quiet: true });
const { MongoClient } = require("mongodb");
const fs = require("node:fs");

const SAMPLE = 500, DEPTH = 5, MAP_LIMIT = 40;
// Keys that could be an email, phone, user ID or free text are never printed.
const safe = (k) => /^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(k) && !/^[0-9a-f]{24}$/i.test(k) && !(k.length >= 20 && /\d/.test(k));
const node = () => ({ n: 0, types: new Set(), kids: new Map() });
const typeOf = (v) =>
  v === null ? "null" : Array.isArray(v) ? "array" : v instanceof Date ? "date" : v?._bsontype ?? typeof v;

function add(t, v, depth) {
  t.n++;
  const type = typeOf(v);
  t.types.add(type);
  if (depth >= DEPTH) return;
  if (type === "array") for (const item of v.slice(0, 20)) add(child(t, "[]"), item, depth + 1);
  if (type === "object") for (const [k, x] of Object.entries(v)) add(child(t, safe(k) ? k : "<key>"), x, depth + 1);
}
function child(t, k) {
  if (!t.kids.has(k)) t.kids.set(k, node());
  return t.kids.get(k);
}
function merge(into, from) {
  into.n += from.n;
  from.types.forEach((x) => into.types.add(x));
  for (const [k, v] of from.kids) merge(child(into, k), v);
}
function out(t, root) {
  let kids = t.kids;
  if (!root && kids.size > MAP_LIMIT) {
    const all = node();
    for (const v of kids.values()) merge(all, v);
    kids = new Map([["<map>", all]]);
  }
  const fields = Object.fromEntries([...kids].map(([k, v]) => [k, out(v, false)]));
  return { seen: t.n, types: [...t.types], ...(kids.size ? { fields } : {}) };
}

(async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const db = client.db("Edurack");
    const report = {};
    const list = await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray();
    for (const { name } of list.sort((a, b) => a.name.localeCompare(b.name))) {
      const c = db.collection(name);
      const root = node();
      for await (const doc of c.aggregate([{ $sample: { size: SAMPLE } }])) add(root, doc, 0);
      const indexes = (await c.indexes()).map((i) => ({
        keys: i.key,
        unique: !!i.unique,
        sparse: !!i.sparse,
        ttlSeconds: i.expireAfterSeconds ?? null,
        partialFields: i.partialFilterExpression ? Object.keys(i.partialFilterExpression) : null,
      }));
      report[name] = { count: await c.countDocuments(), indexes, shape: out(root, true) };
      process.stdout.write(".");
    }
    fs.writeFileSync("mongo-profile.json", JSON.stringify(report));
    console.log("\nSaved mongo-profile.json for", Object.keys(report).length, "collections.");
  } finally {
    await client.close();
  }
})().catch((e) => {
  console.error("\nPROFILE FAILED. Error:", e.codeName || e.code || e.name);
  process.exitCode = 1;
});
