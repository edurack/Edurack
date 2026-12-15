import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  IconArrowRight, IconAtom, IconBook2, IconCalendarEvent, IconChartBar,
  IconCheck, IconChevronDown, IconDna2, IconFlask, IconLeaf, IconListDetails,
  IconRefresh, IconTargetArrow, IconX,
} from "@tabler/icons-react";
import { SiteHeader, SiteFooter } from "@/components/landing/site-chrome";
import { addLaunchToCalendar, useLaunchCountdown } from "@/components/festival/launch-countdown";
import { useAuth } from "@/lib/auth-context";
import { NCERT_LAUNCH } from "@/lib/festival";
import { breadcrumbJsonLd, pageHead } from "@/lib/seo";
import { getNcertAccess } from "@/server-functions/ncert-line-practice";
import launchCss from "@/components/ncert-launch/launch.css?url";

const PATH = "/ncert-line-by-line";
const TITLE = "NCERT Line by Line for NEET";
const DESCRIPTION = "Explore Edurack's NCERT-based Class 11 and 12 question bank. Practise chapter by chapter, filter by difficulty, review solutions and track your progress.";

export const Route = createFileRoute("/ncert-line-by-line")({
  head: () => {
    const seo = pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      image: "/og-christmas-ncert-launch.jpg",
      jsonLd: breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: TITLE, path: PATH }]),
    });
    return { ...seo, links: [...seo.links, { rel: "stylesheet", href: launchCss }] };
  },
  component: NcertLaunchPage,
});

type Access = { uid: string; enabled: boolean; mode?: "beta" | "live"; error?: boolean };

/** The release clock is informational. The existing authenticated server check remains the access authority. */
function LaunchPanel() {
  const { left, live: launchDatePassed } = useLaunchCountdown();
  const { user, loading } = useAuth();
  const [access, setAccess] = useState<Access | null>(null);
  const [check, setCheck] = useState(0);
  const [calendarAdded, setCalendarAdded] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setAccess(null);
    (async () => {
      try {
        const result = await getNcertAccess({ data: { token: await user.getIdToken() } });
        if (!cancelled) setAccess({ uid: user.uid, ...result });
      } catch {
        if (!cancelled) setAccess({ uid: user.uid, enabled: false, error: true });
      }
    })();
    return () => { cancelled = true; };
  }, [user, launchDatePassed, check]);

  const currentAccess = user && access?.uid === user.uid ? access : null;
  const allowed = currentAccess?.enabled === true;
  const checking = loading || (!!user && !currentAccess);
  const clock = [
    [left?.d, "Days"], [left?.h, "Hours"], [left?.m, "Minutes"], [left?.s, "Seconds"],
  ] as const;

  return (
    <div className="ncl-launch-panel" id="launch">
      <div className="ncl-launch-top">
        <span className="ncl-status"><span aria-hidden="true" />{currentAccess?.mode === "live" && allowed ? "Available now" : allowed ? "Early access" : launchDatePassed ? "Launch date reached" : "Launching soon"}</span>
        <IconCalendarEvent size={22} aria-hidden="true" />
      </div>
      <p className="ncl-clock-heading">{launchDatePassed ? "The next chapter starts here." : "The countdown is on."}</p>
      {!launchDatePassed ? (
        <div className="ncl-clock" role="timer" aria-label="Time until the scheduled NCERT Line by Line launch">
          {clock.map(([value, label]) => (
            <div className="ncl-clock-cell" key={label}>
              <b>{value === undefined ? "––" : String(value).padStart(2, "0")}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="ncl-release-date"><IconCalendarEvent aria-hidden="true" /> {NCERT_LAUNCH.dateLabel}</div>
      )}
      <p className="ncl-date"><time dateTime={new Date(NCERT_LAUNCH.at).toISOString()}>{NCERT_LAUNCH.dateLabel} · 12:00 AM IST</time></p>

      {allowed ? (
        <Link to={NCERT_LAUNCH.openPath} search={{ ncert: true }} className="ncl-button ncl-primary">
          {currentAccess?.mode === "beta" ? "Open early access" : "Start practising"} <IconArrowRight size={19} aria-hidden="true" />
        </Link>
      ) : !launchDatePassed ? (
        <button type="button" onClick={() => { addLaunchToCalendar(); setCalendarAdded(true); }} className="ncl-button ncl-primary">
          <IconCalendarEvent size={19} aria-hidden="true" /> Add launch to calendar
        </button>
      ) : checking ? (
        <p className="ncl-access-message" role="status">Checking access…</p>
      ) : !user ? (
        <Link to="/auth" search={{ tab: "signin", redirect: PATH }} className="ncl-button ncl-primary">
          Sign in to check access <IconArrowRight size={19} aria-hidden="true" />
        </Link>
      ) : (
        <>
          <p className="ncl-access-message" role="status">{currentAccess?.error ? "We couldn't verify access. Please try again." : "The rollout is not open to your account yet."}</p>
          <button type="button" className="ncl-button ncl-primary" onClick={() => setCheck((n) => n + 1)}><IconRefresh size={19} aria-hidden="true" /> Check again</button>
        </>
      )}
      {!launchDatePassed && !allowed && (
        <p className="ncl-access-message" role="status">{calendarAdded ? "Open the downloaded calendar file to save your reminder." : "Save the date in your own calendar."}</p>
      )}
      {!launchDatePassed && !loading && !user && (
        <Link to="/auth" search={{ tab: "signin", redirect: PATH }} className="ncl-panel-link">Have early access? Sign in <IconArrowRight size={16} aria-hidden="true" /></Link>
      )}
      {!launchDatePassed && user && currentAccess?.error && (
        <button type="button" className="ncl-text-button" onClick={() => setCheck((n) => n + 1)}>Retry access check</button>
      )}
      <Link to="/pro" className="ncl-panel-link">Explore Edurack Pro <IconArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  );
}

const subjects = [
  { name: "Physics", icon: IconAtom, accent: "blue", description: "Principles, formulas and numerical application." },
  { name: "Chemistry", icon: IconFlask, accent: "purple", description: "Reactions, chemical concepts and factual recall." },
  { name: "Botany", icon: IconLeaf, accent: "green", description: "Plant biology, structures and life processes." },
  { name: "Zoology", icon: IconDna2, accent: "orange", description: "Human physiology, animal biology and more." },
];

const features = [
  { icon: IconListDetails, title: "Practice by topic", description: "Study a single NCERT topic or practise the available questions from an entire chapter." },
  { icon: IconTargetArrow, title: "Choose your difficulty", description: "Filter Easy, Medium or Hard questions and hide attempted ones to focus your practice." },
  { icon: IconBook2, title: "Learn from every answer", description: "Get immediate feedback and review the solution. Reveal the answer when you're stuck." },
  { icon: IconChartBar, title: "See your real progress", description: "Follow your solved-question counts across subjects, chapters and topics, separately from PYQs." },
];

const faqs = [
  { q: "Is this a replacement for NCERT textbooks?", a: "No. Read your textbooks first, then use Edurack to practise and assess your understanding." },
  { q: "Which classes and subjects does it cover?", a: "Class 11 and 12, with Physics, Chemistry, Botany and Zoology. Available chapters, topics and questions depend on the released content." },
  { q: "How is this different from PYQ practice?", a: "NCERT Line by Line has a dedicated question bank and independent progress tracking. PYQs help you understand actual exam questions; NCERT practice helps strengthen textbook concepts." },
  { q: "Is it included with Edurack Pro?", a: "The feature is planned to be included for Edurack Pro students at no additional cost. Your existing account is all you need once access is enabled." },
  { q: "How can I access it?", a: "Sign in and open the NCERT Line by Line section from your dashboard or this page. Early access may be limited; availability depends on the rollout." },
];

const answers = ["Ribosome", "Mitochondrion", "Golgi apparatus", "Lysosome"];

/** A standalone example, not a live bank question; never touches student progress or access controls. */
function PracticePreview() {
  const [selected, setSelected] = useState<number | null>(null);
  const correct = selected === 1;
  return (
    <div className="ncl-demo" aria-label="Interactive sample question">
      <div className="ncl-demo-top">
        <span><IconBook2 size={19} aria-hidden="true" /> Practice preview</span>
        <small>Sample question</small>
      </div>
      <div className="ncl-demo-body">
        <p className="ncl-demo-crumb">Botany / Cell: The Unit of Life</p>
        <div className="ncl-demo-question"><span>Easy</span><p>Which organelle is the primary site of aerobic respiration in a eukaryotic cell?</p></div>
        <div className="ncl-answers" role="group" aria-label="Choose an answer">
          {answers.map((answer, index) => (
            <button key={answer} type="button" aria-pressed={selected === index}
              className={selected === index ? (correct ? "is-correct" : "is-wrong") : ""}
              onClick={() => setSelected(index)}>
              <span className="ncl-option-letter">{String.fromCharCode(65 + index)}</span>{answer}
              {selected === index && (correct ? <IconCheck size={18} aria-hidden="true" /> : <IconX size={18} aria-hidden="true" />)}
            </button>
          ))}
        </div>
        <div className="ncl-demo-feedback" aria-live="polite">
          {selected === null ? <p>Choose an option to see instant feedback.</p> : (
            <>
              <strong>{correct ? "Correct — well done." : "Not quite. Here's why."}</strong>
              <p>Mitochondria carry out the major stages of aerobic respiration and produce most of the cell's ATP.</p>
              <button type="button" onClick={() => setSelected(null)}><IconRefresh size={15} aria-hidden="true" /> Try again</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function NcertLaunchPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="ncl-page">
        <section className="ncl-hero" aria-labelledby="ncert-heading">
          <div className="ncl-wrap ncl-hero-grid">
            <div className="ncl-hero-copy">
              <p className="ncl-kicker"><IconBook2 size={18} aria-hidden="true" /> Edurack / NEET preparation</p>
              <h1 id="ncert-heading">NCERT<br /><span>Line by Line.</span></h1>
              <p className="ncl-hero-desc">Turn every chapter you read into concepts you can actually recall. A dedicated NCERT-based practice experience, built for your NEET journey.</p>
              <div className="ncl-hero-actions">
                <a href="#practice-preview" className="ncl-button ncl-secondary">Try a sample question <IconArrowRight size={18} aria-hidden="true" /></a>
                <span className="ncl-pro-note"><IconCheck size={17} aria-hidden="true" /> Included for Pro students at rollout</span>
              </div>
            </div>
            <LaunchPanel />
          </div>
          <div className="ncl-wrap ncl-stats">
            <div><strong>{NCERT_LAUNCH.questionCount}</strong><span>Planned questions</span></div>
            <div><strong>11 &amp; 12</strong><span>Class levels</span></div>
            <div><strong>4</strong><span>Subject categories</span></div>
          </div>
        </section>

        <section className="ncl-wrap ncl-section ncl-practice-grid" id="practice-preview">
          <div>
            <h2>Read it. Recall it.<br /> <span>Really understand it.</span></h2>
            <p className="ncl-section-intro">Reading NCERT is the first step. Practising what you've read helps reveal gaps before they become mistakes in a test.</p>
            <div className="ncl-steps">
              <div><IconBook2 aria-hidden="true" /><div><h3>Read a topic from NCERT</h3><p>Start with your textbook and understand the underlying concept.</p></div></div>
              <div><IconTargetArrow aria-hidden="true" /><div><h3>Practise that exact topic</h3><p>Choose a chapter, select a topic and attempt questions at your own pace.</p></div></div>
              <div><IconChartBar aria-hidden="true" /><div><h3>Review and improve</h3><p>Go through solutions and use your progress to guide revision.</p></div></div>
            </div>
          </div>
          <PracticePreview />
        </section>

        <section className="ncl-subject-section" aria-labelledby="ncl-subject-heading">
          <div className="ncl-wrap ncl-section">
            <h2 id="ncl-subject-heading">Your NCERT syllabus.<br /><span>One dedicated practice bank.</span></h2>
            <p className="ncl-section-intro">Class 11 and 12, organised chapter by chapter and topic by topic.</p>
            <div className="ncl-subjects">
              {subjects.map(({ name, icon: Icon, accent, description }) => (
                <article key={name} className={`ncl-subject ncl-${accent}`}>
                  <div className="ncl-subject-icon"><Icon size={33} stroke={1.5} aria-hidden="true" /></div>
                  <h3>{name}</h3><p>{description}</p>
                </article>
              ))}
            </div>
            <p className="ncl-small-print">Chapter and topic availability depends on content released on Edurack.</p>
          </div>
        </section>

        <section className="ncl-wrap ncl-section" aria-labelledby="ncl-features">
          <div className="ncl-feature-head"><h2 id="ncl-features">Built for focused practice.</h2><p className="ncl-section-intro">Less searching for questions. More time understanding them.</p></div>
          <div className="ncl-features">
            {features.map(({ icon: Icon, title, description }) => (
              <article key={title} className="ncl-feature"><Icon size={25} stroke={1.7} aria-hidden="true" /><h3>{title}</h3><p>{description}</p></article>
            ))}
          </div>
        </section>

        <section className="ncl-wrap ncl-pro-section">
          <div className="ncl-pro-card">
            <div><p className="ncl-kicker">Edurack Pro</p><h2>More practice.<br /><span>No additional cost for Pro.</span></h2><p>NCERT Line by Line is planned to be included with Pro when the feature rolls out.</p></div>
            <Link to="/pro" className="ncl-button ncl-primary">Explore Pro <IconArrowRight size={19} aria-hidden="true" /></Link>
          </div>
        </section>

        <section className="ncl-wrap ncl-section ncl-faq" aria-labelledby="ncl-faq-heading">
          <div><h2 id="ncl-faq-heading">Good to know.</h2><p className="ncl-section-intro">Everything you need before you start.</p></div>
          <div>
            {faqs.map(({ q, a }) => <details key={q}><summary>{q}<IconChevronDown size={20} aria-hidden="true" /></summary><p>{a}</p></details>)}
          </div>
        </section>
        <div className="ncl-wrap ncl-last"><p>Edurack is an independent exam preparation platform, not affiliated with or endorsed by NCERT.</p><a href="#launch">Back to launch countdown ↑</a></div>
      </main>
      <SiteFooter />
    </div>
  );
}
