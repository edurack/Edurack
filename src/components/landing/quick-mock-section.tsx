import { MockPhone } from "./prep-story";
// Quick Mock uses the signed-in student’s exam. The sample report follows the homepage picker.
// Signed-in students go straight to it; visitors sign up first and land on it right after (the auth page's redirect).
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  IconArrowRight as ArrowRight,
  IconClock as Clock,
  IconClipboardList as ListNumbers,
  IconTarget as PlusMinus,
} from "@tabler/icons-react";
import { useAuth } from "@/lib/auth-context";
import { getPublicProOffer } from "@/server-functions/pro-public";
import { freeQuickMockOffered, quickMockSearch } from "@/lib/quick-mock";
import { trackQuickMockClick, useQuickMockViewed } from "@/lib/quick-mock-analytics";
import { DRILL_MARKS, DRILL_MINUTES, DRILL_QUESTIONS } from "@/lib/practice-schedule";
import { PREMIUM_BTN } from "@/components/landing/HeroMotion";
import { usePreferredExam } from "./use-preferred-exam";
import { EXAM_DEMOS } from "./exam-demos";

export function QuickMockSection() {
  const { user, loading } = useAuth();
  const ref = useRef<HTMLElement>(null);
  const [free, setFree] = useState(false);
  const [exam] = usePreferredExam("report");
  const demo = EXAM_DEMOS[exam];

  // Only say "free" when the free plan really includes a Quick Mock (it can be set to none while Pro is on sale).
  useEffect(() => {
    let alive = true;
    getPublicProOffer()
      .then((o) => alive && setFree(freeQuickMockOffered(o)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useQuickMockViewed(ref, "homepage", { signed_in: Boolean(user), free_offered: free }, !loading);
  const onClick = () =>
    trackQuickMockClick("homepage", { signed_in: Boolean(user), free_offered: free });
  const label = free ? "Start free Quick Mock" : "Try the Quick Mock";

  const facts = [
    { icon: ListNumbers, text: `${DRILL_QUESTIONS} questions` },
    { icon: Clock, text: `${DRILL_MINUTES} minutes` },
    { icon: PlusMinus, text: `+${DRILL_MARKS.correct}/${DRILL_MARKS.wrongMcq} marking` },
  ];

  return (
    <section
      ref={ref}
      id="quick-mock"
      aria-labelledby="quick-mock-heading"
      className="ed-mock ed-block"
    >
      <div className="ed-practice mx-auto max-w-6xl px-5 sm:px-8">
        <div>
          <h2 id="quick-mock-heading" className="ed-title">
            Got {DRILL_MINUTES} minutes? <em>Take a Quick Mock.</em>
          </h2>
          <p className="ed-lead">
            Work through {DRILL_QUESTIONS} past questions against the clock. Check your score,
            review solutions and see which topics to revisit.
          </p>
          <ul
            className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold"
            aria-label="Quick Mock format"
          >
            {facts.map((f) => (
              <li key={f.text} className="inline-flex items-center gap-2">
                <f.icon className="h-4 w-4 text-primary" aria-hidden />
                {f.text}
              </li>
            ))}
          </ul>
          <div className="mt-7">
            {user ? (
              <Link
                to="/pyq-drill"
                search={quickMockSearch({ src: "homepage" })}
                onClick={onClick}
                data-testid="homepage-quick-mock-cta"
                className={PREMIUM_BTN}
              >
                {label} <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                to="/auth"
                search={{ tab: "signup", redirect: "/pyq-drill?src=homepage" }}
                onClick={onClick}
                data-testid="homepage-quick-mock-cta"
                className={PREMIUM_BTN}
              >
                {label} <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {!user && !loading && (
              <p className="mt-3 text-xs text-muted-foreground">
                <Link
                  to="/auth"
                  search={{ tab: "signin", redirect: "/pyq-drill?src=homepage" }}
                  className="font-bold text-primary hover:underline"
                >
                  Already have one? Log in
                </Link>
              </p>
            )}
          </div>
        </div>
        <MockPhone key={exam} demo={demo} />
      </div>
    </section>
  );
}
