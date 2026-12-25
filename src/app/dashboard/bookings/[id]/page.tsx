import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { BookingBadge } from "@/components/booking-badge";
import { CarPicture } from "@/components/car-picture";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { Notice } from "@/components/notice";
import { methodName, paymentNames as names } from "@/lib/booking/money";
import { drives, scopes } from "@/lib/booking/trip";
import { getBooking, type Booking } from "@/lib/bookings/bookings";
import { formatDate, formatDateTime } from "@/lib/date";
import { idPhotosKept } from "@/lib/keep";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import {
  Cancel,
  CheckReceipt,
  MarkPaid,
  Note,
  PickUp,
  Record,
  Return,
  ReturnDeposit,
  UndoDepositReturn,
  UndoPayment,
  UndoPickup,
  UndoReturn,
} from "./forms";

export const metadata: Metadata = { title: "Booking" };

type Props = Pick<PageProps<"/dashboard/bookings/[id]">, "params">;

const when = (date: string) => formatDateTime(new Date(date));

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
    <h2 className="text-section">{title}</h2>
    {children}
  </section>
);

function Line({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-line pt-2.5 text-card" : ""}`}>
      <dt className={strong ? "" : "text-grey"}>{label}</dt>
      <dd className={`min-w-0 text-right break-words ${strong ? "" : "font-semibold"}`}>{children}</dd>
    </div>
  );
}

const photoLink = (booking: string, kind: "id" | "receipt") => `/dashboard/bookings/${booking}/photo/${kind}`;

/** Opens in a new tab. The picture's own address works for one minute only. */
function PrivatePhoto({ booking, kind, alt, className }: { booking: string; kind: "id" | "receipt"; alt: string; className: string }) {
  const link = photoLink(booking, kind);
  return (
    <a href={link} target="_blank" rel="noopener" aria-label={`Open ${alt}`} className="block w-fit rounded-field">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, so never saved by the image optimizer */}
      <img src={link} alt={alt} className={`rounded-field border border-line bg-page object-contain ${className}`} />
    </a>
  );
}

const SeeReceipt = ({ link }: { link: string }) => (
  <a
    href={link}
    target="_blank"
    rel="noopener"
    className="-my-1 inline-flex min-h-11 items-center text-row font-bold text-brand-strong underline-offset-4 hover:underline"
  >
    See receipt
  </a>
);

/** What the shop has to do now, if anything. */
function NextStep({ booking, canChange }: { booking: Booking; canChange: boolean }) {
  const { id, status, reservation_fee, paid_with, money, toCheck } = booking;
  const fee = formatPeso(reservation_fee);
  const cancelled = status === "cancelled";

  if (toCheck)
    return (
      <Card title={cancelled ? "Cancelled before you checked the receipt" : "Check this receipt"}>
        <p>
          Open your {paid_with && paid_with !== "bank" ? methodName(paid_with) : "bank account"} and see if the{" "}
          <strong>{fee}</strong> arrived.
          {cancelled && booking.refund_due > 0 && " If it did, send it back after this step."}
        </p>
        <div>
          <PrivatePhoto booking={id} kind="receipt" alt="Receipt" className="max-h-72" />
          <p className="mt-1.5 text-row text-grey">Sent on {when(booking.receipt_sent_at!)}. Tap to make it bigger.</p>
        </div>
        {canChange && <CheckReceipt booking={id} fee={reservation_fee} cancelled={cancelled} />}
      </Card>
    );

  if (status === "held")
    return (
      <Card title="Waiting for the reservation fee">
        <p>
          The renter has until {when(booking.hold_expires_at!)} to pay {fee} and send a receipt. Did they pay you another
          way?
        </p>
        {canChange && <MarkPaid booking={id} fee={reservation_fee} />}
      </Card>
    );

  if (status === "expired")
    return (
      <Card title="Time to pay ran out">
        <p>The {fee} wasn&apos;t paid in time. If it did arrive, you can still confirm the booking if the car is free.</p>
        {canChange && <MarkPaid booking={id} fee={reservation_fee} />}
      </Card>
    );

  if (cancelled)
    return (
      <Card title={booking.cancelled_by === "renter" ? "Cancelled by the renter" : "Cancelled by the shop"}>
        {booking.cancelled_reason && <p className="break-words">Reason: {booking.cancelled_reason}</p>}
        {money.toRefund > 0 ? (
          <>
            <p>
              Send back <strong>{formatPeso(money.toRefund)}</strong> to the renter. RentaKo doesn&apos;t send money, it only
              keeps a record.
            </p>
            {canChange && <Record kind="refund" booking={id} amount={money.toRefund} />}
          </>
        ) : money.refunded > 0 ? (
          <p>You sent back {formatPeso(money.refunded)}.</p>
        ) : (
          <p>{money.paid > 0 ? `You keep the ${formatPeso(money.paid)}.` : "Nothing was paid."}</p>
        )}
        {booking.receipt_sent_at && !money.paid && <SeeReceipt link={photoLink(id, "receipt")} />}
      </Card>
    );

  const deposit = booking.deposit_returned_at ? 0 : money.depositToPay;
  if (status === "confirmed") {
    const planned = `${booking.late ? "This was planned for" : "Planned for"} ${when(booking.pickup_at)}.`;
    const collect = [
      money.toPay > 0 && `${formatPeso(money.toPay)} left to pay`,
      deposit > 0 && `${formatPeso(deposit)} deposit`,
    ].filter(Boolean);
    return (
      <Card title="Pickup">
        <div className="space-y-1">
          <p className={booking.late ? "font-semibold text-red" : ""}>{planned}</p>
          {collect.length > 0 && <p>Collect: {collect.join(" and ")}.</p>}
        </div>
        {canChange && <PickUp booking={id} text={planned} toPay={money.toPay} deposit={deposit} main={!booking.early} />}
      </Card>
    );
  }

  if (status === "active")
    return (
      <Card title="Return">
        <div className="space-y-1">
          <p className={booking.late ? "font-semibold text-red" : ""}>
            {booking.late ? "This car was due back on" : "Due back on"} {when(booking.return_at)}.
          </p>
          {booking.picked_up_at && <p className="text-row text-grey">Picked up on {when(booking.picked_up_at)}</p>}
        </div>
        {canChange && (
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <Return booking={id} toPay={money.toPay} deposit={booking.holdsDeposit ? money.deposit : 0} />
            <UndoPickup booking={id} />
          </div>
        )}
      </Card>
    );

  return (
    <Card title="Trip completed">
      <div className="flex items-center justify-between gap-3">
        <p>{booking.returned_at && `Returned on ${when(booking.returned_at)}.`}</p>
        {canChange && <UndoReturn booking={id} />}
      </div>
    </Card>
  );
}

/** One record: what, how and when. */
function Records({
  of,
  receipt,
  undo,
}: {
  of: Booking["payments"];
  /** Where to see the renter's receipt, if there is one. */
  receipt?: string;
  undo: (one: Booking["payments"][number]) => ReactNode;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {of.map((one) => (
        <li key={one.id} className="flex items-center gap-3 py-2.5 text-row">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{names[one.type]}</p>
            <p className="text-grey">
              {methodName(one.method)}, {when(one.created_at)}
            </p>
            {one.type === "reservation_fee" && receipt && (
              <SeeReceipt link={receipt} />
            )}
          </div>
          <p className="font-semibold">{formatPeso(one.amount)}</p>
          {undo(one)}
        </li>
      ))}
    </ul>
  );
}

function Payments({ booking, canChange }: { booking: Booking; canChange: boolean }) {
  const { id, status, money, total_days } = booking;
  const records = booking.payments.filter((one) => ["reservation_fee", "balance", "refund"].includes(one.type));
  const going = ["confirmed", "active", "completed"].includes(status);
  return (
    <Card title="Payments">
      <dl className="space-y-2 text-row">
        <Line label={`Rent, ${total_days} ${total_days === 1 ? "day" : "days"}`}>{formatPeso(booking.base_rent_total)}</Line>
        {booking.surcharge_total > 0 && <Line label="Out-of-town charge">{formatPeso(booking.surcharge_total)}</Line>}
        <Line label="Total" strong>
          {formatPeso(booking.grand_total)}
        </Line>
        {!going && status !== "cancelled" && <Line label="To reserve">{formatPeso(booking.reservation_fee)}</Line>}
      </dl>
      {records.length > 0 && (
        <Records
          of={records}
          receipt={booking.receipt_sent_at ? photoLink(id, "receipt") : undefined}
          undo={(one) =>
            canChange &&
            (one.type === "refund" || (one.type === "balance" && going)) && (
              <UndoPayment
                payment={one.id}
                text={`Use this if it was recorded by mistake. The ${formatPeso(one.amount)} will show as not ${one.type === "refund" ? "sent" : "paid"} yet.`}
              />
            )
          }
        />
      )}
      {going && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-card">{money.toPay > 0 ? `Left to pay: ${formatPeso(money.toPay)}` : "Fully paid"}</p>
          {canChange && money.toPay > 0 && <Record kind="balance" booking={id} amount={money.toPay} />}
        </div>
      )}
    </Card>
  );
}

function Deposit({ booking, canChange }: { booking: Booking; canChange: boolean }) {
  const { id, status, money, deposit_returned_at, deposit_kept } = booking;
  const records = booking.payments.filter((one) => one.type === "deposit" || one.type === "deposit_refund");
  const canCollect = status === "confirmed" || status === "active";
  if (!booking.security_deposit || (!canCollect && !records.length)) return null;
  return (
    <Card title="Security deposit">
      {records.length > 0 && (
        <Records
          of={records}
          undo={(one) =>
            canChange &&
            one.type === "deposit" &&
            !deposit_returned_at && (
              <UndoPayment
                payment={one.id}
                text={`Use this if it was recorded by mistake. The ${formatPeso(one.amount)} will show as not received yet.`}
              />
            )
          }
        />
      )}
      {deposit_kept > 0 && (
        <p className="break-words">
          You kept {formatPeso(deposit_kept)}. Reason: {booking.deposit_kept_reason}
        </p>
      )}
      {deposit_returned_at ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-card">{deposit_kept > 0 ? "Settled" : "Returned in full"}</p>
          {canChange && <UndoDepositReturn booking={id} />}
        </div>
      ) : (
        <>
          <p>
            {!money.deposit
              ? `Collect ${formatPeso(booking.security_deposit)} at pickup. You give it back when the car returns.`
              : status === "cancelled"
                ? `This booking was cancelled, so give the ${formatPeso(money.deposit)} deposit back.`
                : status === "completed"
                  ? "The car is back, so give the deposit back too. You can keep a part, such as for damage."
                  : "Give it back when the car returns. You can keep a part, such as for damage."}
          </p>
          {canChange && (
            <div className="flex flex-col gap-2 sm:flex-row">
              {canCollect && money.depositToPay > 0 && <Record kind="deposit" booking={id} amount={money.depositToPay} />}
              {money.deposit > 0 && <ReturnDeposit booking={id} amount={money.deposit} />}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

async function OneBooking({ params }: Props) {
  const [booking, { canChange }] = await Promise.all([getBooking((await params).id), getShop()]);
  const { id, status, car, reservation_fee, refund_until } = booking;
  return (
    <>
      {!canChange && (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="info">Your shop is locked. You can look at bookings, but not change them.</Notice>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <NextStep booking={booking} canChange={canChange} />
          <Payments booking={booking} canChange={canChange} />
          <Deposit booking={booking} canChange={canChange} />
        </div>
        <div className="space-y-4">
          <Card title="Renter">
            <dl className="space-y-2 text-row">
              <Line label="Name">{booking.customer_name}</Line>
              <Line label="Mobile">
                <a
                  href={`tel:${booking.customer_phone}`}
                  className="-my-3 inline-flex min-h-11 items-center font-bold text-brand-strong underline underline-offset-4"
                >
                  {booking.customer_phone.replace(/^(\d{4})(\d{3})/, "$1 $2 ")}
                </a>
              </Line>
              {booking.customer_social_or_email && (
                <Line label="Facebook or email">{booking.customer_social_or_email}</Line>
              )}
            </dl>
            {booking.hasIdPhoto && (
              <div>
                <p className="mb-1.5 text-row font-semibold">
                  {booking.drive_option === "self_drive" ? "Driver's license" : "Valid ID"}
                </p>
                <PrivatePhoto booking={id} kind="id" alt="ID photo" className="max-h-56" />
              </div>
            )}
            {booking.id_photo_deleted_at && (
              <p className="text-row text-grey">
                The ID photo was deleted on {formatDate(new Date(booking.id_photo_deleted_at))}. {idPhotosKept}
              </p>
            )}
          </Card>
          <Card title="Trip">
            <div className="flex items-center gap-4">
              <CarPicture car={car} className="h-18 w-28 rounded-field" />
              <div className="min-w-0">
                <p className="text-card break-words">{car.name_model}</p>
                <p className="text-row text-grey">{car.plate_number}</p>
              </div>
            </div>
            <dl className="space-y-2 text-row">
              {car.branch && <Line label="Branch">{car.branch.name}</Line>}
              <Line label="Pickup">{when(booking.pickup_at)}</Line>
              <Line label="Return">{when(booking.return_at)}</Line>
              <Line label="Trip">
                {drives[booking.drive_option]}, {scopes[booking.trip_scope].toLowerCase()}
              </Line>
              <Line label="Going to">{booking.destination}</Line>
              <Line label="Booked on">{when(booking.created_at)}</Line>
            </dl>
          </Card>
          {(canChange || booking.admin_notes) && (
            <Card title="Notes">
              {canChange ? (
                <Note booking={id} note={booking.admin_notes} />
              ) : (
                <p className="break-words whitespace-pre-line">{booking.admin_notes}</p>
              )}
            </Card>
          )}
          {canChange && (status === "held" || status === "confirmed") && (
            <Cancel
              booking={id}
              fee={status === "confirmed" ? reservation_fee : null}
              rule={
                booking.refundable
                  ? `Your rule: refund if cancelled before ${when(refund_until!)}.`
                  : "Your rule: no refund at this point."
              }
            />
          )}
        </div>
      </div>
    </>
  );
}

const Name = async ({ params }: Props) => (await getBooking((await params).id)).customer_name;

async function Status({ params }: Props) {
  const { code, status } = await getBooking((await params).id);
  return (
    <span className="flex flex-wrap items-center gap-3">
      {code}
      <BookingBadge status={status} />
    </span>
  );
}

export default function Page({ params }: Props) {
  return (
    <PageFrame
      title={
        <Suspense>
          <Name params={params} />
        </Suspense>
      }
      below={
        <Suspense>
          <Status params={params} />
        </Suspense>
      }
      back={{ href: "/dashboard/bookings" }}
    >
      <Newest />
      <Suspense fallback={<Loading rows={6} />}>
        <OneBooking params={params} />
      </Suspense>
    </PageFrame>
  );
}
