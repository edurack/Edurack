import "dotenv/config";
import { MongoClient } from "mongodb";
import { Client } from "pg";
import { databaseOptions } from "../src/lib/content-db";
import { backfillByKey } from "./learning-backfill";

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  const mongo = new MongoClient(process.env.MONGODB_URI);
  const pg = new Client(await databaseOptions());
  try {
    await mongo.connect();
    await pg.connect();
    const results = [];
    for (const name of ["dailyPyq", "challenges"] as const)
      results.push(await backfillByKey(pg, name, await mongo.db("Edurack").collection(name).find({}).toArray()));
    console.table(results);
    const ok = results.every((r) => r.matched === r.mongo);
    console.log(ok ? "BACKFILL PASSED." : "BACKFILL FAILED: some records differ.");
    if (!ok) process.exitCode = 1;
  } finally {
    await Promise.allSettled([mongo.close(), pg.end()]);
  }
}
main().catch((e) => {
  console.error("BACKFILL FAILED.", { code: e.code ?? e.name, table: e.table });
  process.exitCode = 1;
});
