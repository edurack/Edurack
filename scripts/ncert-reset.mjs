// Run manually from the project root. No connection to the admin UI or build.
import { config } from "dotenv";
import { MongoClient, ObjectId } from "mongodb";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, mkdtemp, open, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

config({ path: [".env.local", ".env"], quiet: true });
const SOURCE = "ncertLineByLine";
const DB = "Edurack";
const SIZE = 400;
const banks = ["questions", "ncertProgress", "practiceProgress"];
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const linked = args.includes("--include-progress");
const names = linked ? banks : ["questions"];

function scope(name, ids) {
  return name === "questions"
    ? { source: SOURCE, _id: { $in: ids } }
    : { questionId: { $in: ids.map((id) => id.toHexString()) } };
}

// Keep the actual BSON bytes so ObjectIds, dates and numeric types survive backup.
// Sort and hash each batch for a second check inside its deletion transaction.
async function scan(db, name, ids, session, save) {
  const hash = createHash("sha256");
  let count = 0;
  const cursor = db
    .collection(name)
    .find(scope(name, ids), { raw: true, session })
    .sort({ _id: 1 });
  for await (const record of cursor) {
    if (!Buffer.isBuffer(record) || record.readInt32LE(0) !== record.length) {
      throw new Error("The driver did not return a complete BSON record.");
    }
    hash.update(record);
    if (save) await save(record);
    count++;
  }
  return { count, sha256: hash.digest("hex") };
}

async function backup(db, batches, counts, target) {
  const base = join(homedir(), "Edurack-NCERT-backups");
  await mkdir(base, { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(base, new Date().toISOString().replaceAll(":", "-") + "-"));
  console.log("Private backup directory", dir);
  const manifest = { target, source: SOURCE, createdAt: new Date().toISOString(), files: {} };
  for (const name of names) {
    const path = join(dir, name + ".bson");
    const file = await open(path, "wx", 0o600);
    const hash = createHash("sha256");
    let count = 0;
    try {
      for (const batch of batches) {
        const result = await scan(db, name, batch.ids, undefined, async (bytes) => {
          hash.update(bytes);
          await file.writeFile(bytes);
        });
        batch.checks[name] = result;
        count += result.count;
      }
      await file.sync();
    } finally {
      await file.close();
    }
    const verify = createHash("sha256");
    for await (const bytes of createReadStream(path)) verify.update(bytes);
    const sha256 = hash.digest("hex");
    if (count !== counts[name] || sha256 !== verify.digest("hex")) {
      throw new Error("Backup verification failed or the count changed. No deletions started.");
    }
    manifest.files[name] = { count, sha256 };
  }
  await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2), {
    flag: "wx",
    mode: 0o600,
    flush: true,
  });
  console.log("Verified backup counts and file hashes.");
}

async function run(client) {
  const db = client.db(DB);
  const target =
    (client.options.srvHost || client.options.hosts.map(String).join(",")) + "/" + db.databaseName;
  console.log(apply ? "RESET REQUESTED" : "READ-ONLY PREVIEW", target, "· source =", SOURCE);
  const questions = db.collection("questions");
  const ids = [];
  const grouped = new Map();
  const projection = {
    _id: 1,
    subject: 1,
    classLevel: 1,
    source: 1,
    isPYQ: 1,
    bundleId: 1,
    testId: 1,
  };
  for await (const q of questions.find({ source: SOURCE }, { projection }).sort({ _id: 1 })) {
    if (
      q.source !== SOURCE ||
      !(q._id instanceof ObjectId) ||
      q.isPYQ === true ||
      q.bundleId ||
      q.testId
    ) {
      throw new Error(
        "A matching row has a conflicting source, ID, test or PYQ tag. Inspect it before resetting.",
      );
    }
    const key = (q.subject || "Unknown") + " · Class " + (q.classLevel || "?");
    grouped.set(key, (grouped.get(key) || 0) + 1);
    ids.push(q._id);
  }
  console.table(Object.fromEntries(grouped));
  const counts = { questions: ids.length, ncertProgress: 0, practiceProgress: 0 };
  const batches = [];
  for (let i = 0; i < ids.length; i += SIZE) {
    const part = ids.slice(i, i + SIZE);
    batches.push({ ids: part, checks: {} });
    for (const name of banks.slice(1))
      counts[name] += await db.collection(name).countDocuments(scope(name, part));
  }
  console.table(counts);
  if (!ids.length) return console.log("No NCERT Line by Line questions found. Nothing changed.");
  console.log(
    linked
      ? "Scope includes only progress linked to the listed NCERT IDs."
      : "Questions only. Linked progress would stay behind and could affect student counts.",
  );
  if (!apply) return console.log("Preview finished. No changes made.");
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw new Error("This reset needs MongoDB transactions. No deletions started.");

  const confirm =
    "RESET " + DB + " NCERT " + ids.length + (linked ? " WITH PROGRESS" : " QUESTIONS ONLY");
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await terminal.question(
      'Check the cluster and counts. Type "' +
        confirm +
        '" to back up and delete, or press Enter to cancel.\n> ',
    );
    if (answer !== confirm) return console.log("Cancelled. No changes made.");
  } finally {
    terminal.close();
  }

  await backup(db, batches, counts, target);
  if ((await questions.countDocuments({ source: SOURCE })) !== ids.length)
    throw new Error("Question count changed. No deletions started.");
  let removed = 0;
  for (const batch of batches) {
    await client.withSession((session) =>
      session.withTransaction(
        async () => {
          for (const name of names) {
            const expected = batch.checks[name];
            const current = await scan(db, name, batch.ids, session);
            if (current.count !== expected.count || current.sha256 !== expected.sha256) {
              throw new Error(name + " changed after backup. Stopped before deleting this batch.");
            }
            if (!expected.count) continue;
            const result = await db
              .collection(name)
              .deleteMany(scope(name, batch.ids), { session });
            if (result.deletedCount !== expected.count)
              throw new Error("Deletion count changed. Aborting this batch.");
          }
        },
        { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
      ),
    );
    removed += batch.ids.length;
    console.log("NCERT questions removed", removed + "/" + ids.length);
  }
  const left = await questions.countDocuments({ source: SOURCE });
  if (left) throw new Error(left + " NCERT questions remain. Check for other active writers.");
  if (linked) {
    for (const { ids: part } of batches) {
      for (const name of banks.slice(1)) {
        if (await db.collection(name).findOne(scope(name, part), { projection: { _id: 1 } })) {
          throw new Error("Linked progress reappeared in " + name + ". Check active writers.");
        }
      }
    }
  }
  console.log("Verified 0 remaining NCERT Line by Line questions.");
}

async function main() {
  if (args.some((arg) => !["--apply", "--include-progress"].includes(arg)))
    throw new Error("Usage: node scripts/ncert-reset.mjs [--include-progress] [--apply]");
  if (!process.env.MONGODB_URI)
    throw new Error("Set MONGODB_URI in a private .env.local or the shell.");
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 12000 });
  try {
    await client.connect();
    await run(client);
  } finally {
    await client.close();
  }
}
main().catch((err) => {
  console.error(
    "Reset stopped.",
    String(err.message).replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[URI hidden]"),
  );
  if (apply)
    console.error(
      "Check the read-only preview before retrying. Earlier completed batches stay committed. Keep all backups.",
    );
  process.exitCode = 1;
});
