// Run with node --test tests/ncert-subject-import.test.ts on Node 24.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSubjectFile } from "../src/lib/ncert-subject-import.ts";
import { NEET_SYLLABUS } from "../src/lib/neet-syllabus.ts";

function block(classLevel: "11" | "12", n = 1) {
  const chapter = NEET_SYLLABUS.Physics![classLevel][0];
  return {
    classLevel,
    chapter: chapter.chapter,
    questions: Array.from({ length: n }, (_, i) => ({
      body: `Question ${classLevel} / ${i}`,
      topic: chapter.topics[0],
      type: "integer",
      correctAnswer: i,
      solution: "Sample working",
    })),
  };
}
function parse(...chapters: unknown[]) {
  return parseSubjectFile(JSON.stringify({ subject: "Physics", chapters }), NEET_SYLLABUS);
}

test("both classes preserve question order and chapter-relative row offsets", () => {
  const file = parse(block("11", 1001), block("12", 3));
  assert.deepEqual(file.counts, { "11": 1001, "12": 3 });
  assert.equal(file.chapterCount, 2);
  assert.equal(file.topicCount, 2);
  assert.deepEqual(
    file.batches.map((b) => [b.offset, b.questions.length]),
    [
      [0, 1000],
      [1000, 1],
      [0, 3],
    ],
  );
  assert.deepEqual(file.batches[1].questions[0], block("11", 1001).questions[1000]);
});

test("byte limit also splits batches below the question limit", () => {
  const chapter = block("11", 2);
  for (const row of chapter.questions) row.body += "x".repeat(800000);
  assert.equal(parse(chapter).batches.length, 2);
  chapter.questions[0].body += "x".repeat(800000);
  assert.throws(() => parse(chapter), /too large/);
});

test("reject mixed subjects, incorrect class and unknown topic", () => {
  const chapter = block("11");
  assert.throws(() => parse({ ...chapter, subject: "Chemistry" }), /subject/);
  assert.throws(() => parse({ ...chapter, classLevel: "12" }), /syllabus/);
  chapter.questions[0].topic = "Wrong topic";
  assert.throws(() => parse(chapter), /exact topic/);
});

test("reject a repeated block or question even across classes", () => {
  assert.throws(() => parse(block("11"), block("11")), /twice/);
  const one = block("11"),
    two = block("12");
  two.questions[0].body = one.questions[0].body + " ";
  assert.throws(() => parse(one, two), /repeats/);
});
