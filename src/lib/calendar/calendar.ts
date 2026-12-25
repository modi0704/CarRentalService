import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import type { Status } from "../bookings/bookings";
import { getCars } from "../cars/cars";
import { addDays, fromManila, moveMonth, toManila } from "../date";
import { getShop } from "../shop/shop";
import { createClient } from "../supabase/server";
import { lanes } from "./lanes";
import type { Reason } from "./words";

type Time = { from: number; until: number };
export type Bar = Time & { id: string; car: string } & (
    | { kind: "booking"; status: Status; name: string; late: boolean }
    | { kind: "block"; why: Reason; note: string | null }
  );

/** Bookings that keep a car, and blocked dates, in this period. */
async function getBars({ from, until }: Time): Promise<Bar[]> {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const [start, end] = [from, until].map((date) => new Date(date).toISOString());
  const [bookings, blocks] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, status, vehicle_id, customer_name, hold_expires_at, pickup_at, return_at, picked_up_at, returned_at")
      .eq("business_id", shop.id)
      .in("status", ["held", "payment_submitted", "confirmed", "active", "completed"])
      .or(`pickup_at.lt.${end},picked_up_at.lt.${end}`)
      .or(`return_at.gt.${start},returned_at.gt.${start},status.eq.active`),
    supabase
      .from("date_blocks")
      .select("id, vehicle_id, start_at, end_at, reason, notes")
      .eq("business_id", shop.id)
      .lt("start_at", end)
      .gt("end_at", start),
  ]);
  if (bookings.error) throw new Error(`Could not load the calendar: ${bookings.error.message}`);
  if (blocks.error) throw new Error(`Could not load the blocked dates: ${blocks.error.message}`);

  await io();
  const now = Date.now();
  const bars: Bar[] = [];
  for (const one of bookings.data) {
    if (one.status === "held" && one.hold_expires_at && Date.parse(one.hold_expires_at) <= now) continue;
    const [pickup, back] = [one.pickup_at, one.return_at].map(Date.parse);
    const late = one.status === "active" && back <= now;
    bars.push({
      kind: "booking",
      id: one.id,
      car: one.vehicle_id,
      status: one.status,
      name: one.customer_name,
      late,
      from: Math.min(pickup, one.picked_up_at ? Date.parse(one.picked_up_at) : Infinity),
      // A car that isn't back yet is still out. One that came back early or late was out until then.
      until: late ? now : one.returned_at ? Date.parse(one.returned_at) : back,
    });
  }
  for (const one of blocks.data)
    bars.push({
      kind: "block",
      id: one.id,
      car: one.vehicle_id,
      why: one.reason as Reason,
      note: one.notes,
      from: Date.parse(one.start_at),
      until: Date.parse(one.end_at),
    });
  return bars.filter((bar) => bar.until > from && bar.from < until);
}

export const thisMonth = cache(async () => {
  await io();
  return toManila(new Date()).slice(0, 7);
});

/** Every car with what is on it in a month, such as "2026-12". */
export async function getMonth(month: string) {
  const period = { from: +fromManila(`${month}-01T00:00`), until: +fromManila(`${moveMonth(month, 1)}-01T00:00`) };
  const [cars, bars] = await Promise.all([getCars(), getBars(period)]);
  await io();
  return {
    period,
    today: toManila(new Date()).slice(0, 10),
    cars: cars
      .map((car) => ({ ...car, lanes: lanes(bars.filter((bar) => bar.car === car.id)) }))
      .filter((car) => !car.archived_at || car.lanes.length),
  };
}

/** When each car is taken in the coming year, as Manila clock times. */
export async function getBusyTimes() {
  await io();
  const now = new Date();
  const until = +fromManila(`${addDays(toManila(now).slice(0, 10), 500)}T00:00`);
  const bars = await getBars({ from: +now, until });
  // The database keeps a late car for the next 24 hours, up to what comes next.
  const freeAgain = (bar: Bar) =>
    bar.kind === "booking" && bar.late
      ? Math.min(+now + 24 * 3_600_000, ...bars.filter((b) => b.car === bar.car && b.from >= bar.until).map((b) => b.from))
      : bar.until;
  const times: Record<string, { from: string; until: string }[]> = {};
  for (const bar of bars.toSorted((a, b) => a.from - b.from))
    (times[bar.car] ??= []).push({ from: toManila(new Date(bar.from)), until: toManila(new Date(freeAgain(bar))) });
  return times;
}
