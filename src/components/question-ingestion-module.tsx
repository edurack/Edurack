import { Link,useBlocker } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { IconLoader2 as Loader2, IconCircleCheck as CheckCircle2, IconBook2 as BookOpen, IconCalendar as Calendar, IconAlertCircle as AlertCircle } from "@tabler/icons-react";
import { ListChecks, FileQuestion, Circle, Hash } from "lucide-react"; // TODO: no Tabler mapping found yet
import {
  createQuestion,
  listBundles,
  listTestCoresForBundle,
  listQuestionsForTestSubject,
  getSyllabus,
  saveAttemptRules,
} from "@/server-functions/admin";
import { ImageInsertField } from "./admin/image-insert-field";
import { QuestionJsonUpload } from "./admin/question-json-upload";
import { SmartContent } from "@/lib/smart-content";
import { OUT_OF_SYLLABUS, chaptersFor, toSyllabusExam, toSyllabusSubject, type ClassLevel, type Syllabus } from "@/lib/ncert-syllabus";
import { ruleGroupSize, type AttemptRule } from "@/lib/attempt-rules";

type AdminUser = { getIdToken: () => Promise<string> };

type DifficultyLevel = "Easy" | "Medium" | "Hard";
type OptionKey = "A" | "B" | "C" | "D";
type QuestionType = "mcq" | "integer";

type BundleOption = { id: string; title: string; exam: string };

// Carries everything the numbering/subject logic needs — not just id/name
// like before, so the subject list and per-subject thresholds always come
// straight from what was actually configured on this test in Test Core,
// rather than from a fixed guess list.
type TestOption = {
  id: string;
  name: string;
  subjects: string[];
  weightage: { subject: string; questionCount: number }[];
  attemptRules: AttemptRule[];
};

function ModuleHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
      <p className="mt-1 text-sm text-foreground/60">{subtitle}</p>
    </div>
  );
}

function ClayField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "clay-inset w-full rounded-2xl px-4 py-2.5 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none";

const textareaClass =
  "clay-inset w-full resize-none rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none";

export function QuestionIngestionModule({ adminUser, initialBundle, initialTest }: { adminUser: AdminUser; initialBundle?: string; initialTest?: string }) {
  const [bundles, setBundles] = useState<BundleOption[] | null>(null);
  const [tests, setTests] = useState<TestOption[] | null>(null);

  const [bundleId, setBundleId] = useState("");
  const [testId, setTestId] = useState("");
  const [subject, setSubject] = useState("");

  // Auto-numbering state — nextNumber is what gets submitted; it's derived,
  // never typed. threshold is this subject's weightage count from Test
  // Core (or null if this test has no weightage configured), shown as the
  // "x / y" progress indicator.
  const [nextNumber, setNextNumber] = useState<number | null>(null);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState(false);

  const [questionType, setQuestionType] = useState<QuestionType>("mcq");

  const [questionBody, setQuestionBody] = useState("");
  const [optionA, setOptionA] = useState("");
  const [optionB, setOptionB] = useState("");
  const [optionC, setOptionC] = useState("");
  const [optionD, setOptionD] = useState("");
  const [correctOption, setCorrectOption] = useState<OptionKey>("A");
  const [integerAnswer, setIntegerAnswer] = useState("");

  const [solution, setSolution] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("Medium");
  const [isPYQ, setIsPYQ] = useState(false);
  const [pyqYear, setPyqYear] = useState("");

  // ── Chapter / topic tagging ────────────────────────────────────────────
  // Syllabus is fetched once (seeded server-side on first use). Selections are
  // deliberately NOT cleared after each save — questions are usually entered
  // chapter by chapter, so the tag sticks until the admin changes it.
  const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
  const [classLevel, setClassLevel] = useState<ClassLevel>("11");
  const [chapter, setChapter] = useState("");
  const [topic, setTopic] = useState("");

  // ── "Attempt any N of M" group (off by default) ────────────────────────
  const [subjectQs, setSubjectQs] = useState<{ questionNo: number; type: QuestionType }[]>([]);
  const [groupEnabled, setGroupEnabled] = useState(false);
  const [groupFrom, setGroupFrom] = useState("");
  const [groupSize, setGroupSize] = useState("");
  const [groupAttempt, setGroupAttempt] = useState("");
  const [groupSaving, setGroupSaving] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // Set when the server replaced the tag with "Out of Syllabus" on the last save.
  const [savedOutOfSyllabus, setSavedOutOfSyllabus] = useState(false);

  const selectedTest = tests?.find((t) => t.id === testId) ?? null;
  const syllabusSubject = subject ? toSyllabusSubject(subject) : null;
  // The syllabus follows the selected bundle's exam (NEET bundles → NEET chapters, JEE → JEE).
  const bundleExam = toSyllabusExam(bundles?.find((b) => b.id === bundleId)?.exam ?? "neet");
  // Biology tests read Botany + Zoology together. A subject the exam's syllabus
  // doesn't cover (e.g. Mathematics on NEET) has no chapters → free-text tagging.
  const chapterList = syllabusSubject && syllabus ? chaptersFor(syllabus, syllabusSubject, classLevel) : [];
  const hasSyllabus = chapterList.length > 0 || (!!syllabusSubject && !!syllabus && chaptersFor(syllabus, syllabusSubject, classLevel === "11" ? "12" : "11").length > 0);
  const topicList = chapterList.find((c) => c.chapter === chapter)?.topics ?? [];
  const subjectRules = (selectedTest?.attemptRules ?? []).filter((r) => r.subject === subject);

  const [bundleFailure,setBundleFailure]=useState(false);
  const [testsFailure,setTestsFailure]=useState(false);
  const [countFailure,setCountFailure]=useState(false);
  const [reloadBundles,retryBundles]=useState(0);
  const [reloadTests,retryTests]=useState(0);
  const [reloadCount,retryCount]=useState(0);
  const [entry,setEntry]=useState<"manual"|"upload"|"rules">("manual");
  const [uploadBusy,setUploadBusy]=useState(false);
  const working = saving || uploadBusy || groupSaving;
  useBlocker({
    disabled: !working,
    enableBeforeUnload: working,
    shouldBlockFn: () => !window.confirm("Questions are being saved or checked. Leave before this finishes?"),
  });
  useEffect(() => {
    let stale=false;
    setBundleFailure(false);
    adminUser.getIdToken().then(token=>listBundles({data:{token}})).then(({bundles:rows})=>{
      if(stale)return;
      setBundles(rows.map(({id,title,exam})=>({id,title,exam})));
      if(initialBundle&&rows.some(row=>row.id===initialBundle))setBundleId(initialBundle);
    }).catch(()=>{if(!stale)setBundleFailure(true)});
    return ()=>{stale=true};
  }, [adminUser,initialBundle,reloadBundles]);

  // ─── Load the syllabus of the selected bundle's exam (seeded server-side on first use)
  useEffect(() => {
    if (!bundleId) {
      setSyllabus(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await adminUser.getIdToken();
        const { syllabus: s } = await getSyllabus({ data: { token, exam: bundleExam ?? undefined } });
        if (!cancelled) setSyllabus(s);
      } catch {
        // Non-fatal: chapter/topic fall back to free-text inputs (the server still checks them on save).
        if (!cancelled) setSyllabus(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminUser, bundleId, bundleExam]);

  useEffect(() => {
    setTestsFailure(false);
    setTests(null); setTestId(""); setSubject("");
    if(!bundleId)return;
    let stale=false;
    adminUser.getIdToken().then(token=>listTestCoresForBundle({data:{token,bundleId}})).then(({testCores})=>{
      if(stale)return;
      setTests(testCores.map(t=>({ id:t.id,name:t.name,subjects:t.subjects??[],weightage:t.weightage??[],attemptRules:t.attemptRules??[] })));
      if(initialTest&&initialBundle===bundleId&&testCores.some(t=>t.id===initialTest))setTestId(initialTest);
    }).catch(()=>{if(!stale)setTestsFailure(true)});
    return ()=>{stale=true};
  }, [bundleId,adminUser,initialTest,initialBundle,reloadTests]);

  // Reset subject whenever the test changes — the previous test's subject
  // almost certainly doesn't exist on the new one.
  useEffect(() => {
    setSubject("");
    setNextNumber(null);
    setThreshold(null);
  }, [testId]);

  // Chapter/topic lists are per subject, so a tag from Physics can't carry
  // over to Chemistry. The attempt-group form also starts closed again.
  useEffect(() => {
    setChapter("");
    setTopic("");
    setClassLevel("11");
    setGroupEnabled(false);
    setGroupError(null);
  }, [subject, testId]);

  // Discard late responses when switching subjects quickly.
  useEffect(()=>{
    setNextNumber(null);setThreshold(null);setSubjectQs([]);setCountFailure(false);
    if(!testId||!subject)return;
    let stale=false;
    setCountLoading(true);
    adminUser.getIdToken().then(token=>listQuestionsForTestSubject({data:{token,testId,subject}})).then(({questions})=>{
      if(stale)return;
      setNextNumber(questions.length+1);
      setSubjectQs(questions.map(({questionNo,type})=>({questionNo,type})));
      setThreshold(selectedTest?.weightage.find(row=>row.subject===subject)?.questionCount??null);
    }).catch(()=>{if(!stale)setCountFailure(true)}).finally(()=>{if(!stale)setCountLoading(false)});
    return ()=>{stale=true};
  },[testId,subject,adminUser,selectedTest,reloadCount]);

  async function refreshSubjectQuestions(){ retryCount(v=>v+1); }

  function resetQuestionFields() {
    setQuestionType("mcq");
    setQuestionBody("");
    setOptionA("");
    setOptionB("");
    setOptionC("");
    setOptionD("");
    setCorrectOption("A");
    setIntegerAnswer("");
    setSolution("");
    setDifficulty("Medium");
    setIsPYQ(false);
    setPyqYear("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSavedOutOfSyllabus(false);

    if(entry!=="manual"||working)return;
    if (!bundleId) return setError("Select a parent bundle.");
    if (!testId) return setError("Select a test within that bundle.");
    if (!subject) return setError("Select a subject.");
    if (nextNumber === null) return setError("Still working out the question number — try again in a moment.");
    if (syllabusSubject && syllabus && hasSyllabus) {
      if (!chapter) return setError("Select the chapter this question belongs to, or choose \"Out of Syllabus\".");
      if (!topic) return setError("Select the topic this question belongs to, or choose \"Out of Syllabus\".");
    }
    if (!questionBody.trim()) return setError("Enter the question body.");

    if (questionType === "mcq") {
      if (!optionA.trim() || !optionB.trim() || !optionC.trim() || !optionD.trim()) {
        return setError("All four options (A–D) must be filled in.");
      }
    } else {
      if (integerAnswer.trim() === "" || Number.isNaN(Number(integerAnswer))) {
        return setError("Enter a valid numeric answer.");
      }
    }

    if (!solution.trim()) return setError("Enter the step-by-step solution.");
    if (isPYQ && !pyqYear.trim()) return setError("Enter the PYQ year, or uncheck 'Previous Year Question'.");
    if (threshold !== null && nextNumber > threshold) {
      return setError(
        `${subject} already has ${threshold} questions from Test Core's weightage — this would exceed that. Update the weightage in Test Core first if that's intentional.`,
      );
    }

    setSaving(true);
    try {
      const token = await adminUser.getIdToken();
      const saved = await createQuestion({
        data: {
          token,
          question: {
            bundleId,
            testId,
            subject,
            questionNo: nextNumber,
            body: questionBody.trim(),
            type: questionType,
            ...(questionType === "mcq"
              ? {
                  options: {
                    A: optionA.trim(),
                    B: optionB.trim(),
                    C: optionC.trim(),
                    D: optionD.trim(),
                  },
                  correctOption,
                }
              : {
                  correctAnswer: Number(integerAnswer),
                }),
            solution: solution.trim(),
            difficulty,
            isPYQ,
            pyqYear: isPYQ ? pyqYear.trim() : undefined,
            classLevel: syllabusSubject && chapter && chapter !== OUT_OF_SYLLABUS ? classLevel : undefined,
            chapter: chapter.trim() || undefined,
            topic: topic.trim() || undefined,
          },
        },
      });
      setSuccess(true);
      setSavedOutOfSyllabus(saved.outOfSyllabus);
      setSubjectQs((prev) => [...prev, { questionNo: nextNumber, type: questionType }]);
      resetQuestionFields();
      // Advance the counter locally for fast serial entry — no need to
      // round-trip the count query again for the very next question in the
      // same subject.
      setNextNumber((n) => (n === null ? null : n + 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this question. Try again.");
    } finally {
      setSaving(false);
    }
  }

  // Switching the toggle on pre-fills the group from the integer questions
  // already uploaded (e.g. Q21–Q30 → "attempt any 5"), which is the JEE case.
  function toggleGroup(on: boolean) {
    setGroupEnabled(on);
    setGroupError(null);
    if (!on) return;
    const ints = subjectQs.filter((q) => q.type === "integer").map((q) => q.questionNo);
    if (ints.length >= 2) {
      const from = Math.min(...ints);
      const size = Math.max(...ints) - from + 1;
      setGroupFrom(String(from));
      setGroupSize(String(size));
      setGroupAttempt(String(Math.floor(size / 2)));
    } else {
      setGroupFrom("");
      setGroupSize("");
      setGroupAttempt("");
    }
  }

  async function persistRules(next: AttemptRule[]) {
    const token = await adminUser.getIdToken();
    const { attemptRules } = await saveAttemptRules({ data: { token, testId, subject, rules: next } });
    setTests((prev) => prev?.map((t) => (t.id === testId ? { ...t, attemptRules } : t)) ?? prev);
  }

  async function handleAddGroup() {
    setGroupError(null);
    const from = Number(groupFrom);
    const size = Number(groupSize);
    const attemptAny = Number(groupAttempt);
    const total = subjectQs.length;
    if (![from, size, attemptAny].every((n) => Number.isInteger(n) && n > 0)) {
      return setGroupError("Fill in all three fields with whole numbers.");
    }
    if (size < 2) return setGroupError("A group needs at least 2 questions.");
    if (attemptAny >= size) return setGroupError(`"Attempt any" must be less than ${size}, otherwise every question is compulsory.`);
    const to = from + size - 1;
    if (to > total) return setGroupError(`Only ${total} ${subject} question(s) uploaded so far — Q${from}–Q${to} doesn't exist yet.`);
    if (subjectRules.some((r) => from <= r.toNo && to >= r.fromNo)) {
      return setGroupError("This overlaps a group you already set for this subject.");
    }
    setGroupSaving(true);
    try {
      await persistRules([...subjectRules, { id: "", subject, fromNo: from, toNo: to, attemptAny }]);
      setGroupEnabled(false);
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : "Could not save this group.");
    } finally {
      setGroupSaving(false);
    }
  }

  async function handleRemoveGroup(id: string) {
    setGroupError(null);
    try {
      await persistRules(subjectRules.filter((r) => r.id !== id));
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : "Could not remove this group.");
    }
  }

  const hasSubjects = (selectedTest?.subjects.length ?? 0) > 0;
  const contextReady = Boolean(bundleId && testId && subject);

  return (
    <div>
      <ModuleHeader
        title="Add test questions"
        subtitle="Choose a test, then write a question or import a JSON file."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="ed-modes" role="group" aria-label="Question action">
          <button type="button" disabled={working} aria-pressed={entry==="manual"} onClick={()=>setEntry("manual")}>Write a question</button>
          <button type="button" disabled={working} aria-pressed={entry==="upload"} onClick={()=>setEntry("upload")}>Import JSON</button>
          <button type="button" disabled={working} aria-pressed={entry==="rules"} onClick={()=>setEntry("rules")}>Attempt rules</button>
        </div>
        {/* ── Context selectors ──────────────────────────────────────── */}
        <div className="clay p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-foreground/60" />
            <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
              Choose a test
            </h2>
          </div>

          {bundleFailure && <p role="alert">Couldn’t load bundles. <button type="button" className="admin-control" onClick={()=>retryBundles(v=>v+1)}>Try again</button></p>}
          {testsFailure && <p role="alert">Couldn’t load tests. <button type="button" className="admin-control" onClick={()=>retryTests(v=>v+1)}>Try again</button></p>}
          {bundles && !bundles.length && <Link className="ed-inline" to="/admin/dashboard" search={{tab:"bundles"}}>Create your first bundle →</Link>}
          {tests && !tests.length && <Link className="ed-inline" to="/admin/dashboard" search={{tab:"testCore",bundleId}}>Create a test in this bundle →</Link>}
          {initialTest && bundleId===initialBundle && tests && !tests.some(t=>t.id===initialTest) && <p role="alert">The linked test is unavailable. Select another test.</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <ClayField label="Bundle">
              <select
                aria-label="Bundle" disabled={working||!bundles?.length} value={bundleId}
                onChange={(e) => {setTestId("");setSubject("");setTests(null);setBundleId(e.target.value)}}
                className={inputClass + " appearance-none"}
              >
                <option value="">{bundleFailure?"Unavailable":bundles === null ? "Loading…" : "Select bundle"}</option>
                {(bundles ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </ClayField>

            <ClayField label="Test">
              <select
                aria-label="Test" value={testId}
                onChange={(e) => {setSubject("");setTestId(e.target.value)}}
                disabled={working||!bundleId||!tests?.length}
                className={inputClass + " appearance-none disabled:opacity-50"}
              >
                <option value="">
                  {!bundleId ? "Select a bundle first" : testsFailure?"Unavailable":tests === null ? "Loading…" : "Select test"}
                </option>
                {(tests ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </ClayField>

            <ClayField label={entry==="upload"?"Default subject (optional)":"Subject"}>
              <select
                aria-label="Subject" value={subject}
                onChange={(e) => {setNextNumber(null);setSubject(e.target.value)}}
                disabled={working || !testId || !hasSubjects}
                className={inputClass + " appearance-none disabled:opacity-50"}
              >
                <option value="">
                  {!testId ? "Select a test first" : !hasSubjects ? "This test has no subjects" : "Select subject"}
                </option>
                {(selectedTest?.subjects ?? []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </ClayField>
          </div>

          {testId && !hasSubjects && (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-rose-600">
              <AlertCircle className="h-3.5 w-3.5" />
              This test needs subjects. <Link to="/admin/dashboard" className="underline" search={{tab:"testCore",bundleId}}>Edit the test</Link>
            </p>
          )}
          {(!bundleId || !testId || !subject) && hasSubjects && entry!=="upload" && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-foreground/40">
              <BookOpen className="h-3 w-3" />
              Select a bundle, test, and subject above to enable question entry below.
            </p>
          )}

          {contextReady && (
            <div className="clay-inset mt-4 flex items-center gap-2 rounded-2xl px-4 py-3">
              <Hash className="h-4 w-4 shrink-0 text-foreground/50" />
              {countFailure ? <span role="alert">Couldn’t count questions. <button type="button" className="admin-control" onClick={()=>retryCount(v=>v+1)}>Retry count</button></span> : countLoading || nextNumber === null ? (
                <span className="text-sm text-foreground/50">Working out the next question number…</span>
              ) : (
                <span className="text-sm font-semibold text-foreground">
                  {entry==="manual"?"Adding question "+nextNumber:"Saved questions: "+(nextNumber-1)}
                  {threshold !== null ? ` of ${threshold}` : ""} for {subject}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── Bulk JSON upload ────────────────────────────────────────── */}
        {bundleId && testId && (
          <div hidden={entry!=="upload"}><QuestionJsonUpload key={[bundleId,testId,subject].join("/")}
            adminUser={adminUser}
            bundleId={bundleId}
            testId={testId}
            subject={subject}
            onBusy={setUploadBusy} onImported={refreshSubjectQuestions}
          /></div>
        )}

        {/* ── Optional-attempt group ("attempt any N of M") ─────────── */}
        {contextReady && entry==="rules" && (
          <div className="clay p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
                  Optional-attempt group
                </h2>
                <p className="mt-1 text-xs text-foreground/50">
                  For sections like JEE Main's integer block: pick a run of already-uploaded questions and set how many the student has to attempt. Off by default.
                </p>
              </div>
              <label className="flex shrink-0 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={groupEnabled}
                  onChange={(e) => toggleGroup(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sky-deep)]"
                />
                <span className="text-xs font-semibold text-foreground/70">Enable</span>
              </label>
            </div>

            {subjectRules.length > 0 && (
              <ul className="mb-3 space-y-2">
                {subjectRules.map((r) => (
                  <li key={r.id} className="clay-inset flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
                    <span className="text-sm text-foreground">
                      Q{r.fromNo}–Q{r.toNo} · attempt any <strong>{r.attemptAny}</strong> of {ruleGroupSize(r)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveGroup(r.id)}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {groupEnabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <ClayField label="Group starts at Q#">
                    <input value={groupFrom} onChange={(e) => setGroupFrom(e.target.value)} inputMode="numeric" placeholder="e.g. 21" className={inputClass} />
                  </ClayField>
                  <ClayField label="Questions in group">
                    <input value={groupSize} onChange={(e) => setGroupSize(e.target.value)} inputMode="numeric" placeholder="e.g. 10" className={inputClass} />
                  </ClayField>
                  <ClayField label="Student attempts any">
                    <input value={groupAttempt} onChange={(e) => setGroupAttempt(e.target.value)} inputMode="numeric" placeholder="e.g. 5" className={inputClass} />
                  </ClayField>
                </div>
                {groupError && (
                  <p className="rounded-2xl bg-[var(--coral-soft)]/50 px-4 py-2 text-xs font-medium text-foreground">{groupError}</p>
                )}
                <button
                  type="button"
                  onClick={handleAddGroup}
                  disabled={groupSaving}
                  className="clay-btn flex items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold disabled:opacity-70"
                >
                  {groupSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save group"}
                </button>
              </div>
            )}
            {!groupEnabled && groupError && (
              <p className="mt-2 rounded-2xl bg-[var(--coral-soft)]/50 px-4 py-2 text-xs font-medium text-foreground">{groupError}</p>
            )}
          </div>
        )}

        {contextReady&&entry==="manual"&&<>
        {/* ── Core question inputs ──────────────────────────────────── */}
        <div className={`clay p-5 sm:p-6 ${!contextReady ? "opacity-50" : ""}`}>
          <div className="mb-4 flex items-center gap-2">
            <FileQuestion className="h-4 w-4 text-foreground/60" />
            <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">Question</h2>
          </div>

          <fieldset disabled={!contextReady || nextNumber === null} className="space-y-4">
            {/* ── Chapter & topic ────────────────────────────────────── */}
            {syllabusSubject && syllabus && hasSyllabus ? (
              <div className="space-y-3">
                <div>
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
                    NCERT class
                  </span>
                  <div className="flex gap-2">
                    {(["11", "12"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setClassLevel(lvl);
                          setChapter("");
                          setTopic("");
                        }}
                        className={`rounded-2xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition-all ${
                          classLevel === lvl ? "clay-btn text-white" : "clay-chip text-foreground/70"
                        }`}
                      >
                        Class {lvl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <ClayField label="Chapter">
                    <select
                      value={chapter}
                      onChange={(e) => {
                        setChapter(e.target.value);
                        setTopic(e.target.value === OUT_OF_SYLLABUS ? OUT_OF_SYLLABUS : "");
                      }}
                      className={inputClass + " appearance-none"}
                    >
                      <option value="">Select chapter</option>
                      {chapterList.map((c) => (
                        <option key={c.chapter} value={c.chapter}>
                          {c.chapter}
                        </option>
                      ))}
                      <option value={OUT_OF_SYLLABUS}>{OUT_OF_SYLLABUS}</option>
                    </select>
                  </ClayField>
                  <ClayField label="Topic">
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      disabled={!chapter || chapter === OUT_OF_SYLLABUS}
                      className={inputClass + " appearance-none disabled:opacity-50"}
                    >
                      <option value="">{chapter ? "Select topic" : "Select a chapter first"}</option>
                      {topicList.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                      {chapter && <option value={OUT_OF_SYLLABUS}>{OUT_OF_SYLLABUS}</option>}
                    </select>
                  </ClayField>
                </div>
                <p className="text-xs text-foreground/40">
                  Chapter and topic stay selected after saving, so you can enter a whole chapter in a row. Anything that isn't in this exam's syllabus is saved as "Out of Syllabus" automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ClayField label="Chapter (optional)">
                  <input value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="e.g. Reproduction in Organisms" className={inputClass} />
                </ClayField>
                <ClayField label="Topic (optional)">
                  <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Sexual reproduction" className={inputClass} />
                </ClayField>
              </div>
            )}

            {/* ── Type toggle ────────────────────────────────────────── */}
            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
                Question type
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setQuestionType("mcq")}
                  className={`rounded-2xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition-all ${
                    questionType === "mcq" ? "clay-btn text-white" : "clay-chip text-foreground/70"
                  }`}
                >
                  MCQ
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionType("integer")}
                  className={`rounded-2xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition-all ${
                    questionType === "integer" ? "clay-btn text-white" : "clay-chip text-foreground/70"
                  }`}
                >
                  Integer / Numerical
                </button>
              </div>
            </div>

            <ClayField label="Question body (text, LaTeX $…$/$$…$$, **bold**, *italic*, or diagram)">
              <ImageInsertField value={questionBody} onChange={setQuestionBody} rows={4} className={textareaClass}
                placeholder="e.g. The velocity of a particle is given by $v = u + at$. Find…" />
            </ClayField>

            {/* ── Options block (MCQ) or numeric answer (Integer) ─────── */}
            {questionType === "mcq" ? (
              <div>
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Options — tap the marker to flag the correct answer
                </span>
                <div className="space-y-2">
                  {(
                    [
                      { key: "A" as OptionKey, value: optionA, setValue: setOptionA },
                      { key: "B" as OptionKey, value: optionB, setValue: setOptionB },
                      { key: "C" as OptionKey, value: optionC, setValue: setOptionC },
                      { key: "D" as OptionKey, value: optionD, setValue: setOptionD },
                    ] as const
                  ).map((opt) => {
                    const isCorrect = correctOption === opt.key;
                    return (
                      <div key={opt.key} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCorrectOption(opt.key)}
                          aria-label={`Mark option ${opt.key} as correct`}
                          aria-pressed={isCorrect}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold transition-all ${
                            isCorrect ? "clay-btn text-white" : "clay-btn-ghost text-foreground/50"
                          }`}
                        >
                          {isCorrect ? <CheckCircle2 className="h-4 w-4" /> : opt.key}
                        </button>
                        <ImageInsertField
                          value={opt.value}
                          onChange={opt.setValue}
                          placeholder={`Option ${opt.key}`}
                          className={inputClass}
                          compact
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-foreground/40">
                  <Circle className="h-3 w-3" />
                  Currently marked correct: <span className="font-semibold text-foreground/60">Option {correctOption}</span>
                </p>
              </div>
            ) : (
              <ClayField label="Correct numerical answer">
                <input
                  value={integerAnswer}
                  onChange={(e) => setIntegerAnswer(e.target.value)}
                  inputMode="decimal"
                  placeholder="e.g. 5 or 12.5"
                  className={inputClass}
                />
              </ClayField>
            )}
          </fieldset>
        </div>

        {/* ── Solution & metadata panel ─────────────────────────────── */}
        <div className={`clay p-5 sm:p-6 ${!contextReady ? "opacity-50" : ""}`}>
          <div className="mb-4 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-foreground/60" />
            <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
              Solution &amp; metadata
            </h2>
          </div>

          <fieldset disabled={!contextReady || nextNumber === null} className="space-y-4">
            <ClayField label="Step-by-step solution (LaTeX, **bold**, *italic* enabled)">
              <ImageInsertField
                value={solution}
                onChange={setSolution}
                rows={5}
                className={textareaClass}
                placeholder="Step 1: … $$v^2 = u^2 + 2as$$ Step 2: …"
              />
            </ClayField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ClayField label="Difficulty index">
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className={inputClass + " appearance-none"}
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </ClayField>

              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  Previous Year Question
                </span>
                <label className="clay-inset flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={isPYQ}
                    onChange={(e) => {
                      setIsPYQ(e.target.checked);
                      if (!e.target.checked) setPyqYear("");
                    }}
                    className="h-4 w-4 accent-[var(--sky-deep)]"
                  />
                  <span className="text-sm text-foreground">Mark as PYQ</span>
                </label>
              </div>
            </div>

            <div
              className={`grid transition-all duration-300 ease-out ${
                isPYQ ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden">
                <ClayField label="PYQ year">
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/30" />
                    <input
                      value={pyqYear}
                      onChange={(e) => setPyqYear(e.target.value)}
                      placeholder="e.g. 2023"
                      inputMode="numeric"
                      className={inputClass + " pl-10"}
                    />
                  </div>
                </ClayField>
              </div>
            </div>
          </fieldset>

          {/* Live preview — rendered by the same SmartContent the student
              pages use, so **bold**, *italic*, LaTeX and diagrams look here
              exactly as they will in the test and answer-review screens. */}
          {(questionBody.trim() || solution.trim()) && (
            <div className="clay-inset mt-5 rounded-2xl p-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-foreground/50">
                Preview — as students will see it
              </p>
              {questionBody.trim() && <SmartContent value={questionBody} className="text-sm leading-relaxed text-foreground" />}
              {questionType === "mcq" && (
                <div className="mt-2 space-y-1">
                  {(
                    [
                      ["A", optionA],
                      ["B", optionB],
                      ["C", optionC],
                      ["D", optionD],
                    ] as const
                  ).map(([k, v]) =>
                    v.trim() ? (
                      <div key={k} className="flex gap-2 text-sm text-foreground">
                        <span className="font-semibold text-foreground/50">{k}.</span>
                        <SmartContent value={v} className="min-w-0" />
                      </div>
                    ) : null,
                  )}
                </div>
              )}
              {solution.trim() && (
                <div className="mt-3 border-t border-foreground/10 pt-2">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/40">Solution</p>
                  <SmartContent value={solution} className="text-sm leading-relaxed text-foreground/80" />
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-2xl bg-[var(--coral-soft)]/50 px-4 py-2 text-xs font-medium text-foreground">
              {error}
            </p>
          )}
          {success && (
            <p className="mt-4 rounded-2xl bg-[var(--mint-soft)]/60 px-4 py-2 text-xs font-medium text-foreground">
              Question saved. Numbering advanced automatically for the next one.
              {savedOutOfSyllabus && ' It was not in the syllabus, so it was marked "Out of Syllabus".'}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || !contextReady || nextNumber === null}
            className="clay-btn mt-5 flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold disabled:opacity-70"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save question"}
          </button>
        </div>
        </>}
      </form>
    </div>
  );
}