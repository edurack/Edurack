// Learning data that has moved to Supabase. So far: anonymous simulator attempts.
import { contentDb, newId } from "./content-db";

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
