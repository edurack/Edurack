// Learning data that has moved to Supabase. Simulator attempts, daily questions and challenges.
import { contentDb, docs, newId, one } from "./content-db";

type Attempt = {
  track: string; score: number; totalMarks: number; correctCount: number; incorrectCount: number;
  unansweredCount: number; timeTakenMinutes: number; subjectBreakdown: unknown[];
};

export async function saveSimulatorAttempt(a: Attempt) {
  await (await contentDb()).query(
    `insert into edurack_learning.simulator_live_attempts
       (id, track, score, total_marks, correct_count, incorrect_count, unanswered_count, time_taken_minutes, subject_breakdown, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
    [await newId(), a.track, a.score, a.totalMarks, a.correctCount, a.incorrectCount, a.unansweredCount,
      a.timeTakenMinutes, JSON.stringify(a.subjectBreakdown)],
  );
}

export async function countSimulatorAttempts(): Promise<number> {
  const { rows } = await (await contentDb()).query(
    "select count(*)::int as n from edurack_learning.simulator_live_attempts",
  );
  return rows[0].n;
}

export async function dailyQuestion(key: string): Promise<string | null> {
  const { rows } = await (await contentDb()).query("select question_id from edurack_learning.daily_pyq where key = $1", [key]);
  return rows[0]?.question_id ?? null;
}

// The first writer wins, so everyone sees the same question.
export async function saveDailyQuestion(key: string, day: string, exam: string | null, questionId: string): Promise<string> {
  await (await contentDb()).query(
    `insert into edurack_learning.daily_pyq (id, key, day, exam, question_id, created_at)
     values ($1,$2,$3,$4,$5,now()) on conflict (key) do nothing`,
    [await newId(), key, day, exam, questionId],
  );
  return (await dailyQuestion(key)) ?? questionId;
}

export async function dailyQuestions(keys: string[]) {
  return docs(await contentDb(), "select key, question_id from edurack_learning.daily_pyq where key = any($1)", [keys]);
}

export async function insertChallenge(c: {
  code: string; creatorUid: string; creatorName: string; exam: unknown; questionIds: unknown; durationSec: unknown;
  sourceDrillId: string; createdAt: Date; expiresAt: Date;
}) {
  await (await contentDb()).query(
    `insert into edurack_learning.challenges
       (id, code, creator_uid, creator_name, exam, question_ids, duration_sec, source_drill_id, created_at, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [await newId(), c.code, c.creatorUid, c.creatorName, c.exam, JSON.stringify(c.questionIds), c.durationSec,
      c.sourceDrillId, c.createdAt, c.expiresAt],
  );
}

export async function findChallenge(code: string) {
  return one(await contentDb(), "select * from edurack_learning.challenges where code = $1", [code]);
}

async function count(where: string, args: unknown[]): Promise<number> {
  const { rows } = await (await contentDb()).query(`select count(*)::int as n from edurack_learning.challenges where ${where}`, args);
  return rows[0].n;
}
export const countChallengesBy = (uid: string, since: Date) => count("creator_uid = $1 and created_at >= $2", [uid, since]);
export const countChallengesSince = (since: Date) => count("created_at >= $1", [since]);

// A higher seed version replaces the stored copy; otherwise the stored copy (and any manual edits) is kept.
export async function storedSyllabus<T>(seed: { key: string; version: number; syllabus: T }): Promise<T> {
  const db = await contentDb();
  const read = async () =>
    (await db.query("select version, syllabus from edurack_learning.syllabus where id = $1", [seed.key])).rows[0];
  let row = await read();
  if (!row || (row.version ?? 0) < seed.version) {
    await db.query(
      `insert into edurack_learning.syllabus (id, syllabus, version) values ($1,$2,$3)
       on conflict (id) do update set syllabus = excluded.syllabus, version = excluded.version
       where coalesce(edurack_learning.syllabus.version, 0) < excluded.version`,
      [seed.key, JSON.stringify(seed.syllabus), seed.version],
    );
    row = await read();
  }
  return row.syllabus;
}
