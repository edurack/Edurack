import { useEffect, useState } from "react";
import { NCERT_LAUNCH, splitCountdown, type Countdown } from "@/lib/festival";
import { SITE_URL } from "@/lib/seo";

/**
 * Time left until NCERT Line by Line launches (1 Jan 2027, India time). `left` is null until mounted, so the server HTML and the first
 * client paint match; `live` flips to true by itself the second the launch passes, even on an open tab.
 */
export function useLaunchCountdown(): { left: Countdown | null; live: boolean } {
  const [state, setState] = useState<{ left: Countdown | null; live: boolean }>({ left: null, live: false });
  useEffect(() => {
    let id: number | undefined;
    const tick = () => {
      const ms = NCERT_LAUNCH.at - Date.now();
      setState({ left: splitCountdown(ms), live: ms <= 0 });
      if (ms <= 0 && id !== undefined) window.clearInterval(id);
      return ms > 0;
    };
    if (tick()) id = window.setInterval(tick, 1000);
    return () => { if (id !== undefined) window.clearInterval(id); };
  }, []);
  return state;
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
    "DESCRIPTION:Start practising NCERT questions by chapter and topic.",
    `URL:${SITE_URL}${NCERT_LAUNCH.landingPath}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Check NCERT Line by Line availability on Edurack",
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
