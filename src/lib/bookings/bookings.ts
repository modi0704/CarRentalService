import "server-only";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { moneyOf } from "../booking/money";
import { getShop } from "../shop/shop";
import { publicUrl, smallCopy } from "../supabase/files";
import { createClient } from "../supabase/server";

/** The list shows this many, the newest first. */
export const listed = 100;

type Client = Awaited<ReturnType<typeof createClient>>;
const select = (supabase: Client, shop: string) =>
  supabase
    .from("bookings")
    .select(
      `id, code, status, hold_expires_at, customer_name, customer_phone, customer_social_or_email,
        drive_option, trip_scope, destination, pickup_at, return_at, total_days,
        base_rent_total, surcharge_total, grand_total, security_deposit, reservation_fee, refund_until,
        paid_with, receipt_sent_at, receipt_checked_at, id_photo_path, cancelled_at, cancelled_by, cancelled_reason,
        refund_due, deposit_kept, deposit_kept_reason, deposit_returned_at, created_at,
        car:vehicles!inner(id, name_model, plate_number, category, sample_picture, photo_paths),
        payments(id, type, method, amount, created_at)`,
    )
    .eq("business_id", shop)
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "payments" });
type Row = NonNullable<Awaited<ReturnType<typeof select>>["data"]>[number];

const clean = ({ car, id_photo_path, ...booking }: Row, now: number) => ({
  ...booking,
  hasIdPhoto: !!id_photo_path,
  // The clean-up job runs every 5 minutes, so it can be a little behind.
  status: booking.status === "held" && Date.parse(booking.hold_expires_at!) <= now ? "expired" : booking.status,
  /** A receipt nobody looked at yet. */
  toCheck: !!booking.receipt_sent_at && !booking.receipt_checked_at,
  car: { ...car, photos: car.photo_paths.map((path) => ({ small: publicUrl("vehicle-photos", smallCopy(path)) })) },
  /** The shop's rule still gives the fee back right now. */
  refundable: !!booking.refund_until && Date.parse(booking.refund_until) > now,
  money: moneyOf(booking, booking.payments),
});
export type Booking = ReturnType<typeof clean>;

async function read(narrow: (query: ReturnType<typeof select>) => PromiseLike<Awaited<ReturnType<typeof select>>>) {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { data, error } = await narrow(select(supabase, shop.id));
  if (error) throw new Error(`Could not load the bookings: ${error.message}`);
  await io();
  const now = Date.now();
  return data.map((row) => clean(row, now));
}

export const getBookings = cache(() => read((query) => query.limit(listed)));

/** What waits for the shop: receipts to check, oldest first, and refunds to send. */
export const getWaiting = cache(async () => {
  const waiting = await read((query) =>
    query.or("and(receipt_sent_at.not.is.null,receipt_checked_at.is.null),and(status.eq.cancelled,refund_due.gt.0)"),
  );
  const sent = (one: Booking) => Date.parse(one.receipt_sent_at ?? "");
  return {
    receipts: waiting.filter((one) => one.toCheck).sort((a, b) => sent(a) - sent(b)),
    refunds: waiting.filter((one) => !one.toCheck && one.money.toRefund > 0),
  };
});

export const getBooking = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const [booking] = await read((query) => query.eq("id", id));
  return booking ?? notFound();
});
