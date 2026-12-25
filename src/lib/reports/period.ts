import { formatMonth, fromManila, moveMonth } from "../date";

/** A month such as "2026-12", or a whole year such as "2026". */
export type Period = string;

const looksRight = /^20\d\d(-(0[1-9]|1[0-2]))?$/;

/** Reads the period from the page's address. Anything wrong or still to come becomes this month. */
export const readPeriod = (typed: unknown, thisMonth: string): Period =>
  typeof typed === "string" && looksRight.test(typed) && typed <= thisMonth ? typed : thisMonth;

export const isYear = (period: Period) => period.length === 4;
export const yearOf = (period: Period) => Number(period.slice(0, 4));

/** From the first moment of the period to the first moment after it, in Manila. */
export function bounds(period: Period) {
  const [first, next] = isYear(period)
    ? [`${period}-01`, `${Number(period) + 1}-01`]
    : [period, moveMonth(period, 1)];
  return { starts: fromManila(`${first}-01T00:00`), ends: fromManila(`${next}-01T00:00`) };
}

/** "December 2026" or "2026" */
export const periodName = (period: Period) => (isYear(period) ? period : formatMonth(period));

/** A round number a bit above the highest one, for the line on top of the chart. */
export function roundTop(highest: number) {
  if (highest <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(highest));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((step) => step * size).find((top) => top >= highest)!;
}

const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const noDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const share = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : 0);
export const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Half a day matters in 3.5 days, but not in 128 days. */
const inDays = (days: number) => (days < 10 ? oneDecimal : noDecimals).format(days);
/** "Rented 3.5 of 24 days" */
export const rentedText = (out: number, days: number) =>
  days < 1 ? "In use for less than a day" : `Rented ${inDays(out)} of ${inDays(days)} days`;
