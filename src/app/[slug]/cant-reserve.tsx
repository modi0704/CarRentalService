import Link from "next/link";
import { Notice } from "@/components/notice";
import type { RenterCar, ShopPage } from "@/lib/booking/shop";
import { busyUntil, carState, tripQuery, type Trip } from "@/lib/booking/trip";
import { formatDateTime, fromManila } from "@/lib/date";
import { MessageLink } from "./message-link";

/** Says why the car can't be reserved for this trip, and what to do instead. */
export function CantReserve({
  shop,
  car,
  trip,
  now,
  problem,
}: {
  shop: ShopPage;
  car: RenterCar;
  trip: Trip;
  now: Date;
  /** What the shop's system said when the renter tried. */
  problem?: string;
}) {
  const state = carState(car, trip, now);
  const until = busyUntil(car.busy, trip);
  if (state === "too_soon")
    return (
      <div className="space-y-3">
        <Notice look="info">
          {shop.messenger_url
            ? "Pickup is less than 2 hours away. Message the shop to book, or choose a later time."
            : "Pickup is less than 2 hours away. Choose a later time."}
        </Notice>
        {shop.messenger_url && (
          <MessageLink href={shop.messenger_url} className="w-full">
            Message the shop
          </MessageLink>
        )}
      </div>
    );
  return (
    <Notice look="info">
      {problem ??
        (state === "busy" ? "Already booked on these dates." : "This car isn't available right now.")}{" "}
      {state === "busy" && until && <>Free again on {formatDateTime(fromManila(until))}. </>}
      <Link href={`/${shop.slug}?${tripQuery(trip)}`} className="underline underline-offset-4">
        See other cars
      </Link>
    </Notice>
  );
}
