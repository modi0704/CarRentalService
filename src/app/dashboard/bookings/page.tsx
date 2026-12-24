import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookingBadge } from "@/components/booking-badge";
import { CarPicture } from "@/components/car-picture";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { RowLink } from "@/components/row-link";
import { getBookings, getWaiting, listed } from "@/lib/bookings/bookings";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { PageFrame } from "../page-frame";
import { tripDates } from "./words";

export const metadata: Metadata = { title: "Bookings" };

const card = "overflow-hidden rounded-card border border-line bg-white";
const heading = "px-4 pt-4 pb-1 text-section sm:px-5";

async function Bookings() {
  const [bookings, { receipts, refunds }] = await Promise.all([getBookings(), getWaiting()]);
  if (!bookings.length)
    return (
      <EmptyState icon="bookings" title="No bookings yet" text="New bookings from your booking page will show here." />
    );

  return (
    <>
      {receipts.length > 0 && (
        <section className={card}>
          <h2 className={heading}>Receipts to check</h2>
          <ul className="divide-y divide-line">
            {receipts.map((one) => (
              <RowLink
                key={one.id}
                href={`/dashboard/bookings/${one.id}`}
                icon="receipt"
                title={`${one.customer_name}, ${formatPeso(one.reservation_fee)}`}
                text={`${formatDate(new Date(one.pickup_at))}, ${one.car.name_model}`}
              />
            ))}
          </ul>
        </section>
      )}
      {refunds.length > 0 && (
        <section className={card}>
          <h2 className={heading}>Refunds to send</h2>
          <ul className="divide-y divide-line">
            {refunds.map((one) => (
              <RowLink
                key={one.id}
                href={`/dashboard/bookings/${one.id}`}
                icon="payment"
                title={`${one.customer_name}, ${formatPeso(one.money.toRefund)}`}
                text={`Cancelled, ${one.code}`}
              />
            ))}
          </ul>
        </section>
      )}
      <section className={card}>
        <h2 className={heading}>{bookings.length < listed ? "All bookings" : `Newest ${listed} bookings`}</h2>
        <ul className="divide-y divide-line">
          {bookings.map((one) => (
            <li key={one.id}>
              <Link
                href={`/dashboard/bookings/${one.id}`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-page sm:gap-4 sm:px-5"
              >
                <CarPicture car={one.car} className="h-15 w-24 rounded-field" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{one.customer_name}</span>
                  <span className="block truncate text-row text-grey">{one.car.name_model}</span>
                  <span className="block text-row text-grey">{tripDates(one)}</span>
                  <span className="mt-1.5 block sm:hidden">
                    <BookingBadge status={one.status} />
                  </span>
                </span>
                <span className="hidden sm:block">
                  <BookingBadge status={one.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function Page() {
  return (
    <PageFrame title="Bookings">
      <Newest every={60} />
      <Suspense fallback={<Loading rows={4} />}>
        <Bookings />
      </Suspense>
    </PageFrame>
  );
}
