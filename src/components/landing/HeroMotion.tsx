import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import {
  IconArrowRight,
  IconArrowUpRight,
  IconAtom,
  IconBook2,
  IconChevronRight,
  IconPlayerPlayFilled,
  IconStethoscope,
} from "@tabler/icons-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { NCERT_LAUNCH } from "@/lib/festival";
import { useLaunchCountdown } from "@/components/festival/launch-countdown";
import { DEMO_EXAM_KEYS, EXAM_DEMOS } from "./exam-demos";
import { usePreferredExam } from "./use-preferred-exam";

// These two classes are also used on the other public pages.
export const PREMIUM_BTN =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-bold text-primary-foreground " +
  "transition-all duration-200 hover:gap-3 hover:bg-primary/90 active:scale-[.97]";

export const GHOST_BTN =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-foreground/20 px-6 " +
  "text-[15px] font-semibold text-foreground transition-colors duration-200 active:scale-[.97] hover:border-foreground hover:bg-foreground/5";

function LaunchLink() {
  const { left, live } = useLaunchCountdown();
  return (
    <Link to={NCERT_LAUNCH.landingPath} className="ed-news">
      <IconBook2 size={16} aria-hidden />
      NCERT Line by Line
      {left && !live && <span>Launches {NCERT_LAUNCH.dateLabel}</span>}
      <IconChevronRight size={14} aria-hidden />
    </Link>
  );
}

function PracticePicker() {
  const [exam, setExam] = usePreferredExam("hero");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="ed-button ed-primary">
          Start for free <IconArrowRight size={19} aria-hidden />
        </button>
      </DialogTrigger>
      <DialogContent className="w-[min(92vw,430px)] rounded-3xl bg-white p-7 sm:rounded-3xl">
        <DialogTitle className="text-2xl font-bold tracking-tight">Choose your exam</DialogTitle>
        <DialogDescription>Try five past questions. No sign-up needed.</DialogDescription>
        <div className="grid gap-2">
          {DEMO_EXAM_KEYS.map((key) => {
            const Icon = key === "neet" ? IconStethoscope : IconAtom;
            return (
              <Link
                key={key}
                to="/pyq"
                search={{ exam: key, quick: true }}
                onClick={() => setExam(key)}
                className="group flex items-center gap-4 rounded-2xl border border-slate-200 px-4 py-4 hover:border-blue-400 hover:bg-blue-50"
              >
                <Icon className="text-blue-600" aria-hidden />
                <span className="font-bold">{EXAM_DEMOS[key].short}</span>
                <IconArrowRight
                  size={18}
                  className="ml-auto transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
        <Link
          to="/pyq"
          search={{ exam }}
          className="py-1 text-center text-sm font-bold text-blue-700"
        >
          Browse {EXAM_DEMOS[exam].label} chapters
        </Link>
      </DialogContent>
    </Dialog>
  );
}

function StudyArt() {
  return (
    <div className="ed-art" aria-hidden>
      <i className="ed-subject ed-medical" />
      <i className="ed-subject ed-physics" />
      <svg className="ed-trail ed-trail-left" viewBox="0 0 210 170" fill="none">
        <path d="M-5 152C72 139 142 68 110 58C79 48 91 128 199 4" />
      </svg>
      <svg className="ed-trail ed-trail-right" viewBox="0 0 210 170" fill="none">
        <path d="M214 154C137 139 68 68 100 58C131 48 119 128 11 4" />
      </svg>
      <i className="ed-glint" />
      <i className="ed-glint" />
    </div>
  );
}

const clip = "/landing/ncert-line-by-line.mp4";

function Walkthrough({ player }: { player: RefObject<HTMLVideoElement | null> }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const video = player.current;
    if (!video || !("IntersectionObserver" in window)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    // Only auto-start once. Resume a viewport pause, never a student's pause.
    let autoStart = !reduce.matches && !connection?.saveData;
    let inView = false;
    const update = () => {
      if (document.hidden || !inView) {
        if (!video.paused && !document.fullscreenElement) {
          autoStart = !reduce.matches && !connection?.saveData;
          video.pause();
        }
      } else if (autoStart) {
        autoStart = false;
        void video.play().catch(() => {
          /* native controls remain available */
        });
      }
    };
    const stopMotion = () => {
      if (reduce.matches) {
        autoStart = false;
        video.pause();
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.35;
        update();
      },
      { threshold: [0, 0.35] },
    );
    observer.observe(video);
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", stopMotion);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduce.removeEventListener("change", stopMotion);
    };
  }, [player]);

  return (
    <figure id="demo" className="ed-film">
      <div className="ed-screen">
        <video
          ref={player}
          width={1280}
          height={720}
          playsInline
          muted
          controls
          preload="none"
          poster="/landing/ncert-preview.webp"
          src={clip}
          onError={() => setFailed(true)}
          aria-label="NCERT Line by Line walkthrough, 46 seconds, silent"
          aria-describedby="ed-film-description"
        />
      </div>
      <figcaption>
        <span id="ed-film-description" className="sr-only">
          Choose a Botany chapter, answer a multiple-choice question about mitochondria, review the
          solution and see your chapter progress.
        </span>
        {failed ? <a href={clip}>Open the MP4 directly</a> : <span>46 sec · Product demo</span>}
        <Link to={NCERT_LAUNCH.landingPath}>
          Explore NCERT Line by Line <IconArrowUpRight size={16} aria-hidden />
        </Link>
      </figcaption>
    </figure>
  );
}

export function HeroMotion({ ctaRef }: { ctaRef: RefObject<HTMLDivElement | null> }) {
  const player = useRef<HTMLVideoElement>(null);
  const watch = () => {
    const video = player.current;
    if (!video) return;
    video.scrollIntoView({
      block: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    video.focus({ preventScroll: true });
    video.currentTime = 0;
    void video.play().catch(() => {
      /* native controls remain available */
    });
  };

  return (
    <section className="ed-hero" aria-labelledby="ed-heading">
      <div className="ed-intro">
        <StudyArt />
        <LaunchLink />
        <h1 id="ed-heading" tabIndex={-1}>
          NEET &amp; JEE prep,
          <em>
            all in one{" "}
            <span>
              place.
              <svg viewBox="0 0 190 18" preserveAspectRatio="none" aria-hidden>
                <path d="M3 15Q78 -4 187 10Q83 5 3 17Z" fill="currentColor" />
              </svg>
            </span>
          </em>
        </h1>
        <p>
          Practise previous year questions, take timed mock tests and learn from mentors who cleared
          your exam.
        </p>
        <div className="ed-actions" ref={ctaRef}>
          <PracticePicker />
          <button className="ed-button ed-outline" type="button" onClick={watch}>
            <IconPlayerPlayFilled size={16} aria-hidden /> Watch demo
          </button>
        </div>
      </div>
      <Walkthrough player={player} />
    </section>
  );
}
