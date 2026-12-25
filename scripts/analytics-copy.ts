// Adds missing events only, so it is safe to run again.
import "dotenv/config";
import { MongoClient } from "mongodb";
import { Client } from "pg";
import { databaseOptions } from "../src/lib/content-db";
import { copyFunnelEvents } from "./analytics-run";

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  const mongo = new MongoClient(process.env.MONGODB_URI);
  const pg = new Client(await databaseOptions());
  try {
    await mongo.connect();
    await pg.connect();
    const docs = await mongo.db("Edurack").collection("funnelEvents").find({}).toArray();
    const result = await copyFunnelEvents(pg, docs);
    console.table([result]);
    const ok = result.found === result.mongo;
    console.log(ok ? "COPY PASSED." : "COPY FAILED: some events are missing.");
    if (!ok) process.exitCode = 1;
  } finally {
    await Promise.allSettled([mongo.close(), pg.end()]);
  }
}
main().catch((e) => {
  console.error("COPY FAILED.", { code: e.code ?? e.name });
  process.exitCode = 1;
});
