import { Link } from "@tanstack/react-router";
import {
  IconArrowRight as ArrowRight,
  IconBook2 as Book,
  IconCalendarEvent as CalendarEvent,
  IconCrown as Crown,
  IconListCheck as ListCheck,
  IconStack2 as Layers,
  IconTag as Tag,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { FESTIVAL_SALE, NCERT_LAUNCH, THEMES, festivalEndLabel, type FestivalSettings } from "@/lib/festival";
import { track } from "@/lib/analytics";
import { Sparkles } from "./festival-decor";
import { PineTree, Snowflake, SnowDrift, Sparkle } from "./christmas-art";
import { LaunchCountdown, addLaunchToCalendar, useLaunchCountdown } from "./launch-countdown";
import { useSalePlan } from "./sale-offer";

const EASE = [0.22, 1, 0.36, 1] as const;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "Pro from ₹149 ₹199 · 30 days", real numbers from the live plans (same source as checkout), on a light surface. */
export function ChristmasPriceLine({ className = "" }: { className?: string }) {
  const plan = useSalePlan();
  if (!plan) return null;
  const off = plan.listPrice !== undefined && plan.listPrice > plan.price;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Pro from</span>
      <span className="xm-num text-2xl font-extrabold">{rupees(plan.price)}</span>
      {off && <span className="text-base font-semibold line-through decoration-[#ef4444]/70 opacity-50">{rupees(plan.listPrice!)}</span>}
      <span className="text-xs opacity-60">for {plan.days} days</span>
    </p>
  );
}

/** The calendar-style "01 JAN" tile. */
export function LaunchDateTile({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`xm-date ${className}`}>
      <span className="xm-date-top" />
      <b className="xm-num block text-[1.9rem] font-extrabold leading-none">01</b>
      <span className="mt-0.5 block text-[11px] font-bold tracking-[0.18em]">JAN</span>
    </div>
  );
}

/** Hero artwork: the winter book stack (public/christmas/winter-books.webp) with the red launch ribbon on top. Decorative only. */
function LaunchScene() {
  return (
    <div aria-hidden="true" className="xm-scene relative mx-auto aspect-[1000/719] w-full max-w-[26rem] select-none lg:max-w-none">
      <Snowflake className="xm-float absolute left-[2%] top-[12%] h-8 w-8 text-sky-400/70" />
      <Snowflake className="xm-float absolute right-[0%] top-[44%] h-6 w-6 text-sky-400/60 [animation-delay:-3s]" />
      <Sparkle className="xm-twinkle absolute left-[6%] top-[58%] h-4 w-4" />
      <Sparkle className="xm-twinkle absolute left-[40%] top-[6%] h-3.5 w-3.5 [animation-delay:-1.2s]" />

      <img src="/christmas/winter-books.webp" alt="" width={1000} height={719} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-contain" />

      <div className="xm-ribbon absolute right-[2%] top-[3%] rotate-[-6deg] px-3.5 py-2 text-left">
        <span className="block text-[clamp(0.8rem,2.4vw,1rem)] font-semibold leading-tight">Launching</span>
        <span className="block text-[clamp(0.95rem,3vw,1.2rem)] font-extrabold leading-tight">{NCERT_LAUNCH.dateLabel}</span>
      </div>
    </div>
  );
}

/** The navy "Major Release" banner: date tile, what it is, and the live countdown (or a "Live now" button once launched). */
function LaunchBanner() {
  const { live } = useLaunchCountdown();
  return (
    <div className="xm-launch relative isolate overflow-hidden rounded-3xl text-white">
      <PineTree className="absolute bottom-0 left-1 hidden h-[4.5rem] w-12 sm:block" />
      <PineTree className="absolute bottom-0 left-9 hidden h-14 w-9 opacity-90 sm:block" />
      <PineTree className="absolute bottom-0 right-1 hidden h-[4.5rem] w-12 sm:block" />
      <SnowDrift className="absolute inset-x-0 bottom-0 -z-10 h-9 w-full opacity-95" />
      <div className="relative grid gap-5 px-5 pb-12 pt-6 sm:px-8 sm:pb-11 lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-8 lg:px-14">
        <div className="flex items-center gap-4 lg:contents">
          <LaunchDateTile />
          <div className="min-w-0 lg:col-start-2">
            <p className="text-[13px] font-semibold text-blue-100">Major Release</p>
            <h3 className="xm-display text-[1.65rem] font-extrabold leading-tight tracking-tight sm:text-3xl">NCERT Line by Line</h3>
            <p className="mt-1 max-w-md text-[13.5px] leading-snug text-blue-100/90 sm:text-sm">
              {NCERT_LAUNCH.questionCount} questions across every NCERT chapter. Chapter-wise, detailed, line-by-line coverage with practice and explanations.
            </p>
          </div>
        </div>
        <div className="border-white/20 lg:col-start-3 lg:border-l lg:pl-8">
          {live ? (
            <div className="text-center lg:text-left">
              <p className="text-sm font-semibold text-blue-100">It is here</p>
              <Link
                to={NCERT_LAUNCH.openPath}
                search={{ ncert: true }}
                onClick={() => track("festival_cta_click", { theme: "christmas", from: "launch_banner_live" })}
                className="xm-btn-light mt-2"
              >
                Open NCERT Line by Line
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              <p className="mb-2 text-center text-sm font-semibold text-blue-100 lg:text-left">Launching in</p>
              <LaunchCountdown tone="light" className="mx-auto max-w-xs lg:mx-0 lg:w-[19rem] lg:max-w-none" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const HIGHLIGHTS: { icon: typeof Layers; title: string; body: string }[] = [
  { icon: Layers, title: `${NCERT_LAUNCH.questionCount} questions`, body: "A full library of NCERT-based practice" },
  { icon: Book, title: "Every chapter", body: "Chapter-wise, nothing left out" },
  { icon: ListCheck, title: "Each and every topic", body: "Line by line, with explanations" },
  { icon: Crown, title: "Free for Pro", body: "Included at no extra cost for every Pro student" },
];

/**
 * The Christmas & New Year homepage sale: a white, blue-accented hero (offer + NCERT Line by Line launch artwork), a navy launch banner
 * with a countdown to 1 Jan 2027, and four highlights. Phone-first: one column that becomes two from the lg breakpoint.
 */
export function ChristmasSaleSection({ settings }: { settings: FestivalSettings }) {
  const t = THEMES.christmas;
  const pct = settings.discountPercent;
  const endLabel = festivalEndLabel(settings.endsAt);

  return (
    <section id="festival-sale" aria-labelledby="festival-sale-heading" className="xm-section relative isolate overflow-hidden">
      <Sparkles theme="christmas" count={9} />

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-12 sm:space-y-6 sm:px-6 sm:py-16 lg:py-20">
        <div className="xm-hero-card relative grid gap-8 overflow-hidden px-5 pb-8 pt-8 sm:px-9 sm:pt-10 lg:grid-cols-12 lg:items-center lg:gap-6 lg:px-12 lg:py-12">
          <div className="lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, ease: EASE }}
              className="xm-pill"
            >
              <PineTree className="h-4 w-3" /> {t.kicker}
            </motion.p>

            <h2 id="festival-sale-heading" className="xm-display mt-5 font-extrabold tracking-tight">
              <span className="sr-only">
                {t.label} sale: flat {pct}% off {FESTIVAL_SALE.productName}. NCERT Line by Line launches on {NCERT_LAUNCH.dateLabel}.
              </span>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.7, ease: EASE }}
                className="block text-[clamp(2.15rem,7.4vw,3.7rem)] leading-[1.04]"
              >
                <span className="block">Year-End Sale is Live.</span>
                <span className="xm-blue-text block">Bigger Learning. A New Beginning.</span>
              </motion.span>
            </h2>

            <p className="mt-5 max-w-xl text-base leading-relaxed opacity-80 sm:text-lg">
              Get exclusive access to Edurack Pro and be the first to experience <b className="font-bold opacity-100">NCERT Line by Line</b>, launching on{" "}
              <b className="font-bold opacity-100">{NCERT_LAUNCH.dateLabel}</b>.
            </p>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed">
              <b className="xm-blue-text font-extrabold">Flat {pct}% off</b> every {FESTIVAL_SALE.productName} plan, and NCERT Line by Line is completely free for Pro students.
            </p>

            <ChristmasPriceLine className="mt-3" />

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link to={FESTIVAL_SALE.ctaPath} onClick={() => track("festival_cta_click", { theme: "christmas", from: "landing_section" })} className="xm-btn-primary">
                <Tag className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                Explore Sale
              </Link>
              <button
                type="button"
                onClick={() => {
                  track("festival_notify_click", { theme: "christmas", from: "landing_section" });
                  addLaunchToCalendar();
                }}
                className="xm-btn-outline"
              >
                <CalendarEvent className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                Notify Me for Launch
              </button>
            </div>
            <p className="mt-4 text-xs opacity-55">Sale price applied automatically at checkout · valid till {endLabel} IST</p>
          </div>

          <div className="lg:col-span-5">
            <LaunchScene />
          </div>
        </div>

        <LaunchBanner />

        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {HIGHLIGHTS.map(({ icon: Icon, title, body }, i) => (
            <motion.li
              key={title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-30px" }}
              transition={{ duration: 0.55, delay: i * 0.06, ease: EASE }}
              className="xm-card flex flex-col p-4 sm:p-5"
            >
              <span className="xm-icon mb-3 grid h-10 w-10 place-items-center rounded-full">
                <Icon className="h-5 w-5" stroke={1.8} aria-hidden="true" />
              </span>
              <b className="text-[15px] font-bold leading-tight">{title}</b>
              <span className="mt-1 text-xs leading-snug opacity-65 sm:text-[13px]">{body}</span>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
