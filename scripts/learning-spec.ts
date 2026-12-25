// Batch 1 (learning and assessments): one description drives the tables, conversion and checks.
// "s" text, "n" number, "b" boolean, "t" timestamp, "j" JSON. An absent field and null both become NULL.
export type Kind = "s" | "n" | "b" | "t" | "j";
type Table = { from: string; table: string; fields: Record<string, Kind>; unique?: string[]; index?: string[] };

const fields = (spec: string) =>
  Object.fromEntries(spec.split(" ").map((p) => p.split(":") as [string, Kind]));
export const column = (name: string) => name.replace(/[A-Z]+/g, (m) => "_" + m.toLowerCase());
const scores = "score:n totalMarks:n correctCount:n incorrectCount:n unansweredCount:n timeTakenMinutes:n subjectBreakdown:j";

export const TABLES: Table[] = [
  { from: "syllabus", table: "syllabus", fields: fields("syllabus:j version:n") },
  { from: "questions", table: "questions",
    fields: fields("bundleId:s testId:s subject:s questionNo:n body:s type:s options:j correctOption:s solution:s difficulty:s isPYQ:b pyqYear:s classLevel:s chapter:s topic:s createdAt:t source:s ncertSubjectUpload:b chapterKey:s topicKey:s topicQuestionNo:n correctAnswer:n outOfSyllabus:b"),
    index: ["isPYQ,bundleId,subject", "bundleId,isPYQ", "source,subject,chapterKey,topicKey", "testId,subject,questionNo"] },
  { from: "dailyPyq", table: "daily_pyq", fields: fields("key:s createdAt:t day:s exam:s questionId:s"), unique: ["key"] },
  { from: "pyqDrills", table: "pyq_drills",
    fields: fields("uid:s exam:s subject:s filters:j questionIds:j durationSec:n startedAt:t submittedAt:t answers:j result:j times:j challengeCode:s"),
    index: ["uid,startedAt", "challengeCode"] },
  { from: "ncertProgress", table: "ncert_progress",
    fields: fields("questionId:s uid:s attempts:n chapterKey:s correct:b revealed:b subject:s topicKey:s updatedAt:t"),
    unique: ["uid,questionId"], index: ["uid,subject,chapterKey,topicKey"] },
  { from: "practiceEvents", table: "practice_events",
    fields: fields("uid:s questionId:s outcome:s answer:j exam:s subject:s chapterKey:s topicKey:s at:t corrected:b"),
    index: ["at", "uid,at"] },
  { from: "practiceProgress", table: "practice_progress",
    fields: fields("questionId:s uid:s attempts:n chapterKey:s correct:b createdAt:t exam:s lastAnswer:j mastered:b nextReviewAt:t reviewStage:n subject:s topicKey:s updatedAt:t revealed:b correctedAt:t lastCorrectedAt:t timesCorrected:n bookmarked:b"),
    unique: ["uid,questionId"], index: ["uid,subject", "uid,nextReviewAt", "uid,attempts"] },
  { from: "practiceStreaks", table: "practice_streaks",
    fields: fields("uid:s createdAt:t current:n lastDay:s lastPracticedAt:t longest:n recentDays:j updatedAt:t"), unique: ["uid"] },
  { from: "challenges", table: "challenges",
    fields: fields("code:s creatorUid:s creatorName:s exam:s questionIds:j durationSec:n sourceDrillId:s createdAt:t expiresAt:t"),
    unique: ["code"], index: ["creatorUid,createdAt"] },
  { from: "testCores", table: "test_cores",
    fields: fields("bundleId:s name:s totalQuestions:n durationMinutes:n subjects:j weightage:j liveStart:s liveEnd:s instructions:s createdAt:t attemptRules:j") },
  { from: "testAttempts", table: "test_attempts",
    fields: fields(`uid:s testId:s testName:s bundleId:s attemptNumber:n ${scores} questionResults:j submittedAt:t`), index: ["uid"] },
  { from: "simulatorLiveAttempts", table: "simulator_live_attempts", fields: fields(`track:s ${scores} createdAt:t`) },
];

const SQL = { s: "text", n: "double precision", b: "boolean", t: "timestamptz", j: "jsonb" };
const q = (name: string) => `"${name}"`;
const cols = (list: string) => list.split(",").map((c) => q(column(c))).join(",");

export function ddl(t: Table, ncertSource: string, schema = "edurack_learning"): string[] {
  const name = `${schema}.${q(t.table)}`;
  const body = Object.entries(t.fields).map(([f, k]) => `${q(column(f))} ${SQL[k]}`);
  const out = [
    `create table ${name} (id text primary key, ${body.join(", ")}, extra jsonb not null default '{}')`,
    `alter table ${name} enable row level security`,
    ...(t.unique ?? []).map((u) => `create unique index on ${name} (${cols(u)})`),
    ...(t.index ?? []).map((i) => `create index on ${name} (${cols(i)})`),
  ];
  if (t.table === "questions")
    out.push(`create unique index on ${name} (subject,class_level,chapter_key,topic_key,topic_question_no)
      where source = '${ncertSource.replace(/'/g, "''")}' and ncert_subject_upload`);
  return out;
}

class Unsupported extends Error {}
// JSON columns must not silently turn dates, ObjectIds or other BSON values into something else.
function plain(v: any): any {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (Array.isArray(v)) return v.map(plain);
  if (Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x)]));
  throw new Unsupported();
}
function convert(v: any, kind: Kind): any {
  if (v === null || v === undefined) return null;
  if (kind === "j") return plain(v);
  if (kind === "s" && typeof v === "string") return v;
  if (kind === "n" && typeof v === "number" && Number.isFinite(v)) return v;
  if (kind === "b" && typeof v === "boolean") return v;
  if (kind === "t" && (v instanceof Date || typeof v === "string")) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  throw new Unsupported();
}

// Problems name the collection and field only, never a value.
export function toRow(t: Table, doc: Record<string, any>, problems: Map<string, number>, extras: Map<string, number>) {
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const row: Record<string, any> = { id: String(doc._id) };
  const extra: Record<string, any> = {};
  for (const [f, kind] of Object.entries(t.fields)) {
    try { row[column(f)] = convert(doc[f], kind); }
    catch { bump(problems, `${t.from}.${f}: cannot store as ${SQL[kind]}`); row[column(f)] = null; }
  }
  for (const [f, v] of Object.entries(doc)) {
    if (f === "_id" || Object.hasOwn(t.fields, f)) continue;
    const label = `${t.from}.${/^[A-Za-z_]{1,40}$/.test(f) ? f : "<key>"}`;
    try { extra[f] = plain(v); bump(extras, label); }
    catch { bump(problems, `${label}: unsupported value`); }
  }
  row.extra = extra;
  return row;
}

export function canonical(v: any): string {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",")}}`;
  return JSON.stringify(v ?? null);
}
