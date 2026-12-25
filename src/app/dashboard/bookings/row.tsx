import Link from "next/link";
import { BookingBadge } from "@/components/booking-badge";
import { CarPicture } from "@/components/car-picture";
import type { Booking } from "@/lib/bookings/bookings";
import { tripDates } from "./words";

export function BookingRow({ booking }: { booking: Booking }) {
  const { id, car, status, late } = booking;
  const badge = <BookingBadge status={status} />;
  return (
    <li>
      <Link href={`/dashboard/bookings/${id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-page sm:gap-4 sm:px-5">
        <CarPicture car={car} className="h-15 w-24 rounded-field" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{booking.customer_name}</span>
          <span className="block truncate text-row text-grey">{car.name_model}</span>
          {car.branch && <span className="block truncate text-row text-grey">{car.branch.name}</span>}
          <span className="block text-row text-grey">{tripDates(booking)}</span>
          {late && (
            <span className="block text-row font-semibold text-red">
              {status === "active" ? "Not back yet" : "Not picked up yet"}
            </span>
          )}
          <span className="mt-1.5 block sm:hidden">{badge}</span>
        </span>
        <span className="hidden sm:block">{badge}</span>
      </Link>
    </li>
  );
}
