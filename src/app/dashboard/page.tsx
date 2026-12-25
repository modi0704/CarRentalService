import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { CopyButton } from "@/components/copy-button";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { RowLink } from "@/components/row-link";
import { SmallIcon } from "@/components/small-icon";
import { getIncome, getOpenMatters, getToday } from "@/lib/bookings/bookings";
import { getCars } from "@/lib/cars/cars";
import { formatDate, formatDateTime, formatMonth, formatTime } from "@/lib/date";
import { siteUrl } from "@/lib/env";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { OpenMatters } from "./bookings/open-matters";
import { PageFrame } from "./page-frame";
import { PlanBanner } from "./plan/banner";

export const metadata: Metadata = { title: "Home" };

const ShopName = async () => (await getShop()).name;

async function Today() {
  await io(); // the date of this visit, not of the day the app was built
  return <>Today, {formatDate(new Date())}</>;
}

/** What is left to do today. */
async function Numbers() {
  const [{ receipts }, today] = await Promise.all([getOpenMatters(), getToday()]);
  const returns = today.filter((one) => one.status === "active").length;
  const pickups = today.length - returns;
  return (
    <NumberRow
      of={[
        [receipts.length, receipts.length === 1 ? "Receipt to check" : "Receipts to check"],
        [pickups, pickups === 1 ? "Pickup today" : "Pickups today"],
        [returns, returns === 1 ? "Return today" : "Returns today"],
      ]}
    />
  );
}

const NumberRow = ({ of }: { of: [number | undefined, string][] }) => (
  <dl className="mt-5 grid max-w-md grid-cols-3 gap-4">
    {of.map(([count, label]) => (
      <div key={label} className="flex flex-col-reverse justify-end gap-1">
        <dt className="text-small">{label}</dt>
        <dd className="min-h-8.5 text-title text-white">{count}</dd>
      </div>
    ))}
  </dl>
);

const shortcuts = [
  ["/dashboard/bookings", "bookings", "Bookings"],
  ["/dashboard/calendar", "calendar", "Calendar"],
  ["/dashboard/cars", "cars", "Cars"],
  ["/dashboard/calendar/block", "block-dates", "Block dates"],
  ["/dashboard/reports", "reports", "Reports"],
  ["/dashboard/more/team", "team", "Team"],
  ["/dashboard/plan", "plan", "Plan"],
  ["/dashboard/more", "settings", "Settings"],
];

const Shortcuts = () => (
  <ul className="grid grid-cols-4 gap-1 rounded-card border border-line bg-white p-2 sm:grid-cols-8 sm:p-3">
    {shortcuts.map(([href, icon, label]) => (
      <li key={href}>
        <Link
          href={href}
          className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-field text-center text-small font-semibold hover:bg-page"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG */}
          <img src={`/icons/${icon}.svg`} alt="" width={36} height={36} />
          {label}
        </Link>
      </li>
    ))}
  </ul>
);

/** Pickups and returns that still have to happen, the late ones first. */
async function TodayList() {
  const [today, cars] = await Promise.all([getToday(), getCars()]);
  if (!cars.length) return null;
  const date = formatDate(new Date());
  return (
    <section className="overflow-hidden rounded-card border border-line bg-white">
      <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Pickups and returns today</h2>
      {today.length ? (
        <ul className="divide-y divide-line">
          {today.map((one) => {
            const back = one.status === "active";
            const at = new Date(back ? one.return_at : one.pickup_at);
            return (
              <li key={one.id}>
                <Link
                  href={`/dashboard/bookings/${one.id}`}
                  className="flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-page sm:px-5"
                >
                  <span className={`w-18 shrink-0 text-row font-bold ${one.late ? "text-red" : ""}`}>
                    {one.late ? "Late" : formatTime(at)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{one.customer_name}</span>
                    <span className="block truncate text-row text-grey">
                      {back ? "Return" : "Pickup"}, {one.car.name_model}
                      {one.car.branch && ` · ${one.car.branch.name}`}
                    </span>
                    {one.late && (
                      <span className="block text-row text-red">
                        Due {formatDate(at) === date ? `at ${formatTime(at)}` : formatDateTime(at)}
                      </span>
                    )}
                  </span>
                  <SmallIcon name="next" className="size-4 text-grey" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 pt-1 pb-5 text-grey sm:px-5">Nothing left for today.</p>
      )}
    </section>
  );
}

async function Income() {
  const [now, before] = await getIncome();
  return (
    <section className="rounded-card border border-line bg-white p-4 sm:px-5">
      <h2 className="text-row text-grey">Earned in {formatMonth(now.month.slice(0, 7))}</h2>
      <p className="text-title">{formatPeso(now.amount)}</p>
      <p className="mt-1 text-row text-grey">
        {formatMonth(before.month.slice(0, 7))}: {formatPeso(before.amount)}. Deposits aren&apos;t counted.
      </p>
      <Link
        href="/dashboard/reports"
        className="-mb-2 inline-flex min-h-11 items-center text-row font-bold text-blue-700 underline-offset-4 hover:underline"
      >
        See reports
      </Link>
    </section>
  );
}

/** What's still missing before renters can book. Goes away when it's all done. */
async function ToDo() {
  const [shop, cars] = await Promise.all([getShop(), getCars()]);
  const canPay = shop.gcash_number || shop.maya_number || shop.bank_account_number;
  if (!shop.isOwner || (cars.length && canPay && shop.messenger_url)) return null;
  return (
    <section className="overflow-hidden rounded-card border border-line bg-white">
      <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Finish setting up your shop</h2>
      <ul className="divide-y divide-line">
        {!cars.length && (
          <RowLink
            href="/dashboard/cars/new"
            icon="cars"
            title="Add your first car"
            text="Pick a model and set your price"
          />
        )}
        {!canPay && (
          <RowLink
            href="/dashboard/more/payments"
            icon="payment"
            title="Add how renters pay you"
            text="GCash, Maya or bank"
          />
        )}
        {!shop.messenger_url && (
          <RowLink
            href="/dashboard/more/details"
            icon="message"
            title="Add your Messenger"
            text="So renters can message you"
          />
        )}
      </ul>
    </section>
  );
}

/** The link the shop sends to renters. */
async function BookingPage() {
  const { slug } = await getShop();
  const link = `${siteUrl()}/${slug}`;
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card border border-line bg-white p-4 sm:px-5">
      <div className="min-w-0">
        <h2 className="font-semibold">Your booking page</h2>
        <p className="text-row break-all text-grey">{link.replace(/^https?:\/\//, "")}</p>
      </div>
      <div className="-ml-3 flex items-center sm:ml-0">
        <CopyButton text={link}>Copy link</CopyButton>
        <ButtonLink href={`/${slug}`} target="_blank" look="text" className="min-h-11! px-3! text-row">
          Open
        </ButtonLink>
      </div>
    </section>
  );
}

export default function Page() {
  return (
    <PageFrame
      title={
        <Suspense>
          <ShopName />
        </Suspense>
      }
      below={
        <>
          <Suspense>
            <Today />
          </Suspense>
          <Suspense
            fallback={
              <NumberRow
                of={[
                  [undefined, "Receipts to check"],
                  [undefined, "Pickups today"],
                  [undefined, "Returns today"],
                ]}
              />
            }
          >
            <Numbers />
          </Suspense>
        </>
      }
    >
      <Newest every={60} />
      <Suspense>
        <PlanBanner />
      </Suspense>
      <Shortcuts />
      <Suspense>
        <ToDo />
      </Suspense>
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
        <div className="space-y-4">
          <Suspense fallback={<Loading rows={2} />}>
            <OpenMatters only="receipts" />
            <TodayList />
            <OpenMatters only="rest" />
          </Suspense>
        </div>
        <div className="space-y-4">
          <Suspense>
            <Income />
            <BookingPage />
          </Suspense>
        </div>
      </div>
    </PageFrame>
  );
}
