import "dotenv/config";
import { MongoClient } from "mongodb";
import { Client } from "pg";
import { databaseOptions } from "../src/lib/content-db";
import { dryRun } from "./learning-run";
import { NCERT_SOURCE } from "../src/lib/ncert-line-types";

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  const mongo = new MongoClient(process.env.MONGODB_URI);
  const pg = new Client(await databaseOptions());
  try {
    await mongo.connect();
    await pg.connect();
    const db = mongo.db("Edurack");
    const result = await dryRun(pg, (name) => db.collection(name).find({}).toArray(), NCERT_SOURCE);
    console.table(result.report);
    if (Object.keys(result.extras).length) console.log("Fields kept in 'extra':", result.extras);
    if (Object.keys(result.problems).length) console.log("Problems:", result.problems);
    console.log(result.passed ? "CHECK PASSED. Nothing was saved." : "CHECK FAILED. Nothing was saved.");
    if (!result.passed) process.exitCode = 1;
  } finally {
    await Promise.allSettled([mongo.close(), pg.end()]);
  }
}
// Database error messages can contain values, so print only the code and object names.
main().catch((e) => {
  console.error("CHECK FAILED. Nothing was saved.", { code: e.code ?? e.name, table: e.table, constraint: e.constraint });
  process.exitCode = 1;
});
