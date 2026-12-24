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

// Clock times as text, such as "2026-12-27T08:00". Easy to put in a page's address,
// and sorting them as text also sorts them by time. The Philippines has no summer time.

export const fromManila = (clock: string) => new Date(`${clock}:00+08:00`);
export const toManila = (date: Date) => new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 16);

/** Moves a day such as "2026-12-27". */
export const addDays = (from: string, days: number) =>
  new Date(Date.parse(`${from}T00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
