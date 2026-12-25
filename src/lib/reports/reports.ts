import "server-only";
import type { Status } from "../bookings/bookings";
import { getCars } from "../cars/cars";
import { getShop } from "../shop/shop";
import { createClient } from "../supabase/server";
import { bounds, isYear, yearOf, type Period } from "./period";

type Answer<T> = { data: T | null; error: { message: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || !data) throw new Error(`Could not load the report: ${error?.message}`);
  return data;
}
const total = <T>(rows: T[], of: (row: T) => number) => Math.round(rows.reduce((sum, row) => sum + of(row), 0) * 100) / 100;

/** Money by month and the bookings that came in. Every plan has this. */
export async function getReport(period: Period) {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { starts, ends } = bounds(period);
  const [money, made] = await Promise.all([
    supabase.rpc("report_months", { shop: shop.id, year: yearOf(period) }),
    supabase.rpc("report_bookings", { shop: shop.id, starts: starts.toISOString(), ends: ends.toISOString() }),
  ]);
  const months = read(money).map(({ month, received, refunded }) => ({
    month: month.slice(0, 7),
    received,
    refunded,
    earned: received - refunded,
  }));
  const chosen = months.filter(({ month }) => isYear(period) || month === period);
  return {
    months,
    received: total(chosen, (one) => one.received),
    refunded: total(chosen, (one) => one.refunded),
    earned: total(chosen, (one) => one.earned),
    bookings: Object.fromEntries(read(made).map((one) => [one.status, one.bookings])) as Partial<Record<Status, number>>,
  };
}

/** What each car brought in and how long it was out, the best one first. Business and Premium. */
export async function getCarReport(period: Period) {
  const [shop, supabase, cars] = await Promise.all([getShop(), createClient(), getCars()]);
  const { starts, ends } = bounds(period);
  const rows = read(
    await supabase.rpc("report_cars", { shop: shop.id, starts: starts.toISOString(), ends: ends.toISOString() }),
  ).flatMap(({ car: id, ...row }) => {
    const car = cars.find((one) => one.id === id);
    return car ? { ...row, car } : [];
  });
  const sum = (of: typeof rows) => ({
    earned: total(of, (one) => one.earned),
    days_out: total(of, (one) => one.days_out),
    days: total(of, (one) => one.days),
  });
  const names = [...new Set(rows.map(({ car }) => car.branch?.name))].sort((a, b) =>
    a === undefined ? 1 : b === undefined ? -1 : a.localeCompare(b),
  );
  return {
    rows: rows.sort((a, b) => b.earned - a.earned || b.days_out - a.days_out || a.car.name_model.localeCompare(b.car.name_model)),
    all: sum(rows),
    /** Only for shops with branches. */
    branches: names.some(Boolean)
      ? names.map((name) => ({ name: name ?? "No branch", ...sum(rows.filter(({ car }) => car.branch?.name === name)) }))
      : [],
  };
}

/** Deposits that came in and went out, and what the shop has right now. Business and Premium. */
export async function getDepositReport(period: Period) {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { starts, ends } = bounds(period);
  const [row] = read(
    await supabase.rpc("report_deposits", { shop: shop.id, starts: starts.toISOString(), ends: ends.toISOString() }),
  );
  return row;
}
