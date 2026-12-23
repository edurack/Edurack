import { NCERT_SUBJECTS, type NcertClassLevel, type NcertSubject } from "./ncert-line-types.ts";
import type { Syllabus } from "./ncert-syllabus.ts";

export const SUBJECT_FILE_MB = 25;
const MAX_BATCH_BYTES = 1_500_000; // Leave room for the server function envelope and token.
const MAX_BATCH_ROWS = 1000;

export type SubjectBatch = {
  subject: NcertSubject;
  classLevel: NcertClassLevel;
  chapter: string;
  topics: string[];
  questions: unknown[];
  offset: number;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Keep class, chapter and question order from the file. Never infer tags from a filename.
export function parseSubjectFile(text: string, syllabus: Syllabus) {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Invalid JSON. Check the file for missing quotes or commas.");
  }
  if (
    !record(raw) ||
    !NCERT_SUBJECTS.includes(raw.subject as NcertSubject) ||
    !Array.isArray(raw.chapters) ||
    !raw.chapters.length
  ) {
    throw new Error(
      "Choose a subject JSON with a subject and a non-empty chapters array. Use the chapter uploader for a single array.",
    );
  }
  const subject = raw.subject as NcertSubject;
  const seen = new Set<string>();
  const bodies = new Map<string, string>();
  const batches: SubjectBatch[] = [];
  const encoder = new TextEncoder();
  const counts = { "11": 0, "12": 0 };
  let topicCount = 0;

  for (const [index, block] of raw.chapters.entries()) {
    if (
      !record(block) ||
      (block.classLevel !== "11" && block.classLevel !== "12") ||
      typeof block.chapter !== "string" ||
      !Array.isArray(block.questions) ||
      !block.questions.length
    ) {
      throw new Error(
        `Block ${index + 1} needs classLevel "11" or "12", chapter and a non-empty questions array.`,
      );
    }
    const { classLevel, chapter, questions } = block;
    const label = `Class ${classLevel} · ${chapter}`;
    if (block.subject !== undefined && block.subject !== subject)
      throw new Error(`${label} has a different subject.`);
    const hit = syllabus[subject]?.[classLevel]?.find((c) => c.chapter === chapter);
    if (!hit)
      throw new Error(
        `${label} does not match the current ${subject} syllabus. Check its spelling and class.`,
      );
    if (seen.has(label))
      throw new Error(`${label} is listed twice. Combine its questions in one block.`);
    seen.add(label);
    counts[classLevel] += questions.length;
    const usedTopics = new Set<string>();
    let offset = 0;
    let bytes = 0;
    function flush(end: number) {
      const rows = questions.slice(offset, end);
      batches.push({
        subject,
        classLevel,
        chapter,
        topics: [...new Set<string>(rows.map((row: { topic: string }) => row.topic))],
        questions: rows,
        offset,
      });
      offset = end;
      bytes = 0;
    }
    for (const [i, row] of questions.entries()) {
      const where = `${label}, row ${i + 1}`;
      if (!record(row) || typeof row.topic !== "string" || !hit.topics.includes(row.topic)) {
        throw new Error(`${where} needs an exact topic from this chapter.`);
      }
      for (const [field, value] of Object.entries({ subject, classLevel, chapter })) {
        if (row[field] !== undefined && row[field] !== value)
          throw new Error(`${where} has a conflicting ${field}.`);
      }
      usedTopics.add(row.topic);
      if (typeof row.body !== "string" || !row.body.trim())
        throw new Error(`${where} has no question text.`);
      const body = row.body.trim();
      if (bodies.has(body))
        throw new Error(`${where} repeats the question at ${bodies.get(body)}.`);
      bodies.set(body, where);
      const size = encoder.encode(JSON.stringify(row)).length + 1;
      if (size > MAX_BATCH_BYTES) throw new Error(`${where} is too large. Reduce embedded media.`);
      if (i - offset >= MAX_BATCH_ROWS || bytes + size > MAX_BATCH_BYTES) flush(i);
      bytes += size;
    }
    flush(questions.length);
    topicCount += usedTopics.size;
  }
  return { subject, counts, chapterCount: seen.size, topicCount, total: bodies.size, batches };
}
