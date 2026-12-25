import { addDays, fromManila, toManila } from "../date";

/** What the renter chose. The times are Manila clock times, such as "2026-12-27T08:00". */
export type Trip = {
  pickup: string;
  back: string;
  drive: "self_drive" | "with_driver";
  scope: "in_town" | "out_of_town";
};

/** Only when. Also used for blocked dates. */
export type Dates = Pick<Trip, "pickup" | "back">;

export const drives = { self_drive: "Self-drive", with_driver: "With driver" } as const;
export const scopes = { in_town: "In town", out_of_town: "Out of town" } as const;

// The database has the same limits.
export const maxDays = 90;
const maxDaysAhead = 365;
const minHoursAhead = 2;

const hour = 3_600_000;
const span = (trip: Dates) => +fromManila(trip.back) - +fromManila(trip.pickup);

/** Every started 24 hours is one day. */
export const tripDays = (trip: Dates) => Math.ceil(span(trip) / (24 * hour));

export const lastDay = (now: Date) => addDays(toManila(now).slice(0, 10), maxDaysAhead);

/** Too close to pickup to book here. The renter has to message the shop. */
export const isTooSoon = (trip: Trip, now: Date) => +fromManila(trip.pickup) < +now + minHoursAhead * hour;

export function datesProblem(trip: Dates, now: Date) {
  if (trip.pickup < toManila(now)) return "This time has passed. Choose a later one.";
  if (trip.back <= trip.pickup) return "The last day must be after the first.";
  if (tripDays(trip) > maxDays) return `Choose ${maxDays} days or less.`;
  if (+fromManila(trip.pickup) > +now + maxDaysAhead * 24 * hour) return "Choose a start within a year from now.";
}

export const isClock = (value: string | null): value is string =>
  !!value && /^\d{4}-\d\d-\d\dT\d\d:[03]0$/.test(value) && toManila(fromManila(value)) === value;
const isKey = <T extends string>(options: Record<T, string>, value: string | null): value is T =>
  value !== null && Object.hasOwn(options, value);

type Params = Pick<URLSearchParams, "get">;

/** Reads the trip, or null when the dates are wrong or in the past. */
export function parseTrip(params: Params, now: Date): Trip | null {
  const [pickup, back, drive, scope] = ["pickup", "return", "drive", "trip"].map((key) => params.get(key));
  if (!isClock(pickup) || !isClock(back) || datesProblem({ pickup, back }, now)) return null;
  return {
    pickup,
    back,
    drive: isKey(drives, drive) ? drive : "self_drive",
    scope: isKey(scopes, scope) ? scope : "in_town",
  };
}

/** Without good dates in the page's address: tomorrow at 8 AM, for one day. */
export function readTrip(params: Params, now: Date): Trip {
  const tomorrow = addDays(toManila(now).slice(0, 10), 1);
  return (
    parseTrip(params, now) ?? {
      pickup: `${tomorrow}T08:00`,
      back: `${addDays(tomorrow, 1)}T08:00`,
      drive: "self_drive",
      scope: "in_town",
    }
  );
}

/** The trip for a page's address. */
export const tripQuery = (trip: Trip) =>
  `pickup=${trip.pickup}&return=${trip.back}&drive=${trip.drive}&trip=${trip.scope}`;

// Is the car free? ---------------------------------------------------------------

export type Busy = { from: string; until: string };

/** When the car is free again, or undefined when it's free for the whole trip. */
export const busyUntil = (busy: Busy[], trip: Dates) =>
  busy.findLast((time) => time.from < trip.back && time.until > trip.pickup)?.until;

/** What stands in the way of reserving, if anything. */
export function carState(car: { in_maintenance: boolean; busy: Busy[] }, trip: Trip, now: Date) {
  if (car.in_maintenance) return "maintenance";
  if (busyUntil(car.busy, trip)) return "busy";
  return isTooSoon(trip, now) ? "too_soon" : "free";
}

/** The car is taken from midnight to midnight. */
export const isFullDay = (busy: Busy[], day: string) =>
  busy.some((time) => time.from <= `${day}T00:00` && time.until >= `${addDays(day, 1)}T00:00`);

// Price --------------------------------------------------------------------------

type Rates = {
  self_drive_rate: number | null;
  with_driver_rate: number | null;
  out_of_town_surcharge: number;
  security_deposit: number;
};
type Fee = { reservation_fee_type: "fixed" | "percent"; reservation_fee_value: number };

export const dailyRate = (car: Rates, drive: Trip["drive"]) =>
  drive === "self_drive" ? car.self_drive_rate : car.with_driver_rate;

/** Same sums as reserve_car in the database, which has the last word. Null: not offered. */
export function quote(car: Rates, fee: Fee, trip: Trip) {
  const rate = dailyRate(car, trip.drive);
  if (rate === null) return null;
  const days = tripDays(trip);
  const rent = days * rate;
  const outOfTown = trip.scope === "out_of_town" ? days * car.out_of_town_surcharge : 0;
  const total = rent + outOfTown;
  const { reservation_fee_type: type, reservation_fee_value: value } = fee;
  const payNow = Math.min(type === "fixed" ? value : Math.round((total * value) / 100), total);
  return { days, rent, outOfTown, total, payNow, payLater: total - payNow, deposit: car.security_deposit };
}
export type Quote = NonNullable<ReturnType<typeof quote>>;

/** The amounts a renter agreed to. If they changed since, we ask again. */
export const priceKey = ({ total, payNow, deposit }: Quote) => [total, payNow, deposit].join("/");

type CancelRule = { cancel_rule: "non_refundable" | "refundable_before"; cancel_hours: number | null };

/** Cancelled by then, the fee goes back. Null when it never does, or when it's already too late for that. */
export function refundUntil(trip: Trip, shop: CancelRule, now: Date) {
  if (shop.cancel_rule === "non_refundable") return null;
  const until = +fromManila(trip.pickup) - (shop.cancel_hours ?? 0) * hour;
  return until > +now ? new Date(until) : null;
}

/** Paying must be done by then: the shop's time to pay, but at least 1 hour before pickup. */
export function payBefore(trip: Trip, holdHours: number, now: Date) {
  const limit = +fromManila(trip.pickup) - hour;
  return +now + holdHours * hour > limit ? new Date(limit) : null;
}
