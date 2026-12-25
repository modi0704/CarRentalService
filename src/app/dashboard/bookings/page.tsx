import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { bookingLooks } from "@/components/booking-badge";
import { EmptyState } from "@/components/empty-state";
import { Filters } from "@/components/filters";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { countBookings, findBookings, type Status } from "@/lib/bookings/bookings";
import { PageFrame } from "../page-frame";
import { OpenMatters } from "./open-matters";
import { BookingRow } from "./row";

export const metadata: Metadata = { title: "Bookings" };

type Props = PageProps<"/dashboard/bookings">;

/** The list grows by this many, up to the most the database gives at once. */
const step = 50;
const most = 1000;
const order: Status[] = ["payment_submitted", "held", "confirmed", "active", "completed", "cancelled", "expired"];
const words = order.map((status) => [status, bookingLooks[status].children] as [Status, string]);
const isStatus = (value: unknown): value is Status => typeof value === "string" && Object.hasOwn(bookingLooks, value);

async function Bookings({ searchParams }: Pick<Props, "searchParams">) {
  const { show: status, find, rows } = await searchParams;
  const show = isStatus(status) ? status : undefined;
  const typed = typeof find === "string" ? find.slice(0, 80) : "";
  const amount = Math.min(Math.max(Number(rows) || step, step), most);
  const [{ bookings, more }, counts] = await Promise.all([findBookings(show, typed, amount), countBookings()]);

  if (!Object.keys(counts).length)
    return (
      <EmptyState icon="bookings" title="No bookings yet" text="New bookings from your booking page will show here." />
    );

  return (
    <>
      {!show && !typed && <OpenMatters />}
      <Filters
        page="/dashboard/bookings"
        title="Your bookings"
        search="Search name, mobile or car"
        show={show}
        typed={typed}
        words={words}
        counts={counts}
      >
        {bookings.length ? (
          <ul className="divide-y divide-line">
            {bookings.map((one) => (
              <BookingRow key={one.id} booking={one} />
            ))}
          </ul>
        ) : (
          <p role="status" className="px-5 py-10 text-center text-grey">
            {typed ? "No booking matches your search." : "No bookings here."}
          </p>
        )}
        {bookings.length === most && (
          <p className="border-t border-line px-5 py-4 text-center text-grey">
            Only the first {most.toLocaleString("en-US")} show here. Use the search to find others.
          </p>
        )}
        {more && (
          <p className="border-t border-line text-center">
            <Link
              href={{
                pathname: "/dashboard/bookings",
                query: { ...(show && { show }), ...(typed && { find: typed }), rows: amount + step },
              }}
              replace
              scroll={false}
              className="flex min-h-12 items-center justify-center font-bold text-blue-700 hover:bg-page"
            >
              Show more
            </Link>
          </p>
        )}
      </Filters>
    </>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame title="Bookings" remember>
      <Newest every={60} />
      <Suspense fallback={<Loading rows={4} />}>
        <Bookings searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
