import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import {
  IconChartBar,
  IconCircleCheck,
  IconClock,
  IconUsers,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
  IconArrowUpRight,
} from "@tabler/icons-react";
import { useInView, useScroll, useMotionValueEvent } from "motion/react";
import type { ExamDemo } from "./exam-demos";

// The server and first browser render must agree on the playback button.
// Also update live when a phone's motion preference changes.
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );
}

const states = [
  "done",
  "done",
  "review",
  "wrong",
  "current",
  "new",
  "done",
  "review",
  "wrong",
  "new",
  "new",
  "done",
];
const scenes = ["Mock test", "Score report", "Revision plan"] as const;

function MockScreen({ demo }: { demo: ExamDemo }) {
  return (
    <>
      <div className="prep-top">
        <b>{demo.short} · Mock 07</b>
        <span>
          <IconClock size={15} /> 00:27:12
        </span>
      </div>
      <div className="prep-question">
        <i />
        <i />
        {[0, 1, 2, 3].map((i) => (
          <span key={i} />
        ))}
      </div>
      <div className="prep-palette">
        {states.map((state, i) => (
          <b key={i} data-state={state} style={{ "--i": i } as CSSProperties}>
            {i + 1}
          </b>
        ))}
      </div>
    </>
  );
}
function ReportScreen({ demo }: { demo: ExamDemo }) {
  return (
    <>
      <div className="prep-top">
        <b>{demo.short} · Mock 07</b>
        <span>Results</span>
      </div>
      <p className="prep-score">
        {demo.score}
        <small> / {demo.total}</small>
      </p>
      <p>Accuracy by subject</p>
      {demo.report.map((row) => (
        <div key={row.s} className="prep-subject">
          <div className="prep-top">
            <b>{row.s}</b>
            <b>{row.v}%</b>
          </div>
          <div>
            <i style={{ width: row.v + "%" }} />
          </div>
        </div>
      ))}
    </>
  );
}
function RevisionScreen({ demo }: { demo: ExamDemo }) {
  return (
    <>
      <div className="prep-top">
        <b>{demo.short} · Mock 07</b>
        <span>Review</span>
      </div>
      <h3>Revise next</h3>
      {demo.focus.map((topic) => (
        <p className="prep-task" key={topic}>
          <IconCircleCheck size={19} />
          {topic}
        </p>
      ))}
      <div className="prep-tip">
        Try these topics again, then compare your accuracy with your last attempt.
      </div>
    </>
  );
}

// One clock drives the three screens and the stacked notification cards.
// No timers run for a hidden tab, a paused demo or a phone outside the viewport.
export function MockPhone({ demo }: { demo: ExamDemo }) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.12 });
  const reduce = useReducedMotion();
  const [manual, setManual] = useState<boolean | null>(null);
  const [step, setStep] = useState(0);
  const play = manual ?? !reduce;
  useEffect(() => {
    if (reduce) setManual(null);
  }, [reduce]);
  useEffect(() => {
    if (!play || !inView) return;
    let timer: number | undefined;
    const update = () => {
      window.clearInterval(timer);
      if (!document.hidden) timer = window.setInterval(() => setStep((i) => i + 1), 2400);
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [inView, play]);
  const scene = Math.floor(step / 2) % scenes.length;
  const notices = [
    [IconCircleCheck, "Mock submitted", "Your score and solutions are ready"],
    [IconChartBar, "Weak topic found", demo.focus[0] + " needs work"],
    [IconChartBar, "Subject report", demo.report[0].s + " · " + demo.report[0].v + "% accuracy"],
    [IconUsers, "Mentor match", "Talk to a mentor who cleared " + demo.label],
    [IconCircleCheck, "Revision plan ready", "Two topics to revisit"],
    [IconClock, "Time to practise", "Start another timed mock"],
  ] as const;
  return (
    <figure
      className="prep-preview"
      ref={ref}
      data-running={inView && play}
      aria-label={demo.label + " Quick Mock example"}
    >
      <div className="prep-device">
        <div className="prep-speaker" />
        <div className="prep-screen" key={scene} aria-hidden="true">
          {scene === 0 ? (
            <MockScreen demo={demo} />
          ) : scene === 1 ? (
            <ReportScreen demo={demo} />
          ) : (
            <RevisionScreen demo={demo} />
          )}
        </div>
        <div className="prep-toasts" aria-hidden="true">
          {[2, 1, 0].map((depth) => {
            const [Icon, title, detail] = notices[(step + depth) % notices.length];
            return (
              <div className="prep-toast" key={step + depth} data-depth={depth}>
                <Icon size={20} />
                <div>
                  <b>{title}</b>
                  <p>{detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <figcaption>
        <span className="sr-only">
          Illustrative test, score and revision suggestions. {demo.short} sample score {demo.score}{" "}
          out of {demo.total}. Review {demo.focus.join(" and ")}.
        </span>
        <div role="group" aria-label="Preview screens">
          {scenes.map((name, i) => (
            <button
              key={name}
              type="button"
              aria-label={"Show " + name}
              aria-pressed={scene === i}
              onClick={() => {
                setManual(false);
                setStep(i * 2);
              }}
            >
              <span />
            </button>
          ))}
        </div>
        <span>{scenes[scene]} · Example</span>
        <button
          type="button"
          aria-label={play ? "Pause preview" : "Play preview"}
          onClick={() => setManual(!play)}
        >
          {play ? <IconPlayerPauseFilled size={14} /> : <IconPlayerPlayFilled size={14} />}
        </button>
      </figcaption>
    </figure>
  );
}

const steps = [
  {
    title: "Practice",
    copy: "Answer past NEET or JEE questions under a timer and mark the ones you want to revisit.",
    to: "/simulator/live",
  },
  {
    title: "Analyse",
    copy: "Review your accuracy and time per question. Find the chapters where you lost marks.",
    to: "/pyq",
  },
  {
    title: "Get guided",
    copy: "Bring your toughest questions to a mentor who has cleared your exam.",
    to: "/mentorship-sessions",
  },
  {
    title: "Improve",
    copy: "Revise the topics you missed, then take another mock to see what changed.",
    to: "/tools",
  },
] as const;

export function PrepStory() {
  const list = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 0.7", "end 0.64"] });
  // Readable HTML before hydration and when motion is disabled. No scroll hijacking.
  const [active, setActive] = useState(steps.length - 1);
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (reduce) return;
    list.current?.style.setProperty("--progress", String(p));
    setActive(Math.min(steps.length - 1, Math.max(0, Math.floor(p * steps.length))));
  });
  useEffect(() => {
    const p = reduce ? 1 : scrollYProgress.get();
    list.current?.style.setProperty("--progress", String(p));
    setActive(Math.min(steps.length - 1, Math.max(0, Math.floor(p * steps.length))));
  }, [reduce, scrollYProgress]);
  return (
    <section className="prep-story" id="how-it-works" aria-labelledby="prep-heading">
      <div>
        <header>
          <p>There’s more to prep than</p>
          <s>Study → Mock → Score → Repeat</s>
          <h2 id="prep-heading">
            This is <strong>Edurack.</strong>
          </h2>
          <p>Turn each mock into a plan for your next study session.</p>
        </header>
        <ol ref={list}>
          {steps.map((step, i) => (
            <li key={step.title} data-reached={i <= active}>
              <span aria-hidden="true">0{i + 1}</span>
              <h3>
                <Link to={step.to}>
                  {step.title} <IconArrowUpRight size={22} aria-hidden />
                </Link>
              </h3>
              <p>{step.copy}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
