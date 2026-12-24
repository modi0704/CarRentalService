import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BookingBadge } from "@/components/booking-badge";
import { ButtonLink } from "@/components/button";
import { CarPicture } from "@/components/car-picture";
import { CopyButton } from "@/components/copy-button";
import { Loading } from "@/components/loading";
import { getMyBooking, getShopPage } from "@/lib/booking/shop";
import { drives, scopes } from "@/lib/booking/trip";
import { formatDateTime } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { Footer } from "../footer";
import { Lines } from "../lines";
import { MessageLink } from "../message-link";
import { PriceList } from "../price-list";

type Props = PageProps<"/[slug]/booking">;

export const metadata: Metadata = { title: { absolute: "My booking" }, robots: { index: false } };

const card = "space-y-4 rounded-card border border-line bg-white p-4 sm:p-5";

async function Booking({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [shop, booking] = await Promise.all([getShopPage(slug), getMyBooking(slug)]);
  if (!booking) redirect(`/${slug}`);
  const { status, reservation_fee, grand_total } = booking;
  const [title, text] =
    status === "held"
      ? [
          "The car is reserved for you",
          `Pay ${formatPeso(reservation_fee)} before ${formatDateTime(new Date(booking.hold_expires_at))} to keep it.`,
        ]
      : status === "expired"
        ? ["Time to pay ran out", "This booking wasn't paid in time, so other renters can book the car again."]
        : ["Your booking", shop.name];

  return (
    <>
      <div className="on-brand bg-brand text-brand-text">
        <div className="mx-auto max-w-160 px-4 pt-6 pb-16 sm:px-6">
          <BookingBadge status={status} />
          <h1 className="mt-3 text-title">{title}</h1>
          <p className="mt-1 opacity-85">{text}</p>
        </div>
      </div>
      <div className="mx-auto -mt-10 max-w-160 space-y-4 px-4 sm:px-6">
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-row text-grey">Booking number</h2>
              <p className="text-section">{booking.code}</p>
            </div>
            <CopyButton text={booking.code}>Copy</CopyButton>
          </div>
          {status === "held" && (
            <>
              <p className="text-row text-grey">
                Keep this number.{" "}
                {shop.messenger_url
                  ? "Send it to the shop on Messenger and ask how to pay."
                  : "The shop will ask for it when you pay."}
              </p>
              {shop.messenger_url && (
                <ButtonLink href={shop.messenger_url} target="_blank" rel="noopener" className="w-full">
                  Message the shop to pay
                </ButtonLink>
              )}
            </>
          )}
          {status === "expired" && (
            <ButtonLink href={`/${slug}`} className="w-full">
              See all cars
            </ButtonLink>
          )}
        </section>
        <section className={card}>
          <div className="flex items-center gap-4">
            <CarPicture car={booking} className="h-18 w-28 rounded-field" />
            <div className="min-w-0">
              <h2 className="text-card break-words">{booking.name_model}</h2>
              <p className="text-row text-grey">{shop.name}</p>
            </div>
          </div>
          <Lines
            of={{
              Pickup: formatDateTime(new Date(booking.pickup_at)),
              Return: formatDateTime(new Date(booking.return_at)),
              Trip: `${drives[booking.drive_option]}, ${scopes[booking.trip_scope].toLowerCase()}`,
              "Going to": booking.destination,
            }}
          />
        </section>
        <section className={card}>
          <PriceList
            price={{
              days: booking.total_days,
              rent: booking.base_rent_total,
              outOfTown: booking.surcharge_total,
              total: grand_total,
              payNow: reservation_fee,
              payLater: grand_total - reservation_fee,
              deposit: booking.security_deposit,
            }}
          />
        </section>
        {status !== "held" && shop.messenger_url && (
          <MessageLink href={shop.messenger_url} className="w-full">
            Message the shop
          </MessageLink>
        )}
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
      <Footer />
    </main>
  );
}
