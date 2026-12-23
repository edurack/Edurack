import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import type { Syllabus } from "@/lib/ncert-syllabus";
import { parseSubjectFile, SUBJECT_FILE_MB, type SubjectBatch } from "@/lib/ncert-subject-import";
import { bulkUploadNcertQuestions } from "@/server-functions/ncert-line-admin";

type Plan = ReturnType<typeof parseSubjectFile>;
type Preview = { plan: Plan; additions: number[]; fresh: number };
type Props = {
  adminUser: { getIdToken: () => Promise<string> };
  syllabus: Syllabus;
  onBusy: (state: boolean) => void;
  onImported: () => void;
};

const fmt = (n: number) => n.toLocaleString("en-IN");
const describe = (b: SubjectBatch) => `Class ${b.classLevel} · ${b.chapter}`;
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Request failed. Check your connection.";

export function NcertSubjectJsonUpload({ adminUser, syllabus, onBusy, onImported }: Props) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [progress, setProgress] = useState<{ label: string; step: number; total: number }>();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const running = useRef(false);
  const mounted = useRef(true);
  const busy = !!progress;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function reset() {
    setPreview(undefined);
    setError("");
    setSuccess("");
  }

  async function run(write: boolean) {
    if (!file || running.current || (write && !preview)) return;
    running.current = true;
    onBusy(true);
    reset();
    setProgress({ label: "Reading file…", step: 0, total: 1 });
    let current = "";
    let confirmed = 0;
    try {
      if (file.size > SUBJECT_FILE_MB * 1024 * 1024)
        throw new Error(`Maximum file size is ${SUBJECT_FILE_MB} MB.`);
      const plan = write ? preview!.plan : parseSubjectFile(await file.text(), syllabus);
      const additions: number[] = [];
      for (const [i, batch] of plan.batches.entries()) {
        if (!mounted.current) return;
        const { offset, ...payload } = batch;
        current = describe(batch);
        setProgress({
          label: `${write ? "Importing" : "Checking"} ${current}`,
          step: i,
          total: plan.batches.length,
        });
        const token = await adminUser.getIdToken();
        if (!mounted.current) return;
        const result = await bulkUploadNcertQuestions({
          data: {
            ...payload,
            token,
            dryRun: !write,
            subjectImport: true,
            ...(write ? { expectedNew: preview!.additions[i] } : {}),
          },
        });
        if (!result.ok) {
          const details = result.errors
            .slice(0, 5)
            .map((e) => `Row ${offset + e.row} · ${e.messages.join(" ")}`);
          if (result.errors.length > 5)
            details.push(`Plus ${result.errors.length - 5} more errors in this batch.`);
          throw new Error(details.join("\n") || "Validation failed.");
        }
        if (typeof result.skipped !== "number")
          throw new Error("Update the server and reload the admin page before importing.");
        confirmed += result.inserted;
        additions.push(result.total - result.skipped);
      }
      if (!write) {
        setPreview({ plan, additions, fresh: additions.reduce((sum, n) => sum + n, 0) });
      } else {
        setSuccess(
          `${plan.subject} complete · ${fmt(confirmed)} added · ${fmt(plan.total - confirmed)} already present · ${plan.chapterCount} chapters.`,
        );
      }
    } catch (err) {
      setError(
        (current ? current + "\n" : "") +
          message(err) +
          (write
            ? `\n${fmt(confirmed)} additions confirmed. The last batch may have partly saved. Validate the same file again to resume.`
            : "\nNo questions were added."),
      );
    } finally {
      running.current = false;
      if (mounted.current) {
        setProgress(undefined);
        onBusy(false);
        if (write) onImported();
      }
    }
  }

  return (
    <section className="clay-sm space-y-3 rounded-2xl p-4 text-sm sm:p-5" aria-busy={busy}>
      <h2 className="flex items-center gap-2 font-bold">
        <Upload className="size-4" /> Upload by subject
      </h2>
      <p className="text-foreground/70">
        Choose one Physics, Chemistry, Botany or Zoology file. It can include both classes. Exact
        matches are skipped. Existing questions stay in place.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Subject JSON"
          disabled={busy}
          className="min-w-0 max-w-full flex-1 basis-60 text-xs file:mr-3 file:cursor-pointer file:rounded-lg file:bg-foreground/5 file:px-3 file:py-2 file:font-semibold"
          onChange={(e) => {
            reset();
            setFile(e.currentTarget.files?.[0]);
          }}
        />
        <button
          type="button"
          disabled={!file || busy}
          onClick={() => void run(false)}
          className="rounded-xl border px-4 py-2 font-semibold disabled:opacity-50"
        >
          Validate file
        </button>
      </div>
      {progress && (
        <div role="status">
          <p className="text-xs font-semibold">
            {progress.step + 1} / {progress.total} · {progress.label}
          </p>
          <progress className="w-full accent-primary" value={progress.step} max={progress.total} />
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="whitespace-pre-line break-words rounded-xl bg-red-50 p-3 text-red-800"
        >
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-900">
          {success}
        </p>
      )}
      {preview && (
        <div className="space-y-2 rounded-xl bg-foreground/5 p-3">
          <p className="font-bold">
            {preview.plan.subject} · {fmt(preview.plan.total)} questions ·{" "}
            {preview.plan.chapterCount} chapters · {preview.plan.topicCount} topics
          </p>
          <p>
            Class 11 · {fmt(preview.plan.counts["11"])} &nbsp; Class 12 ·{" "}
            {fmt(preview.plan.counts["12"])}
          </p>
          <details className="text-xs">
            <summary className="cursor-pointer font-semibold">Review batches and counts</summary>
            <ul className="mt-2 max-h-60 overflow-y-auto">
              {preview.plan.batches.map((batch, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-1 border-b py-1.5">
                  <span>
                    {describe(batch)} · rows {batch.offset + 1}–
                    {batch.offset + batch.questions.length}
                  </span>
                  <span>
                    {preview.additions[i]} new · {batch.questions.length - preview.additions[i]}{" "}
                    existing
                  </span>
                </li>
              ))}
            </ul>
          </details>
          <p role="status">
            {fmt(preview.fresh)} new · {fmt(preview.plan.total - preview.fresh)} already present.{" "}
            {preview.fresh ? "Keep this tab open until all batches finish." : "Nothing to import."}
          </p>
          {!!preview.fresh && (
            <button
              type="button"
              onClick={() => void run(true)}
              className="rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground"
            >
              Import {fmt(preview.fresh)} {preview.plan.subject} questions
            </button>
          )}
        </div>
      )}
      <details className="text-xs text-foreground/70">
        <summary className="cursor-pointer">
          Subject JSON format · up to {SUBJECT_FILE_MB} MB
        </summary>
        <p className="mt-2">
          Use exact syllabus names. Put your usual chapter rows inside each questions array.
        </p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-foreground/5 p-3">
          {JSON.stringify(
            {
              subject: "Physics",
              chapters: [
                {
                  classLevel: "11",
                  chapter: syllabus.Physics?.["11"][0]?.chapter,
                  questions: [
                    {
                      topic: syllabus.Physics?.["11"][0]?.topics[0],
                      body: "Question text",
                      type: "integer",
                      correctAnswer: 5,
                      solution: "Worked solution",
                      difficulty: "Easy",
                    },
                  ],
                },
              ],
            },
            null,
            2,
          )}
        </pre>
      </details>
    </section>
  );
}
