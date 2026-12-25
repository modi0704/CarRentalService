import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BookingBadge } from "@/components/booking-badge";
import { ButtonLink } from "@/components/button";
import { CarPicture } from "@/components/car-picture";
import { CopyButton } from "@/components/copy-button";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { Notice } from "@/components/notice";
import { moneyOf } from "@/lib/booking/money";
import { branchText } from "@/lib/booking/branch";
import { getMyBooking, getShopPage, type MyBooking, type ShopPage } from "@/lib/booking/shop";
import { drives, scopes } from "@/lib/booking/trip";
import { formatDateTime } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { Footer } from "../footer";
import { Lines } from "../lines";
import { MessageLink } from "../message-link";
import { PriceList } from "../price-list";
import { CancelBooking } from "./cancel";
import { Countdown } from "./countdown";
import { PayBox } from "./pay-box";
import { Progress } from "./progress";

type Props = PageProps<"/[slug]/booking">;

export const metadata: Metadata = { title: { absolute: "My booking" }, robots: { index: false } };

const card = "space-y-4 rounded-card border border-line bg-white p-4 sm:p-5";
const when = (date: string) => formatDateTime(new Date(date));

/** The big words on top: how it stands, and what it means for the renter. */
function headline(booking: MyBooking, shop: ShopPage, now: Date): [ReactNode, string] {
  switch (booking.status) {
    case "held":
      return [
        <Countdown key="left" until={Date.parse(booking.hold_expires_at)} now={+now} />,
        `Pay ${formatPeso(booking.reservation_fee)} before ${when(booking.hold_expires_at)} to keep this car.`,
      ];
    case "payment_submitted":
      return ["The shop is checking your receipt", "The car stays reserved for you. Look here again later for the answer."];
    case "confirmed":
      return ["Your booking is confirmed", `Pickup on ${when(booking.pickup_at)}.`];
    case "active":
      return Date.parse(booking.return_at) > +now
        ? ["Have a safe trip", `Return the car by ${when(booking.return_at)}.`]
        : ["Please return the car", `It was due back on ${when(booking.return_at)}.`];
    case "completed":
      return ["Your trip is done", `Thank you for renting from ${shop.name}.`];
    case "cancelled":
      return [booking.cancelled_by === "renter" ? "You cancelled this booking" : "This booking was cancelled", shop.name];
    case "expired":
      return ["Time to pay ran out", "Other renters can book this car again."];
  }
}

/** The shop's refund rule, before the renter cancels. What was paid on top of the fee always goes back. */
function cancelText(booking: MyBooking, now: Date) {
  if (booking.status === "held") return "Other renters can book the car again.";
  const { reservation_fee, refund_until, payments } = booking;
  const more = payments.reduce((total, one) => (one.type === "balance" ? total + one.amount : total), 0);
  const inTime = !!refund_until && Date.parse(refund_until) > +now;
  const { deposit } = moneyOf(booking, payments);
  const back = more + (inTime ? reservation_fee : 0) + (booking.deposit_returned_at ? 0 : deposit);
  return [
    back > 0 && `You get ${formatPeso(back)} back. The shop sends it to you.`,
    !inTime && `The ${formatPeso(reservation_fee)} reservation fee isn't returned.`,
    !inTime && refund_until && `That was only possible until ${when(refund_until)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** What happens with the money after cancelling. */
function refundText(booking: MyBooking) {
  const { toRefund, refunded } = moneyOf(booking, booking.payments);
  if (refunded > 0 && toRefund <= 0) return `The shop sent back ${formatPeso(refunded)}.`;
  if (booking.receipt_sent_at && !booking.receipt_checked_at)
    return booking.refund_due > 0
      ? `The shop checks your receipt first, then sends back the ${formatPeso(booking.refund_due)}.`
      : `The ${formatPeso(booking.reservation_fee)} isn't returned.`;
  if (toRefund > 0) return `The shop will send back ${formatPeso(toRefund)}.`;
  const paid = booking.payments.some((one) => one.type === "reservation_fee");
  return paid ? `The ${formatPeso(booking.reservation_fee)} isn't returned.` : null;
}

function depositText(booking: MyBooking) {
  const { deposit, depositReturned } = moneyOf(booking, booking.payments);
  if (!deposit) return null;
  if (!booking.deposit_returned_at)
    return ["completed", "cancelled"].includes(booking.status)
      ? `The shop still has your ${formatPeso(deposit)}.`
      : `You gave ${formatPeso(deposit)}. You get it back when you return the car.`;
  const on = when(booking.deposit_returned_at);
  if (!booking.deposit_kept) return `The shop returned all of it, ${formatPeso(depositReturned)}, on ${on}.`;
  const kept = `The shop kept ${formatPeso(booking.deposit_kept)}. Reason: ${booking.deposit_kept_reason}`;
  return depositReturned ? `The shop returned ${formatPeso(depositReturned)} on ${on}. ${kept}` : kept;
}

async function Booking({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [shop, booking] = await Promise.all([getShopPage(slug), getMyBooking(slug)]);
  if (!booking) redirect(`/${slug}/booking/find`);

  const now = new Date();
  const { status, reservation_fee, grand_total } = booking;
  const [title, text] = headline(booking, shop, now);
  const over = status === "cancelled" || status === "expired";
  const waiting = status === "held" || status === "payment_submitted";
  const canCancel = (waiting || status === "confirmed") && Date.parse(booking.pickup_at) > +now;
  const refund = status === "cancelled" ? refundText(booking) : null;
  const deposit = depositText(booking);
  const message = (words: string, main = false) =>
    shop.messenger_url &&
    (main ? (
      <ButtonLink href={shop.messenger_url} target="_blank" rel="noopener" className="w-full">
        {words}
      </ButtonLink>
    ) : (
      <MessageLink href={shop.messenger_url} className="w-full">
        {words}
      </MessageLink>
    ));

  return (
    <>
      <Newest every={status === "payment_submitted" ? 60 : undefined} />
      <div className="on-brand bg-brand text-brand-text">
        <div className="mx-auto max-w-160 px-4 pt-6 pb-16 sm:px-6">
          <BookingBadge status={status} />
          <h1 className="mt-3 text-title">{title}</h1>
          <p className="mt-1">{text}</p>
        </div>
      </div>
      <div className="mx-auto -mt-10 max-w-160 space-y-4 px-4 sm:px-6">
        {status === "held" && (
          <section className={card}>
            {booking.pay_to.length ? (
              <PayBox ways={booking.pay_to} amount={reservation_fee} />
            ) : (
              <>
                <h2 className="text-section">Ask the shop how to pay</h2>
                <p className="text-grey">
                  {shop.messenger_url ? (
                    <>
                      Send them your booking number, <span className="whitespace-nowrap">{booking.code}</span>, on
                      Messenger.
                    </>
                  ) : (
                    "The shop will contact you on your mobile number."
                  )}
                </p>
                {message("Message the shop", true)}
              </>
            )}
          </section>
        )}
        {over && (
          <section className={card}>
            {booking.cancelled_reason && <Notice look="info">From the shop: {booking.cancelled_reason}</Notice>}
            {refund && <p className="font-semibold">{refund}</p>}
            {status === "expired" && (
              <p>
                {shop.messenger_url
                  ? "Did you already pay? Message the shop and send them your receipt."
                  : "Did you already pay? Please contact the shop."}
              </p>
            )}
            <ButtonLink href={`/${slug}`} className="w-full">
              See all cars
            </ButtonLink>
          </section>
        )}
        {!over && (
          <section className={card}>
            <h2 className="sr-only">Progress</h2>
            <Progress status={status} />
          </section>
        )}
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-row text-grey">Booking number</h2>
              <p className="text-section">{booking.code}</p>
            </div>
            <CopyButton text={booking.code}>Copy</CopyButton>
          </div>
          <div className="flex items-center gap-4 border-t border-line pt-4">
            <CarPicture car={booking} className="h-18 w-28 rounded-field" />
            <div className="min-w-0">
              <h2 className="text-card break-words">{booking.name_model}</h2>
              <p className="text-row text-grey">{shop.name}</p>
            </div>
          </div>
          <Lines
            of={{
              Pickup: when(booking.pickup_at),
              Return: when(booking.return_at),
              Trip: `${drives[booking.drive_option]}, ${scopes[booking.trip_scope].toLowerCase()}`,
              "Going to": booking.destination,
              // A car can move later, so only while the renter still has to go there.
              "Pick up at": over || status === "completed" ? "" : branchText(booking),
            }}
          />
        </section>
        {!over && (
          <section className={card}>
            <PriceList
              price={{
                days: booking.total_days,
                rent: booking.base_rent_total,
                outOfTown: booking.surcharge_total,
                total: grand_total,
                payNow: reservation_fee,
                payLater: grand_total - reservation_fee,
                deposit: deposit ? 0 : booking.security_deposit, // has its own card then
              }}
              paid={waiting ? undefined : moneyOf(booking, booking.payments).paid}
              atPickup={status === "confirmed"}
            />
          </section>
        )}
        {deposit && (
          <section className={card}>
            <h2 className="text-card">Security deposit</h2>
            <p className="break-words">{deposit}</p>
          </section>
        )}
        {(status !== "held" || booking.pay_to.length > 0) && message("Message the shop")}
        {canCancel && <CancelBooking text={cancelText(booking, now)} />}
        <p className="text-center text-row text-grey">
          <Link
            href={`/${slug}/booking/find`}
            className="inline-flex min-h-11 items-center px-3 font-bold text-brand-strong underline-offset-4 hover:underline"
          >
            Open another booking
          </Link>
        </p>
      </div>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="min-h-dvh">
      <Suspense
        fallback={
          <>
            <div className="h-44 bg-brand" />
            <div className="mx-auto -mt-10 max-w-160 px-4 sm:px-6">
              <Loading rows={4} />
            </div>
          </>
        }
      >
        <Booking params={params} />
      </Suspense>
      <Footer params={params} />
    </main>
  );
}
