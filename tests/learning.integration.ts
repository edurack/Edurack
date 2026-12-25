// Needs a disposable local Postgres: LEARNING_TEST_DB_URL=postgresql://...@127.0.0.1:5432/...
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "pg";
import { ObjectId, Long } from "mongodb";
import { dryRun } from "../scripts/learning-run";
import { TABLES } from "../scripts/learning-spec";

const url = process.env.LEARNING_TEST_DB_URL ?? "";
const run = async (data: Record<string, any[]>) => {
  assert.equal(new URL(url).hostname, "127.0.0.1", "local database only");
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await dryRun(client, async (n) => data[n] ?? [], "ncertLineByLine");
    const left = await client.query("select 1 from pg_namespace where nspname='edurack_learning_check'");
    assert.equal(left.rowCount, 0, "nothing may be committed");
    return result;
  } finally { await client.end(); }
};
const at = new Date("2026-01-02T03:04:05.678Z");
const slot = { source: "ncertLineByLine", ncertSubjectUpload: true, subject: "Physics", classLevel: "11", chapterKey: "c", topicKey: "t", topicQuestionNo: 1 };

test("round trips mixed values, keeps unknown fields and commits nothing", async () => {
  const r = await run({
    questions: [{ _id: new ObjectId(), ...slot, createdAt: at.toISOString(), options: { A: "x" }, newField: "kept" }],
    practiceEvents: [{ _id: new ObjectId(), uid: "u", answer: "B", at }, { _id: new ObjectId(), uid: "u", answer: 2.5, at }, { _id: new ObjectId(), uid: "u", answer: null }],
    syllabus: [{ _id: "NEET", syllabus: { Physics: { "11": [{ chapter: "a b", topics: [] }] } }, version: 1 }],
  });
  assert.equal(r.passed, true, JSON.stringify(r));
  assert.deepEqual(r.extras, { "questions.newField": 1 });
  assert.equal(r.report.length, TABLES.length);
});

test("flags values it cannot store, without printing them", async () => {
  const r = await run({ testCores: [{ _id: new ObjectId(), totalQuestions: "secret", weightage: [Long.fromNumber(1)] }] });
  assert.equal(r.passed, false);
  assert.equal(Object.keys(r.problems).length, 2);
  assert.ok(!JSON.stringify(r.problems).includes("secret"));
});

for (const [name, docs] of [
  ["practiceProgress", [{ _id: "1", uid: "u", questionId: "q" }, { _id: "2", uid: "u", questionId: "q" }]],
  ["questions", [{ _id: "1", ...slot }, { _id: "2", ...slot }]],
] as const)
  test(`rejects duplicate unique keys in ${name}`, async () => {
    await assert.rejects(run({ [name]: [...docs] }), { code: "23505" });
  });
