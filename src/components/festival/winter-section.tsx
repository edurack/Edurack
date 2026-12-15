import { Link } from "@tanstack/react-router";
import { IconArrowRight as ArrowRight, IconCalendarEvent as CalendarEvent, IconTag as Tag } from "@tabler/icons-react";
import { motion } from "motion/react";
import { FESTIVAL_SALE, NCERT_LAUNCH, THEMES, festivalEndLabel, type FestivalSettings } from "@/lib/festival";
import { track } from "@/lib/analytics";
import { Asterisk, BaubleCap, IconBell, IconFlake, IconGift, IconSpark, IconStocking } from "./winter-art";
import { LaunchCountdown, addLaunchToCalendar, useLaunchCountdown } from "./launch-countdown";
import { useSalePlan } from "./sale-offer";
import "@fontsource/bricolage-grotesque/300.css";
import "@fontsource/bricolage-grotesque/800.css";

const EASE = [0.22, 1, 0.36, 1] as const;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "Pro from ₹149 ₹199 · 30 days": the real numbers from the live plans (same source as checkout). */
export function WinterPriceLine({ className = "" }: { className?: string }) {
  const plan = useSalePlan();
  if (!plan) return null;
  const off = plan.listPrice !== undefined && plan.listPrice > plan.price;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">Pro from</span>
      <span className="xm-mega text-2xl text-white">{rupees(plan.price)}</span>
      {off && <span className="text-sm text-white/40 line-through">{rupees(plan.listPrice!)}</span>}
      <span className="text-xs text-white/50">for {plan.days} days</span>
    </p>
  );
}

/** Thin outline icons drifting around the stage (the near-text ones hide on phones so nothing crowds the headline). */
function Floaters() {
  const items: { Icon: typeof IconBell; cls: string; delay: string }[] = [
    { Icon: IconBell, cls: "right-[10%] top-[15%] hidden h-7 w-7 sm:block", delay: "0s" },
    { Icon: IconSpark, cls: "left-[22%] top-[19%] hidden h-5 w-5 md:block", delay: "-2s" },
    { Icon: IconGift, cls: "left-[7%] top-[47%] h-8 w-8 sm:h-9 sm:w-9", delay: "-4s" },
    { Icon: IconStocking, cls: "right-[12%] top-[45%] h-7 w-7", delay: "-1s" },
    { Icon: IconFlake, cls: "right-[5%] top-[57%] h-12 w-12 sm:h-16 sm:w-16", delay: "-3s" },
    { Icon: IconBell, cls: "left-[9%] top-[71%] hidden h-8 w-8 sm:block", delay: "-5s" },
  ];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      {items.map(({ Icon, cls, delay }, i) => (
        <Icon key={i} className={`xm-bob absolute text-white/60 ${cls}`} />
      ))}
      <Asterisk className="xm-bob absolute right-[27%] top-[79%] h-6 w-6 text-[#2f6bff] [animation-delay:-2.5s]" />
      <Asterisk className="xm-bob absolute left-[6%] top-[27%] hidden h-3 w-3 text-white/70 sm:block [animation-delay:-1.5s]" />
    </div>
  );
}

/** The glowing bauble with the live countdown inside it (or a "Live now" state once the launch has passed). */
function BaubleStage() {
  const { live } = useLaunchCountdown();
  return (
    <div className="xm-orb-stage">
      <div aria-hidden="true" className="xm-orb-glow" />
      <div aria-hidden="true" className="xm-rings" />
      <div className="xm-orb-wrap">
      <div aria-hidden="true" className="xm-orb" />
      <BaubleCap className="xm-cap" />
      <div className="xm-orb-content">
        {live ? (
          <div className="text-center">
            <p className="xm-eyebrow">It is here</p>
            <p className="xm-mega xm-chrome text-[clamp(2.2rem,8vw,4.2rem)] leading-none">Launch day</p>
            <Link to={NCERT_LAUNCH.landingPath} onClick={() => track("festival_cta_click", { theme: "christmas", from: "orb_live" })} className="xm-btn-glow mt-4">
              Open NCERT Line by Line <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            <p className="xm-eyebrow">NCERT Line by Line launches in</p>
            <LaunchCountdown />
          </>
        )}
        <p className="xm-when">
          <CalendarEvent className="h-4 w-4" aria-hidden="true" />
          <b>01 Jan</b>
          <span>12:00 AM IST</span>
          <span className="hidden sm:inline">Friday</span>
        </p>
      </div>
      </div>
    </div>
  );
}

/**
 * The Christmas & New Year homepage sale as a dark stage: grid + aurora light, a chrome "NCERT / Line by Line" headline, a glowing
 * bauble that holds the launch countdown, outline icons, and quiet editorial captions. Phone-first; centred, one column.
 */
export function WinterSaleSection({ settings }: { settings: FestivalSettings }) {
  const t = THEMES.christmas;
  const pct = settings.discountPercent;
  const endLabel = festivalEndLabel(settings.endsAt);

  return (
    <section id="festival-sale" aria-labelledby="festival-sale-heading" className="xm-stage">
      <div aria-hidden="true" className="xm-grid" />
      <div aria-hidden="true" className="xm-aurora xm-aurora-a" />
      <div aria-hidden="true" className="xm-aurora xm-aurora-b" />
      <div aria-hidden="true" className="xm-aurora xm-aurora-c" />
      <div aria-hidden="true" className="xm-grain" />
      <Floaters />
      <p aria-hidden="true" className="xm-vertical hidden lg:block">Every line. Every topic. Every chapter.</p>

      <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-7 sm:px-8 sm:pb-20 lg:pb-24">
        <div className="flex items-center justify-between text-[10.5px] font-medium uppercase tracking-[0.2em] text-white/55 sm:text-xs">
          <span className="inline-flex items-center gap-2">
            <span className="xm-dot shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Christmas &amp; New Year</span>
            <span className="hidden sm:inline">{t.kicker}</span>
          </span>
          <span className="whitespace-nowrap text-right">Ends {endLabel.split(",")[0]}</span>
        </div>

        <div className="mt-12 text-center sm:mt-16 lg:mt-20">
          <h2 id="festival-sale-heading" className="m-0 font-normal">
            <span className="sr-only">
              {t.label} sale: flat {pct}% off {FESTIVAL_SALE.productName}. NCERT Line by Line launches on {NCERT_LAUNCH.dateLabel}.
            </span>
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.9, ease: EASE }}
              className="block"
            >
              <span className="xm-light xm-chrome-soft block text-[clamp(1.5rem,5.2vw,3.2rem)]">Year-End Sale is live</span>
              <span className="xm-mega xm-chrome -mt-1 block text-[clamp(4.4rem,24vw,17rem)] leading-[0.84] tracking-[-0.055em] sm:-mt-3">NCERT</span>
              <span className="xm-light xm-chrome-soft relative -mt-1 inline-block text-[clamp(1.9rem,7.4vw,4.8rem)] leading-none sm:-mt-2">
                Line by Line
                <Asterisk className="absolute -left-[0.55em] top-[0.05em] h-[0.3em] w-[0.3em] text-white/80" />
              </span>
            </motion.span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/60 sm:text-base">
            {NCERT_LAUNCH.questionCount} questions over every NCERT chapter, covering each and every topic. Launching{" "}
            <b className="font-semibold text-white">{NCERT_LAUNCH.dateLabel}</b>.
          </p>
        </div>

        <div className="mt-9 sm:mt-12">
          <BaubleStage />
        </div>

        <div className="relative z-10 -mt-3 flex flex-col items-center justify-center gap-3 sm:-mt-6 sm:flex-row">
          <Link to={FESTIVAL_SALE.ctaPath} onClick={() => track("festival_cta_click", { theme: "christmas", from: "landing_section" })} className="xm-btn-glow w-full sm:w-auto">
            <Tag className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
            Explore Sale
          </Link>
          <button
            type="button"
            onClick={() => {
              track("festival_notify_click", { theme: "christmas", from: "landing_section" });
              addLaunchToCalendar();
            }}
            className="xm-btn-glass w-full sm:w-auto"
          >
            <CalendarEvent className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
            Notify Me for Launch
          </button>
        </div>

        <div className="relative z-10 mt-6 text-center">
          <Link to={NCERT_LAUNCH.landingPath} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white/85 underline decoration-white/40 underline-offset-4 hover:text-white">
            Explore NCERT Line by Line <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-14 grid gap-10 text-center sm:mt-20 lg:grid-cols-3 lg:items-end lg:gap-8 lg:text-left">
          <div className="order-2 lg:order-1">
            <p className="xm-cap-label">Keywords</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">
              Chapter-wise • Topic-wise • Line by line • {NCERT_LAUNCH.questionCount} questions • Practice • Explanations
            </p>
          </div>
          <div className="order-1 lg:order-2 lg:text-center">
            <p className="xm-mega xm-chrome text-[clamp(3rem,10vw,5.4rem)] leading-none tracking-[-0.04em]">{pct}% off</p>
            <p className="mt-2 text-sm text-white/65">
              {FESTIVAL_SALE.productName} · NCERT Line by Line is free for Pro students
            </p>
            <WinterPriceLine className="mt-2 justify-center" />
          </div>
          <div className="order-3 lg:text-right">
            <p className="xm-cap-label">NCERT Line by Line (noun)</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">
              Every NCERT chapter and topic, one line at a time. The quiet confidence of having practised all of it.
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-[11.5px] text-white/45 sm:flex-row">
          <span className="font-medium text-white/70">
            Practice. <span className="text-[#4d86ff]">Revise.</span> Repeat.
          </span>
          <span>Sale price applied automatically at checkout · valid till {endLabel} IST</span>
        </div>
      </div>
    </section>
  );
}
