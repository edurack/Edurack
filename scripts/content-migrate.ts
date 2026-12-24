import "dotenv/config";
import { compareArchive } from "./compare-archive";
import { MongoClient } from "mongodb";
import { Client } from "pg";
import { databaseOptions } from "../src/lib/content-db";
import { CheckError, status, transfer } from "./content-transfer";
const mode = process.argv.slice(2).join(" ");
async function main() {
  if (!["check", "status", "inventory", "cutover --writes-paused"].includes(mode))
    throw new CheckError(
      "Use npm run content:check or npm run content:status. For cutover, first read CONTENT-MIGRATION.md.",
    );
  const pg = new Client(await databaseOptions());
  try {
    await pg.connect();
    if (mode === "status") {
      console.table(await status(pg), ["name", "initial_rows", "switched_at", "final_rows", "rls"]);
      return;
    }
    if (!process.env.MONGODB_URI) throw new CheckError("MONGODB_URI missing from local .env.");
    const mongo = new MongoClient(process.env.MONGODB_URI);
    try {
      await mongo.connect();
      const db = mongo.db("Edurack");
      if (mode === "inventory") {
        const rows = await compareArchive(pg, db);
        console.table(rows);
        console.log(
          rows.length,
          "collections,",
          rows.filter((r) => r.state !== "same JSON").length,
          "with differences. Report only. Changes during the scan and serialization differences can affect these numbers.",
        );
        return;
      }
      const apply = mode === "cutover --writes-paused";
      console.table(await transfer(pg, (name) => db.collection(name).find({}).sort({ _id: 1 }).batchSize(250), apply));
      console.log(
        apply
          ? "COMMITTED. Keep old writers paused. Verify content:status and promote the new release."
          : "CHECK PASSED. No changes committed.",
      );
    } finally {
      await mongo.close();
    }
  } finally {
    await pg.end();
  }
}
main().catch((e) => {
  const code = String(e?.code ?? "");
  console.error(
    e instanceof CheckError
      ? e.message
      : "Connection or transfer failed. Check local .env, Atlas access, CA and database role. Error code " +
          (/^[A-Z_0-9]{1,32}$/.test(code) ? code : "unavailable"),
  );
  console.error("No automatic retry. If a connection failed during commit, run npm run content:status before any retry.");
  process.exitCode = 1;
});
