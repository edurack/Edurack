// Optional read-only inventory for ALL original collections. No documents are printed or written.
// Use it before each later batch to see where the live site has moved past the staging snapshot.
import { isDeepStrictEqual } from "node:util";
import type { Db } from "mongodb";
import type { Client } from "pg";
import { CheckError } from "./content-transfer";

export async function compareArchive(pg: Client, mongo: Db) {
  const snapshot = new Set(
    (await pg.query("select tablename from pg_tables where schemaname='mongo'")).rows.map((r) => String(r.tablename)),
  );
  const current = new Set((await mongo.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const reports = [];
  for (const name of [...new Set([...snapshot, ...current])].sort()) {
    if (!/^[a-zA-Z][a-zA-Z_0-9]*$/.test(name))
      throw new CheckError("Unexpected collection identifier. Review the inventory.");
    const table = 'mongo."' + name + '"';
    const staged = snapshot.has(name) ? Number((await pg.query("select count(*) n from " + table)).rows[0].n) : 0;
    let total = 0,
      common = 0,
      changed = 0;
    const batch = new Map<string, unknown>();
    async function flush() {
      if (snapshot.has(name) && batch.size) {
        const { rows } = await pg.query("select id,doc from " + table + " where id=any($1::text[])", [[...batch.keys()]]);
        common += rows.length;
        for (const row of rows) if (!isDeepStrictEqual(batch.get(row.id), row.doc)) changed++;
      }
      batch.clear();
    }
    if (current.has(name)) {
      for await (const doc of mongo.collection(name).find({}).sort({ _id: 1 }).batchSize(200)) {
        total++;
        batch.set(String(doc._id), JSON.parse(JSON.stringify(doc)));
        if (batch.size >= 200) await flush();
      }
      await flush();
    }
    reports.push({
      name,
      live: total,
      staged,
      onlyLive: total - common,
      onlyStaged: staged - common,
      changed,
      state: !snapshot.has(name)
        ? "new collection"
        : !current.has(name)
          ? "absent in Mongo"
          : total === staged && total === common && !changed
            ? "same JSON"
            : "review",
    });
  }
  return reports;
}
