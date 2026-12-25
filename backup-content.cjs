// Read-only backup of the eight content collections. Run from the project root.
require("dotenv").config({ quiet: true });
const { MongoClient, BSON } = require("mongodb");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const names = ["blogPosts", "blogSettings", "blogPostViews", "blogDocumentDownloads",
  "resources", "resourceDownloads", "jeeResources", "jeeResourceEvents"];

(async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  // Outside the project (and OneDrive): these files include visitor data.
  const dir = path.join(os.homedir(), "edurack-backups", new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(dir, { recursive: true });
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const db = client.db("Edurack");
    const summary = [];
    for (const name of names) {
      const file = path.join(dir, name + ".jsonl");
      const fd = fs.openSync(file, "wx");
      let count = 0;
      try {
        for await (const doc of db.collection(name).find({}).sort({ _id: 1 })) {
          fs.writeSync(fd, BSON.EJSON.stringify(doc, { relaxed: false }) + "\n");
          count++;
        }
      } finally {
        fs.closeSync(fd);
      }
      const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
      lines.forEach((l) => BSON.EJSON.parse(l, { relaxed: false }));
      if (lines.length !== count) throw new Error("Verification failed: " + name);
      summary.push({ collection: name, documents: count });
    }
    console.table(summary);
    console.log("BACKUP COMPLETE:", dir);
  } finally {
    await client.close();
  }
})().catch((e) => {
  console.error("BACKUP FAILED. Do not continue. Error:", e.code || e.name);
  process.exitCode = 1;
});
