import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import {
  IconArrowRight,
  IconCalendarPlus,
  IconSparkles,
  IconTicket,
  IconX,
} from "@tabler/icons-react";
import {
  FESTIVAL_SALE,
  NCERT_LAUNCH,
  THEMES,
  festivalPrice,
  festivalEndLabel,
  type FestivalSettings,
} from "@/lib/festival";
import { track } from "@/lib/analytics";
import { useSalePlan } from "./sale-offer";
import { useFestivalCountdown, pad2 } from "./use-countdown";
import { addLaunchToCalendar, useLaunchCountdown } from "./launch-countdown";

const campaign = THEMES.christmas;
const theme = "christmas"; // stable identifier for saved campaigns and analytics
const currency = (amount: number) => "₹" + amount.toLocaleString("en-IN");

function SaleClock() {
  const time = useFestivalCountdown();
  return (
    <div className="ye-clock" role="timer" aria-label="Sale ends in" aria-live="off">
      {(["d", "h", "m", "s"] as const).map((unit, i) => (
        <span key={unit}>
          <b>{time ? pad2(time[unit]) : "––"}</b>
          {["Days", "Hours", "Min", "Sec"][i]}
        </span>
      ))}
    </div>
  );
}

// The same offer ticket in the landing page, the dialog and the admin preview.
export function SaleTicket({
  percent,
  end,
  preview = false,
}: {
  percent: number | string;
  end: string;
  preview?: boolean;
}) {
  return (
    <div className="ye-ticket">
      <div className="ye-stub">
        <IconTicket size={20} aria-hidden /> Edurack Pro <span aria-hidden />
      </div>
      <div className="ye-discount">
        <b>{percent}%</b> <em>off</em>
      </div>
      <div className="ye-perf" />
      <p>
        {preview ? "Preview · " : ""}Ends {end} IST
      </p>
    </div>
  );
}

function OfferDetails({ settings, close }: { settings: FestivalSettings; close?: () => void }) {
  const plan = useSalePlan();
  const { live } = useLaunchCountdown();
  const [added, setAdded] = useState(false);
  const from = close ? "popup" : "landing_section";
  return (
    <>
      <p className="ye-copy">
        Save <strong>{settings.discountPercent}% on every Edurack Pro plan.</strong> Your discount
        applies automatically at checkout.
      </p>
      {plan &&
      plan.listPrice &&
      plan.listPrice > plan.price &&
      festivalPrice(plan.listPrice, settings) === plan.price ? (
        <p className="ye-price">
          From <strong>{currency(plan.price)}</strong> <s>{currency(plan.listPrice)}</s> for{" "}
          {plan.days} days
        </p>
      ) : null}
      <Link
        className="ye-cta"
        to={FESTIVAL_SALE.ctaPath}
        onClick={() => {
          track("festival_cta_click", { theme, from });
          close?.();
        }}
      >
        View Pro plans <IconArrowRight size={19} aria-hidden />
      </Link>
      <div className="ye-launch">
        <Link to={NCERT_LAUNCH.landingPath} onClick={close}>
          NCERT Line by Line{!live ? " · " + NCERT_LAUNCH.dateLabel : ""}
        </Link>
        {!live && (
          <button
            type="button"
            onClick={() => {
              track("festival_notify_click", { theme, from });
              addLaunchToCalendar();
              setAdded(true);
            }}
          >
            <IconCalendarPlus size={17} aria-hidden />
            {added ? "Reminder downloaded" : "Add reminder"}
          </button>
        )}
      </div>
    </>
  );
}
function SaleTitle() {
  return (
    <>
      YEAR END <em>Sale</em>
    </>
  );
}

export function YearEndSection({ settings }: { settings: FestivalSettings }) {
  return (
    <section id="festival-sale" aria-labelledby="festival-sale-heading" className="ye-section">
      <div className="ye-stage">
        <div className="ye-details">
          <div className="ye-kicker">
            <IconSparkles size={17} aria-hidden />
            Edurack Pro
          </div>
          <h2 className="ye-title" id="festival-sale-heading">
            <SaleTitle />
          </h2>
          <OfferDetails settings={settings} />
        </div>
        <div className="ye-offer">
          <SaleTicket percent={settings.discountPercent} end={festivalEndLabel(settings.endsAt)} />
          <SaleClock />
        </div>
      </div>
    </section>
  );
}

// On a phone the sheet opens on request. A tablet/laptop may also show it once,
// only when it won't obscure a playing video, form or another dialog.
export function YearEndPromo({
  settings,
  automatic,
}: {
  settings: FestivalSettings;
  automatic: boolean;
}) {
  const [open, setOpen] = useState(false);
  function show() {
    setOpen(true);
    track("festival_popup_view", { theme });
    try {
      sessionStorage.setItem(campaign.popupStorageKey, "1");
    } catch {
      /* storage may be disabled */
    }
  }
  useEffect(() => {
    if (!automatic || open) return;
    const desktop = window.matchMedia("(min-width: 1024px) and (pointer:fine)");
    if (!desktop.matches) return;
    try {
      if (sessionStorage.getItem(campaign.popupStorageKey)) return;
    } catch {
      return;
    }
    const id = window.setTimeout(() => {
      if (
        !desktop.matches ||
        document.hidden ||
        document.querySelector('[role="dialog"],input:focus,textarea:focus,select:focus') ||
        Array.from(document.querySelectorAll("video")).some((v) => !v.paused)
      )
        return;
      show();
    }, FESTIVAL_SALE.popupDelayMs);
    return () => clearTimeout(id);
  }, [automatic, open]);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? show() : setOpen(false))}>
      <aside className="ye-ticker" aria-label={campaign.label}>
        <Dialog.Trigger className="ye-trigger">
          <IconSparkles size={17} aria-hidden />
          {campaign.label}
          <span>
            {settings.discountPercent}% off <span>Edurack </span>Pro
          </span>
        </Dialog.Trigger>
        <Link
          to="/pro"
          onClick={() => track("festival_cta_click", { theme, from: "ticker" })}
          aria-label="View Pro plans"
        >
          Plans <IconArrowRight size={15} aria-hidden />
        </Link>
      </aside>
      <Dialog.Portal>
        <Dialog.Overlay className="ye-overlay" />
        <Dialog.Content className="ye-sheet">
          <Dialog.Close aria-label="Close offer" className="ye-close">
            <IconX size={21} />
          </Dialog.Close>
          <Dialog.Title className="ye-title">
            <SaleTitle />
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Edurack Pro pricing and sale end time
          </Dialog.Description>
          <SaleTicket percent={settings.discountPercent} end={festivalEndLabel(settings.endsAt)} />
          <OfferDetails settings={settings} close={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
