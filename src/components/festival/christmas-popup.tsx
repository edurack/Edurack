// The Christmas & New Year popup: white card, blue accents, a teaser for NCERT Line by Line and a launch countdown.
// Opened and remembered by <FestivalPopup /> (festival-popup.tsx), which hands over `open`, `close` and the live settings.
// Phones get a bottom sheet; from the sm breakpoint it is a centred card.
import { Link } from "@tanstack/react-router";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { IconX as X, IconTag as Tag, IconCalendarEvent as CalendarEvent } from "@tabler/icons-react";
import { FESTIVAL_SALE, NCERT_LAUNCH, THEMES, festivalEndLabel, type FestivalSettings } from "@/lib/festival";
import { track } from "@/lib/analytics";
import { PineTree, SnowDrift, Snowflake } from "./christmas-art";
import { LaunchCountdown, addLaunchToCalendar } from "./launch-countdown";
import { ChristmasPriceLine, LaunchDateTile } from "./christmas-section";

export function ChristmasPopup({ open, close, settings }: { open: boolean; close: () => void; settings: FestivalSettings }) {
  const t = THEMES.christmas;
  const pct = settings.discountPercent;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="xm-overlay fixed inset-0 z-[90]" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => {
            // keep focus inside the dialog but off the close button, so it doesn't open with a focus ring on the ✕
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="xm-popup fixed inset-x-0 bottom-0 z-[91] mx-auto max-h-[94dvh] w-full max-w-[30rem] overflow-y-auto overscroll-contain rounded-t-[1.75rem] focus:outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:mx-0 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem]"
        >
          <Snowflake className="pointer-events-none absolute left-4 top-4 h-6 w-6 text-sky-400/60" />
          <Snowflake className="pointer-events-none absolute left-[42%] top-8 h-4 w-4 text-sky-300/70" />
          <DialogPrimitive.Close
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full border border-[#e6ebf5] bg-white/90 text-[#3b4a6b] transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1e6bff]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DialogPrimitive.Close>

          <div className="relative px-5 pb-6 pt-12 text-center sm:px-8 sm:pt-12">
            <p className="xm-pill mx-auto">
              <PineTree className="h-4 w-3" /> {t.kicker}
            </p>

            <DialogPrimitive.Title className="xm-display m-0 mt-4 text-[clamp(1.9rem,8vw,2.5rem)] font-extrabold leading-[1.05] tracking-tight">
              <span className="sr-only">
                {t.label} sale: flat {pct}% off {FESTIVAL_SALE.productName}. NCERT Line by Line launches on {NCERT_LAUNCH.dateLabel}.
              </span>
              <span aria-hidden="true">
                <span className="block">Year-End Sale is Live.</span>
                <span className="xm-blue-text block">Flat {pct}% off Pro.</span>
              </span>
            </DialogPrimitive.Title>

            <DialogPrimitive.Description className="mx-auto mt-3 max-w-[22rem] text-[15px] leading-relaxed opacity-80">
              Bigger learning, a new beginning. Every {FESTIVAL_SALE.productName} plan is {pct}% off, and NCERT Line by Line is completely free for Pro students.
            </DialogPrimitive.Description>

            <ChristmasPriceLine className="mt-3 justify-center" />

            <div className="xm-launch relative mt-5 overflow-hidden rounded-2xl px-4 pb-9 pt-4 text-left text-white">
              <SnowDrift className="absolute inset-x-0 bottom-0 h-7 w-full" />
              <div className="relative flex items-center gap-3">
                <LaunchDateTile className="xm-date-sm" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-100">Major Release · {NCERT_LAUNCH.dateLabel}</p>
                  <p className="xm-display text-lg font-extrabold leading-tight">NCERT Line by Line</p>
                  <p className="text-xs leading-snug text-blue-100/90">{NCERT_LAUNCH.questionCount} questions over every NCERT chapter</p>
                </div>
              </div>
              <p className="relative mb-1.5 mt-3 text-xs font-semibold text-blue-100">Launching in</p>
              <LaunchCountdown tone="light" compact className="relative" />
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                to={FESTIVAL_SALE.ctaPath}
                onClick={() => {
                  track("festival_cta_click", { theme: "christmas", from: "popup" });
                  close();
                }}
                className="xm-btn-primary w-full"
              >
                <Tag className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                Explore Sale
              </Link>
              <button
                type="button"
                onClick={() => {
                  track("festival_notify_click", { theme: "christmas", from: "popup" });
                  addLaunchToCalendar();
                }}
                className="xm-btn-outline w-full"
              >
                <CalendarEvent className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                Notify Me for Launch
              </button>
              <button type="button" onClick={close} className="min-h-11 px-4 text-sm font-medium opacity-60 transition hover:opacity-100">
                Maybe later
              </button>
            </div>
            <p className="text-[11px] opacity-50">Applied automatically at checkout · till {festivalEndLabel(settings.endsAt)} IST</p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
