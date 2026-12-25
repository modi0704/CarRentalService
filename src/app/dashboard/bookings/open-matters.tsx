import Link from "next/link";
import { SmallIcon } from "@/components/small-icon";
import { getOpenMatters, type Booking } from "@/lib/bookings/bookings";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { tripDates } from "./words";

/** What waits for the shop, one card for each kind. */
export async function OpenMatters({ only }: { only?: "receipts" | "rest" }) {
  const { receipts, refunds, deposits, unpaid } = await getOpenMatters();
  const cancelled = (one: Booking) => `Cancelled ${formatDate(new Date(one.cancelled_at!))}`;
  const ended = (one: Booking) =>
    one.status === "cancelled" ? cancelled(one) : `Returned ${formatDate(new Date(one.returned_at!))}`;
  const kinds = [
    {
      title: "Receipts to check",
      of: receipts,
      amount: (one: Booking) => one.reservation_fee,
      text: tripDates,
      button: "Check",
    },
    {
      title: "Refunds to send",
      of: refunds,
      amount: (one: Booking) => one.money.toRefund,
      text: cancelled,
    },
    { title: "Deposits to give back", of: deposits, amount: (one: Booking) => one.money.deposit, text: ended },
    { title: "Payments to collect", of: unpaid, amount: (one: Booking) => one.money.toPay, text: ended },
  ];
  return kinds
    .filter(({ of }) => of.length && (!only || (of === receipts) === (only === "receipts")))
    .map(({ title, of, amount, text, button }) => (
      <section key={title} className="overflow-hidden rounded-card border border-line bg-white">
        <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">{title}</h2>
        <ul className="divide-y divide-line">
          {of.map((one) => (
            <li key={one.id}>
              <Link
                href={`/dashboard/bookings/${one.id}`}
                className="group flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-page sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {one.customer_name}, {formatPeso(amount(one))}
                  </span>
                  <span className="block truncate text-row text-grey">{one.car.name_model}</span>
                  <span className="block text-row text-grey">{text(one)}</span>
                </span>
                {button ? (
                  <span className="inline-flex min-h-11 items-center rounded-field border border-field bg-white px-4 text-row font-bold group-hover:bg-page">
                    {button}
                  </span>
                ) : (
                  <SmallIcon name="next" className="size-4 text-grey" />
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    ));
}
