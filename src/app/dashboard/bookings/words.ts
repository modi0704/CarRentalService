import type { Booking } from "@/lib/bookings/bookings";
import { formatDate } from "@/lib/date";

/** "Dec 27, 2026 to Dec 29, 2026", or one date when it's the same day. */
export function tripDates({ pickup_at, return_at }: Pick<Booking, "pickup_at" | "return_at">) {
  const [from, to] = [pickup_at, return_at].map((date) => formatDate(new Date(date)));
  return from === to ? from : `${from} to ${to}`;
}
