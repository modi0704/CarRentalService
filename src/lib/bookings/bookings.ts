import "server-only";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { moneyOf } from "../booking/money";
import { addDays, fromManila, toManila } from "../date";
import { getShop, type Shop } from "../shop/shop";
import { publicUrl, smallCopy } from "../supabase/files";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";

export type Status = Database["public"]["Enums"]["booking_status"];
type Client = Awaited<ReturnType<typeof createClient>>;

const columns = `id, code, status, hold_expires_at, customer_name, customer_phone, customer_social_or_email,
  drive_option, trip_scope, destination, pickup_at, return_at, picked_up_at, returned_at, total_days,
  base_rent_total, surcharge_total, grand_total, security_deposit, reservation_fee, refund_until,
  paid_with, receipt_sent_at, receipt_checked_at, id_photo_path, id_photo_deleted_at, cancelled_at, cancelled_by, cancelled_reason,
  refund_due, deposit_kept, deposit_kept_reason, deposit_returned_at, admin_notes, created_at,
  car:vehicles!inner(id, name_model, plate_number, category, sample_picture, photo_paths, branch:branches(name)),
  payments(id, type, method, amount, created_at)`;

const all = (supabase: Client, shop: Shop) => supabase.from("bookings").select(columns).eq("business_id", shop.id);
type Rows = Awaited<ReturnType<typeof all>>;
type Row = NonNullable<Rows["data"]>[number];

const day = 24 * 3_600_000;

const clean = ({ car, id_photo_path, ...booking }: Row, now: number) => {
  const money = moneyOf(booking, booking.payments);
  const passed = (date: string | null) => !!date && Date.parse(date) <= now;
  return {
    ...booking,
    payments: booking.payments.toSorted((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
    hasIdPhoto: !!id_photo_path,
    // The clean-up job runs every 5 minutes, so it can be a little behind.
    status: booking.status === "held" && passed(booking.hold_expires_at) ? ("expired" as const) : booking.status,
    /** A receipt nobody looked at yet. */
    toCheck: !!booking.receipt_sent_at && !booking.receipt_checked_at,
    car: { ...car, photos: car.photo_paths.map((path) => ({ small: publicUrl("vehicle-photos", smallCopy(path)) })) },
    /** The shop's rule still gives the fee back right now. */
    refundable: !!booking.refund_until && !passed(booking.refund_until),
    money,
    /** The shop has the renter's deposit. */
    holdsDeposit: money.deposit > 0 && !booking.deposit_returned_at,
    /** The time of the pickup or return has passed, and it didn't happen yet. */
    late:
      (booking.status === "confirmed" && passed(booking.pickup_at)) ||
      (booking.status === "active" && passed(booking.return_at)),
    /** The pickup is still more than a day away. */
    early: Date.parse(booking.pickup_at) > now + day,
  };
};
export type Booking = ReturnType<typeof clean>;

async function read(query: (supabase: Client, shop: Shop) => PromiseLike<Rows>) {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { data, error } = await query(supabase, shop);
  if (error) throw new Error(`Could not load the bookings: ${error.message}`);
  await io();
  const now = Date.now();
  return data.map((row) => clean(row, now));
}

/** The first so many bookings of one status, or of all, with every typed word in them. */
export async function findBookings(show: Status | undefined, typed: string, amount: number) {
  const found = await read((supabase, shop) =>
    supabase.rpc("find_bookings", { shop: shop.id, show, typed }).select(columns).limit(amount + 1),
  );
  return { bookings: found.slice(0, amount), more: found.length > amount };
}

/** How many bookings there are of each status. */
export async function countBookings() {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { data, error } = await supabase.rpc("count_bookings", { shop: shop.id });
  if (error) throw new Error(`Could not count the bookings: ${error.message}`);
  return Object.fromEntries(data.map((one) => [one.status, one.bookings])) as Partial<Record<Status, number>>;
}

/** What waits for the shop, the oldest first. */
export const getOpenMatters = cache(async () => {
  const open = await read((supabase, shop) => supabase.rpc("open_matters", { shop: shop.id }).select(columns));
  const since = (one: Booking) => Date.parse(one.returned_at ?? one.cancelled_at ?? one.receipt_sent_at ?? one.created_at);
  open.sort((a, b) => since(a) - since(b));
  return {
    receipts: open.filter((one) => one.toCheck),
    refunds: open.filter((one) => !one.toCheck && one.status === "cancelled" && one.money.toRefund > 0),
    deposits: open.filter((one) => ["completed", "cancelled"].includes(one.status) && one.holdsDeposit),
    unpaid: open.filter((one) => one.status === "completed" && one.money.toPay > 0),
  };
});

/** Today's pickups and returns that still have to happen, also the late ones, in time order. */
export const getToday = cache(async () => {
  await io();
  const midnight = fromManila(`${addDays(toManila(new Date()).slice(0, 10), 1)}T00:00`).toISOString();
  const today = await read((supabase, shop) =>
    all(supabase, shop).or(
      `and(status.eq.confirmed,pickup_at.lt.${midnight}),and(status.eq.active,return_at.lt.${midnight})`,
    ),
  );
  const at = (one: Booking) => Date.parse(one.status === "active" ? one.return_at : one.pickup_at);
  return today.sort((a, b) => at(a) - at(b));
});

/** Rent and fees minus refunds, this month and last month. */
export async function getIncome() {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { data, error } = await supabase.rpc("monthly_income", { shop: shop.id, months: 2 });
  if (error) throw new Error(`Could not load the income: ${error.message}`);
  return data;
}

export const getBooking = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const [booking] = await read((supabase, shop) => all(supabase, shop).eq("id", id));
  return booking ?? notFound();
});
