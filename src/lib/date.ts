const manila = "Asia/Manila";

const day = new Intl.DateTimeFormat("en-US", {
  timeZone: manila,
  month: "short",
  day: "numeric",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("en-US", { timeZone: manila, hour: "numeric", minute: "2-digit" });

/** "Dec 27, 2026", always in Manila time. */
export const formatDate = (date: Date) => day.format(date);

/** "8:00 AM" */
export const formatTime = (date: Date) => time.format(date).replace(/\s/g, " ");

/** "Dec 27, 2026, 8:00 AM" */
export const formatDateTime = (date: Date) => `${formatDate(date)}, ${formatTime(date)}`;

/** "9 hrs 42 min". Rounded up, so it never says 0 while there is time left. */
export function timeLeft(ms: number) {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  const [days, hours, rest] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  const parts = [
    days && `${days} ${days === 1 ? "day" : "days"}`,
    hours && `${hours} ${hours === 1 ? "hr" : "hrs"}`,
    !days && rest && `${rest} min`,
  ];
  return parts.filter(Boolean).join(" ") || "0 min";
}

// Clock times as text, such as "2026-12-27T08:00". Easy to put in a page's address,
// and sorting them as text also sorts them by time. The Philippines has no summer time.

export const fromManila = (clock: string) => new Date(`${clock}:00+08:00`);
export const toManila = (date: Date) => new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 16);

/** Moves a day such as "2026-12-27". */
export const addDays = (from: string, days: number) =>
  new Date(Date.parse(`${from}T00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

// Months as text, such as "2026-12".

const monthStart = (month: string) => new Date(`${month}-01T00:00Z`);
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** "December 2026" */
export const formatMonth = (month: string) => monthName.format(monthStart(month));

export function moveMonth(month: string, by: number) {
  const date = monthStart(month);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
}

/** Every day of a month, such as "2026-12-27". */
export function daysOf(month: string) {
  const days: string[] = [];
  for (let one = `${month}-01`; one.startsWith(month); one = addDays(one, 1)) days.push(one);
  return days;
}

export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** 0 is Sunday. */
export const weekday = (day: string) => new Date(`${day}T00:00Z`).getUTCDay();
