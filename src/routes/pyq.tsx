import { pickFirstChapter } from "@/lib/practice-stats";
import { useLocation, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { IconLoader2 as Loader2, IconAlertCircle as AlertCircle } from "@tabler/icons-react";
import { pageHead, breadcrumbJsonLd } from "@/lib/seo";
import { useAuth } from "@/lib/auth-context";
import { AppHeader } from "@/components/app-header";
import { PyqBrowser, type PyqNav } from "@/components/pyq/pyq-browser";
import { PyqPractice } from "@/components/pyq/pyq-practice";
import { NcertLineByLine } from "@/components/pyq/ncert-line-by-line";
import { getPyqTree } from "@/server-functions/pyq-practice";
import { getGuestPyqTree } from "@/server-functions/pyq-guest";
import { getNcertAccess } from "@/server-functions/ncert-line-practice";
import type { PyqTree } from "@/lib/pyq-types";
import { EXAM_KEYS, EXAM_LABELS } from "@/lib/admin-types";
import { cn } from "@/lib/utils";
import { NCERT_LAUNCH } from "@/lib/festival";
import { Link } from "@tanstack/react-router";
import { BookMarked, BookOpen, Sparkles, Timer } from "lucide-react";
import { getDrillAccess } from "@/server-functions/pro";
import { quickMockName } from "@/lib/quick-mock";
import { trackQuickMockClick } from "@/lib/quick-mock-analytics";
import { QuickMockStrip } from "@/components/quick-mock/quick-mock-strip";
import { PRO_FEATURES, PRO_FEATURE_KEYS, type DrillAccess } from "@/lib/pro";
import type { SessionKind } from "@/lib/pyq-types";

// Everything lives in the URL (?subject=&chapter=&topic=&practice=true) so the
// phone's back button walks up one level — Practice → Topics → Chapters →
// Subjects — instead of leaving the page.
// `weakAttempt` = "Practice my weak topics" for that test attempt (set by the result page).
// `session` = a ready-made session: today's PYQ, revision due, mistakes, or bookmarks.
// `first5` = the new-student start from the dashboard: practise just the first 5 questions of this chapter, then go back to the dashboard.
type PyqSearch = { quick?: boolean; resume?: boolean; exam?: string; subject?: string; chapter?: string; topic?: string; practice?: boolean; weakAttempt?: string; session?: SessionKind; first5?: boolean; fresh?: boolean; ncert?: boolean };

const FIRST_N = 5;

const SESSIONS: SessionKind[] = ["daily", "due", "wrong", "bookmarked"];

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

export const Route = createFileRoute("/pyq")({
  validateSearch: (search: Record<string, unknown>): PyqSearch => ({
    quick: search.quick === true || search.quick === "true" ? true : undefined,
    resume: search.resume === true || search.resume === "true" ? true : undefined,
    exam: EXAM_KEYS.find((k) => k === search.exam),
    subject: str(search.subject),
    chapter: str(search.chapter),
    topic: str(search.topic),
    weakAttempt: str(search.weakAttempt),
    session: SESSIONS.find((k) => k === search.session),
    practice: search.practice === true || search.practice === "true" || search.practice === 1 || search.practice === "1" ? true : undefined,
    fresh: search.fresh === true || search.fresh === "true" || search.fresh === 1 || search.fresh === "1" ? true : undefined,
    first5: search.first5 === true || search.first5 === "true" || search.first5 === 1 || search.first5 === "1" ? true : undefined,
    ncert: search.ncert === true || search.ncert === "true" || search.ncert === 1 || search.ncert === "1" ? true : undefined,
  }),
  // Public now: logged-out visitors can browse and try a few questions.
  head: () =>
    pageHead({
      title: "NEET & JEE Chapter-wise PYQ Practice",
      path: "/pyq",
      jsonLd:breadcrumbJsonLd([{name:"Home",path:"/"},{name:"Previous year questions",path:"/pyq"}]),
      description:
        "Practise NEET and JEE previous year questions chapter-wise and topic-wise with detailed solutions. Try your first 5 questions without logging in. Free.",
    }),
  component: PyqPage,
});

function PyqPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const href = useLocation({ select: l => l.href });
  const [retry, setRetry] = useState(0);
  const params = new URLSearchParams(href.split("#")[0].split("?")[1]);
  if (search.practice && search.chapter) {
    params.set("fresh", "true");
    params.set("resume", "true");
  }
  const authReturn = params.toString() ? "/pyq?" + params.toString() : "/pyq";

  const [tree, setTree] = useState<PyqTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Edurack Pro status, for the banner under the drill/notebook tiles. Failing quietly is fine: the banner just doesn't show.
  const [proAccess, setProAccess] = useState<DrillAccess | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const a = await getDrillAccess({ data: { token: await user.getIdToken() } });
        if (!cancelled) setProAccess(a);
      } catch {
        /* leave the banner out */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Whether THIS student can open NCERT Line by Line yet (Coming soon vs. live). Guests always see it as coming soon.
  const [ncertAccess, setNcertAccess] = useState<{ uid: string; enabled: boolean; mode?: "beta" | "live" } | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const a = await getNcertAccess({ data: { token: await user.getIdToken() } });
        if (!cancelled) setNcertAccess({ uid: user.uid, ...a });
      } catch {
        if (!cancelled) setNcertAccess({ uid: user.uid, enabled: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);
  const checkedNcertAccess = user && ncertAccess?.uid === user.uid ? ncertAccess : null;
  const ncertEnabled = Boolean(checkedNcertAccess?.enabled);

  // Logged out is fine: guests get the browse tree and a few free questions.
  const guest = !loading && !user;
  // Sessions and weak-topic runs belong to an account; send a guest who lands on one of those links to log in.
  const needsAccount = Boolean(search.session || search.weakAttempt);
  useEffect(() => {
    if (guest && needsAccount) navigate({ to: "/auth", search: { tab: "signin", redirect: href }, replace: true });
  }, [guest, needsAccount, navigate, href]);

  // Old blog/calendar deep links still work: guests and accounts without access land on
  // the public feature overview instead of silently falling back to unrelated PYQs.
  const redirectToNcertLaunch = Boolean(search.ncert && !loading && (guest || (checkedNcertAccess && !ncertEnabled)));
  useEffect(() => {
    if (redirectToNcertLaunch) navigate({ to: NCERT_LAUNCH.landingPath, replace: true });
  }, [redirectToNcertLaunch, navigate]);

  // Load on mount and again whenever practice mode flips, so the progress bars
  // reflect what the student just solved. The old tree stays on screen while
  // it refreshes (no skeleton flash).
  useEffect(() => {
    if (loading || search.ncert || (search.practice && (search.chapter && search.subject || needsAccount))) return;
    let cancelled = false;
    (async () => {
      try {
        const t = user
          ? await getPyqTree({ data: { token: await user.getIdToken(), exam: search.exam } })
          : await getGuestPyqTree({ data: { exam: search.exam } });
        if (!cancelled) {
          const first = search.quick && !search.subject ? pickFirstChapter(t) : null;
          if (first) {
            navigate({ replace: true, search: { ...first, exam: t.exam ?? search.exam, practice: true, first5: true } });
          } else setTree(t);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Check your connection and try again.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, loading, search.practice, search.exam, search.ncert, search.quick, search.subject, search.chapter, needsAccount, retry, navigate]);

  function go(next: PyqNav) {
    navigate({ search: { exam: tree?.exam ?? search.exam, subject: next.subject, chapter: next.chapter, topic: next.topic, practice: next.practice, fresh: next.fresh } });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if(loading && !needsAccount && !search.ncert && !search.practice) {
    return <div className="min-h-screen">
      <AppHeader user={null} authReturn={authReturn}/>
      <main className="er-study mx-auto max-w-3xl px-5 py-10">
        <div className="er-progress p-6 sm:p-8">
          <h1>NEET and JEE <em className="er-script text-primary">previous year questions.</em></h1>
          <p className="mt-4 leading-relaxed text-muted-foreground">Choose a subject, chapter and topic. Practise past questions and check each solution. You can try the first five questions without signing in.</p>
        </div>
        <StudyGuideLinks/>
        <p role="status" className="mt-6 text-sm text-muted-foreground">Loading practice questions…</p>
      </main>
    </div>;
  }
  if (loading || (guest && needsAccount) || redirectToNcertLaunch || (search.ncert && !ncertEnabled)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-foreground/40" />
      </div>
    );
  }

  if (search.ncert && ncertEnabled) {
    return (
      <div className="relative min-h-screen overflow-x-clip">
        <AppHeader user={user} authReturn={authReturn} />
        <main className="er-study mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <NcertLineByLine onExit={() => navigate({ search: { exam: search.exam } })} />
        </main>
      </div>
    );
  }

  const practising = Boolean(
    search.practice && ((search.subject && search.chapter) || (!guest && (search.weakAttempt || search.session))),
  );

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <AppHeader user={user} authReturn={authReturn} />
      <main className="er-study mx-auto max-w-3xl px-4 py-6 sm:px-6">
          {!practising && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Exam">
            {EXAM_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={(tree?.exam ?? search.exam) === k}
                // Switching exam resets subject/chapter/topic — they belong to the old exam.
                onClick={() => {
                  if ((tree?.exam ?? search.exam) === k && !error) return;
                  setError(null);
                  setRetry(n => n + 1);
                  setTree(null);
                  navigate({ search: { exam: k } });
                }}
                className={cn("inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-bold transition-colors motion-reduce:transition-none", (tree?.exam ?? search.exam) === k ? "bg-primary text-white shadow-sm" : "bg-foreground/[0.07] text-foreground/75 hover:bg-foreground/10")}
              >
                {EXAM_LABELS[k]}
              </button>
            ))}
          </div>
          )}
        {error && !tree && !practising ? (
          <div className="clay mx-auto max-w-md p-8 text-center sm:p-10">
            <div className="clay-inset mx-auto grid h-16 w-16 place-items-center rounded-2xl">
              <AlertCircle className="h-7 w-7 text-foreground/40" strokeWidth={1.5} />
            </div>
            <p className="font-display mt-5 text-lg font-bold text-foreground">Can't load PYQs</p>
            <p role="alert" className="mt-2 text-sm text-foreground/75">{error}</p>
            <button className="clay-btn mt-5 min-h-11 rounded-full px-6 font-bold text-white" onClick={() => { setError(null); setRetry(n => n + 1); }}>Try again</button>
            <Link to="/simulator/live" className="mt-2 flex min-h-11 items-center justify-center font-semibold text-primary">Try the free CBT demo</Link>
          </div>
        ) : practising ? (
          <PyqPractice
            // Re-mount (fresh filters/answers) when the student picks a different chapter or topic.
            key={`${user?.uid ?? "guest"}|${search.exam}|${search.resume}|${search.session ?? ""}|${search.weakAttempt ?? ""}|${search.subject}|${search.chapter}|${search.topic ?? ""}|${search.first5 ? "f5" : ""}|${search.fresh ? "fr" : ""}`}
            subject={search.subject}
            chapter={search.chapter}
            topic={search.topic}
            weakAttemptId={search.weakAttempt}
            session={search.session}
            exam={search.exam ?? undefined}
            authReturn={authReturn}
            resumePreview={Boolean(search.resume && user)}
            guest={guest}
            limit={search.first5 && !guest ? FIRST_N : undefined}
            startFresh={Boolean(search.fresh || (search.first5 && !guest))}
            source={search.first5 ? "first_five" : undefined}
            // A weak-topics session started from a result page returns to that result page.
            // Sessions go back to where they started: the daily question to the dashboard,
            // the other sessions to the notebook.
            onExit={() =>
              search.first5 && !guest
                ? navigate({ to: "/dashboard" })
                : search.session
                ? navigate({ to: search.session === "daily" ? "/dashboard" : "/notebook" })
                : search.weakAttempt
                  ? navigate({ to: "/test-result/$attemptId", params: { attemptId: search.weakAttempt } })
                  : go({ subject: search.subject, chapter: search.chapter })
            }
          />
        ) : tree === null ? (
          <div className="space-y-4" aria-live="polite" aria-busy="true">
            <p role="status" className="text-sm font-semibold">{search.quick ? "Preparing your first questions…" : "Loading chapters…"}</p>
            <div className="h-44 animate-pulse rounded-3xl bg-foreground/10" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 animate-pulse rounded-3xl bg-foreground/5" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {guest && !search.subject && (
              <div className="mb-4 rounded-2xl border border-border bg-card p-4">
                <h1 className="font-display text-lg font-bold">Choose a subject to start</h1>
                <p className="mt-1 text-sm text-foreground/75">Try up to five questions free. Sign in to save future answers.</p>
                {pickFirstChapter(tree) && <Link to="/pyq" search={{ exam: tree.exam ?? undefined, ...pickFirstChapter(tree), practice: true, first5: true }} className="mt-2 inline-flex min-h-11 items-center font-bold text-primary">Pick a chapter for me →</Link>}
              </div>
            )}
            <PyqBrowser
              tree={tree}
              subject={search.subject}
              chapter={search.chapter}
              onNavigate={go}
              landingExtras={
                !guest && !search.subject ? (
                  <>
            {!guest && !search.subject && (
              <div className="grid grid-cols-2 gap-3">
                <Link to="/pyq-drill" search={{ exam: tree.exam ?? undefined, src: "pyq_browse" }} onClick={() => trackQuickMockClick("pyq_browse")} className="clay-inset flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-transform active:scale-[0.99]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sky-soft)]"><Timer className="h-[18px] w-[18px] text-[var(--sky-deep)]" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-foreground">{quickMockName(tree.exam)}</span>
                    <span className="block truncate text-xs text-foreground/70">20 PYQs · 30 min</span>
                  </span>
                </Link>
                <Link to="/notebook" className="clay-inset flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-transform active:scale-[0.99]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sky-soft)]"><BookMarked className="h-[18px] w-[18px] text-[var(--sky-deep)]" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-foreground">My notebook</span>
                    <span className="block truncate text-xs text-foreground/70">Revise · mistakes · bookmarks</span>
                  </span>
                </Link>
              </div>
            )}
            {!guest && !search.subject && (
              <button
                type="button"
                onClick={() => ncertEnabled
                  ? navigate({ search: { exam: search.exam, ncert: true } })
                  : navigate({ to: NCERT_LAUNCH.landingPath })}
                className="clay-inset flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left transition-colors hover:bg-foreground/5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sky-soft)]"><BookOpen className="h-[18px] w-[18px] text-[var(--sky-deep)]" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-foreground">NCERT Line by Line</span>
                  <span className="block truncate text-xs text-foreground/70">Topic-by-topic questions, straight from NCERT</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide", ncertEnabled ? "bg-emerald-100 text-emerald-800" : "bg-foreground/10 text-foreground/50")}>
                  {ncertEnabled ? (checkedNcertAccess?.mode === "beta" ? "Beta access" : "Live") : "Coming soon"}
                </span>
              </button>
            )}
            {!guest && !search.subject && proAccess && (() => {
              // Dark banner when there's something to buy; a quiet card otherwise (Pro active, or Pro not on sale yet).
              const dark = proAccess.gatingOn && !proAccess.isPro;
              const unlocks = PRO_FEATURE_KEYS.filter((k) => proAccess.proOnly[k]).map((k) => PRO_FEATURES[k].label.toLowerCase()).join(" + ");
              const title = proAccess.isPro ? "Edurack Pro is active" : proAccess.gatingOn ? "Go Pro" : "Build your own drill";
              const sub = proAccess.isPro
                ? `Active until ${new Date(proAccess.proUntil ?? Date.now()).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`
                : proAccess.gatingOn
                  ? `Unlock ${unlocks || "more practice tools"}.`
                  : "Pick chapter or topic, difficulty, paper years and length for your own mock.";
              return (
                <Link
                  to="/pyq-drill"
                  search={{ exam: tree.exam ?? undefined, src: "pyq_browse" }}
                  className={cn("flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors", dark ? "ink-section hover:bg-[#1b2438]" : "clay hover:border-[var(--sky-deep)]/50")}
                >
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", dark ? "bg-white/10" : "bg-[var(--sky-soft)]")}>
                    <Sparkles className={cn("h-5 w-5", dark ? "text-sky-300" : "text-[var(--sky-deep)]")} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm font-bold", dark ? "text-white" : "text-foreground")}>{title}</span>
                    <span className={cn("block text-xs", dark ? "text-white/65" : "text-foreground/60")}>{sub}</span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold", dark ? "bg-white text-[#141b2b]" : proAccess.isPro ? "bg-emerald-100 text-emerald-800" : "bg-primary text-primary-foreground")}>
                    {proAccess.isPro ? "Open" : proAccess.gatingOn ? "See plans" : "Try it"}
                  </span>
                </Link>
              );
            })()}
                  </>
                ) : undefined
              }
            />
            {guest && !search.subject && tree.exam === "neet" && (
              <Link to={NCERT_LAUNCH.landingPath} className="mt-6 flex min-h-12 items-center justify-center font-bold text-primary">Try an NCERT sample question →</Link>
            )}
          </>
        )}
        {guest && !practising && !search.subject && <StudyGuideLinks/>}
      </main>
    </div>
  );
}

function StudyGuideLinks(){
  return <nav className="mt-6 grid gap-3 text-sm font-semibold text-primary sm:grid-cols-2" aria-label="Study guides">
    <Link className="clay p-4" to="/neet/chapter-wise-weightage">NEET chapters and question counts</Link>
    <Link className="clay p-4" to="/jee/chapter-wise-weightage">JEE chapters and question counts</Link>
    <Link className="clay p-4" to="/neet/question-of-the-day">NEET question of the day</Link>
    <Link className="clay p-4" to="/simulator/live">Free timed mock test</Link>
  </nav>;
}
