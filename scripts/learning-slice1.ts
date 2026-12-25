import "dotenv/config";
import { MongoClient } from "mongodb";
import { Client } from "pg";
import { databaseOptions } from "../src/lib/content-db";
import { backfillSimulator } from "./learning-backfill";

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  const mongo = new MongoClient(process.env.MONGODB_URI);
  const pg = new Client(await databaseOptions());
  try {
    await mongo.connect();
    await pg.connect();
    const docs = await mongo.db("Edurack").collection("simulatorLiveAttempts").find({}).toArray();
    const result = await backfillSimulator(pg, docs);
    console.table([result]);
    const ok = result.matched === result.mongo;
    console.log(ok ? "BACKFILL PASSED." : "BACKFILL FAILED: some records differ.");
    if (!ok) process.exitCode = 1;
  } finally {
    await Promise.allSettled([mongo.close(), pg.end()]);
  }
}
main().catch((e) => {
  console.error("BACKFILL FAILED.", { code: e.code ?? e.name });
  process.exitCode = 1;
});
