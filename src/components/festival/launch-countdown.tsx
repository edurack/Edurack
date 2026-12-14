import { useEffect, useState } from "react";
import { NCERT_LAUNCH, splitCountdown, type Countdown } from "@/lib/festival";
import { SITE_URL } from "@/lib/seo";

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Time left until NCERT Line by Line launches (1 Jan 2027, India time). `left` is null until mounted, so the server HTML and the first
 * client paint match; `live` flips to true by itself the second the launch passes, even on an open tab.
 */
export function useLaunchCountdown(): { left: Countdown | null; live: boolean } {
  const [state, setState] = useState<{ left: Countdown | null; live: boolean }>({ left: null, live: false });
  useEffect(() => {
    const tick = () => {
      const ms = NCERT_LAUNCH.at - Date.now();
      setState({ left: splitCountdown(ms), live: ms <= 0 });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return state;
}

/** Four tiles: Days · Hours · Mins · Secs until the launch. `tone="dark"` is for the navy launch banner, `"light"` for white cards. */
export function LaunchCountdown({ tone = "light", compact = false, className = "" }: { tone?: "light" | "dark"; compact?: boolean; className?: string }) {
  const { left } = useLaunchCountdown();
  const cells: [string, string][] = [
    [left ? pad2(left.d) : "––", "Days"],
    [left ? pad2(left.h) : "––", "Hours"],
    [left ? pad2(left.m) : "––", "Mins"],
    [left ? pad2(left.s) : "––", "Secs"],
  ];
  return (
    <div role="timer" aria-label={`Time left until NCERT Line by Line launches on ${NCERT_LAUNCH.dateLabel}`} className={`grid grid-cols-4 gap-2 ${className}`}>
      {cells.map(([v, label]) => (
        <div key={label} className={`xm-tile-box xm-tile-${tone} text-center ${compact ? "px-1 py-2" : "px-1 py-2.5 sm:py-3"}`}>
          <div className={`xm-num font-extrabold tabular-nums leading-none ${compact ? "text-xl" : "text-2xl sm:text-[1.7rem]"}`}>{v}</div>
          <div className="mt-1 text-[10px] font-medium opacity-70">{label}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * "Notify me for launch": downloads a calendar event for launch day (all-day, with a reminder at 8 AM), which opens in Google Calendar,
 * Apple Calendar or Outlook. Nothing is stored on our side; the reminder lives in the student's own calendar.
 */
export function addLaunchToCalendar(): void {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Edurack//NCERT Line by Line//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:ncert-line-by-line-launch-2027@edurack.in",
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    "DTSTART;VALUE=DATE:20270101",
    "DTEND;VALUE=DATE:20270102",
    "SUMMARY:NCERT Line by Line launches on Edurack",
    `DESCRIPTION:${NCERT_LAUNCH.questionCount} questions across every NCERT chapter\\, covering each and every topic. Open it on Edurack: ${SITE_URL}${NCERT_LAUNCH.openPath}`,
    `URL:${SITE_URL}${NCERT_LAUNCH.openPath}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:NCERT Line by Line is live on Edurack",
    "TRIGGER:PT8H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ncert-line-by-line-launch.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
