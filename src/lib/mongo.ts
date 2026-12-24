// SERVER-ONLY. Never import this from a component or client-side file.
import type { MongoClient as MongoClientType, Db } from "mongodb";

let dnsConfigured = false;
let dbPromise: Promise<Db> | null = null;
let indexesEnsured = false;

async function connect(): Promise<Db> {
  const { MongoClient } = await import("mongodb");

  // Local-dev only DNS workaround (ISPs that fail SRV lookups). Never in prod.
  if (!dnsConfigured && process.env.NODE_ENV === "development") {
    const dns = await import("node:dns");
    dns.default.setServers(["8.8.8.8", "1.1.1.1"]);
    dnsConfigured = true;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  const make = () =>
    new MongoClient(uri, {
      // Room for a slow cold-start TLS handshake; 30s socket timeout for large aggregations
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 30000,
      maxPoolSize: 10,  // the dashboard alone runs about 10 queries at once
      minPoolSize: 0,   // Do not retain idle sockets across suspended serverless instances
      maxIdleTimeMS: 60000,
      retryReads: true,
      retryWrites: true,
    });

  let client: MongoClientType;
  if (process.env.NODE_ENV === "development") {
    // Survive HMR reloads.
    const g = global as any;
    if (!g._mongoClient) g._mongoClient = make();
    client = g._mongoClient;
  } else {
    client = make();
  }

  // Connect eagerly so every caller awaits the SAME in-flight connection
  try {
    await client.connect();
  } catch (err) {
    // Never keep a half-open client around for the next attempt.
    if (process.env.NODE_ENV === "development") delete (global as any)._mongoClient;
    void client.close().catch(() => {});
    throw err;
  }
  const db = client.db("Edurack");
  void ensureIndexes(db);
  return db;
}

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    // One immediate retry: a single timed-out handshake shouldn't fail the page.
    dbPromise = connect().catch(() => connect()).catch((err) => {
      // Don't cache a failed connect — let the next request try again.
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

// Best-effort, once per server process. Indexes make admin lists/aggregates hit an index instead of scanning.
async function ensureIndexes(db: Db) {
  if (indexesEnsured) return;
  indexesEnsured = true;
  const make = (col: string, spec: Record<string, 1 | -1>) =>
    db.collection(col).createIndex(spec, { background: true }).catch(() => {});
  await Promise.all([
    make("profiles", { createdAt: -1 }),
    make("profiles", { uid: 1 }),
    make("sessions", { uid: 1 }),
    make("purchases", { purchasedAt: -1 }),
    make("purchases", { uid: 1 }),
    make("purchases", { itemType: 1, itemId: 1 }),
    make("testAttempts", { uid: 1 }),
    make("teamMembers", { lastActiveAt: -1 }),
    make("teamMembers", { uid: 1 }),
    make("teamActivity", { kind: 1, at: -1 }),
    make("supportTickets", { uid: 1, createdAt: -1 }),
    make("questions", { testId: 1, subject: 1, questionNo: 1 }),
    make("soldTests", { status: 1, createdAt: -1 }),
    make("mentorshipBatches", { assignedMentorId: 1 }),
    make("mentorshipSessions", { mentorId: 1 }),
    make("sessionReviews", { sessionId: 1 }),
  ]);
}