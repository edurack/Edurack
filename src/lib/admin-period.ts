// Business days follow the Indian calendar, including when the host runs in UTC.
const offset = 330 * 60_000;
const day = 86_400_000;
export const istDay = (date: Date) => new Date(date.getTime() + offset).toISOString().slice(0, 10);
export function salesWindow(now: Date) {
  const today = istDay(now);
  const midnight = new Date(today + "T00:00:00+05:30").getTime();
  const start = new Date(midnight - 29 * day);
  const monthStart = new Date(today.slice(0, 7) + "-01T00:00:00+05:30");
  const days = Array.from({ length: 30 }, (_, i) => istDay(new Date(start.getTime() + i * day)));
  return { start, monthStart, days };
}

export type SalesDay = { date: string; gross: number; purchases: number };
export function fillDays(days: string[], rows: SalesDay[]) {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return days.map((date) => byDate.get(date) ?? { date, gross: 0, purchases: 0 });
}
