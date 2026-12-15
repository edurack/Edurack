// The Christmas & New Year popup: a dark card with aurora light, chrome "NCERT Line by Line" type and the launch countdown.
// Opened and remembered by <FestivalPopup /> (festival-popup.tsx), which hands over `open`, `close` and the live settings.
// Phones get a bottom sheet; from the sm breakpoint it is a centred card.
import { Link } from "@tanstack/react-router";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { IconX as X, IconTag as Tag, IconCalendarEvent as CalendarEvent } from "@tabler/icons-react";
import { FESTIVAL_SALE, NCERT_LAUNCH, THEMES, festivalEndLabel, type FestivalSettings } from "@/lib/festival";
import { track } from "@/lib/analytics";
import { Asterisk, IconFlake } from "./winter-art";
import { LaunchCountdown, addLaunchToCalendar } from "./launch-countdown";
import { WinterPriceLine } from "./winter-section";
import "@fontsource/bricolage-grotesque/300.css";
import "@fontsource/bricolage-grotesque/800.css";

export function WinterPopup({ open, close, settings }: { open: boolean; close: () => void; settings: FestivalSettings }) {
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
          <div aria-hidden="true" className="xm-grid" />
          <div aria-hidden="true" className="xm-aurora xm-aurora-a !left-[-30%] !top-[-10%] !h-[18rem] !w-[26rem]" />
          <div aria-hidden="true" className="xm-aurora xm-aurora-b !right-[-30%] !top-[10%] !h-[18rem] !w-[24rem]" />
          <div aria-hidden="true" className="xm-grain" />
          <IconFlake className="pointer-events-none absolute left-5 top-5 h-6 w-6 text-white/55" />
          <Asterisk className="pointer-events-none absolute left-[46%] top-[4.2rem] h-3 w-3 text-[#2f6bff]" />
          <DialogPrimitive.Close
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/5 text-white/80 backdrop-blur transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4d86ff]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DialogPrimitive.Close>

          <div className="relative px-5 pb-6 pt-14 text-center sm:px-8">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.22em] text-white/55">{t.kicker}</p>

            <DialogPrimitive.Title className="m-0 mt-3 font-normal">
              <span className="sr-only">
                {t.label} sale: flat {pct}% off {FESTIVAL_SALE.productName}. NCERT Line by Line launches on {NCERT_LAUNCH.dateLabel}.
              </span>
              <span aria-hidden="true" className="block">
                <span className="xm-light xm-chrome-soft block text-[1.35rem]">Year-End Sale is live</span>
                <span className="xm-mega xm-chrome -mt-1 block text-[clamp(4rem,19vw,5.6rem)] leading-[0.86] tracking-[-0.055em]">NCERT</span>
                <span className="xm-light xm-chrome-soft block text-[1.9rem] leading-tight">Line by Line</span>
              </span>
            </DialogPrimitive.Title>

            <DialogPrimitive.Description className="mx-auto mt-3 max-w-[22rem] text-[14px] leading-relaxed text-white/65">
              {NCERT_LAUNCH.questionCount} questions over every chapter, launching {NCERT_LAUNCH.dateLabel}. Free for Pro students, and Pro is {pct}% off right now.
            </DialogPrimitive.Description>

            <LaunchCountdown size="sm" className="mt-5" />
            <WinterPriceLine className="mt-4 justify-center" />

            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                to={FESTIVAL_SALE.ctaPath}
                onClick={() => {
                  track("festival_cta_click", { theme: "christmas", from: "popup" });
                  close();
                }}
                className="xm-btn-glow w-full"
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
                className="xm-btn-glass w-full"
              >
                <CalendarEvent className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                Notify Me for Launch
              </button>
              <Link to={NCERT_LAUNCH.landingPath} onClick={close} className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-white/85 underline underline-offset-4">
                Explore NCERT Line by Line
              </Link>
              <button type="button" onClick={close} className="min-h-11 px-4 text-sm font-medium text-white/50 transition hover:text-white/90">
                Maybe later
              </button>
            </div>
            <p className="text-[11px] text-white/40">Applied automatically at checkout · till {festivalEndLabel(settings.endsAt)} IST</p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
