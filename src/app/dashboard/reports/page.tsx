import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Loading } from "@/components/loading";
import type { Status } from "@/lib/bookings/bookings";
import { thisMonth } from "@/lib/calendar/calendar";
import { toManila } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { isYear, percent, periodName, readPeriod, rentedText, share, yearOf, type Period } from "@/lib/reports/period";
import { getCarReport, getDepositReport, getReport } from "@/lib/reports/reports";
import { getShop } from "@/lib/shop/shop";
import { Move } from "../move";
import { NotInPlan } from "../not-in-plan";
import { PageFrame } from "../page-frame";
import { Months } from "./months";

export const metadata: Metadata = { title: "Reports" };

type Props = PageProps<"/dashboard/reports">;

const card = "rounded-card border border-line bg-white p-4 sm:p-5";
const link = (period: string | number) => `/dashboard/reports?time=${period}`;

const Line = ({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) => (
  <div className="flex justify-between gap-4">
    <dt className={strong ? "font-semibold" : "text-grey"}>{label}</dt>
    <dd className={`shrink-0 ${strong ? "font-bold" : "font-semibold"}`}>{children}</dd>
  </div>
);

/** How bookings that came in stand now, in words a shop would use. */
const outcomes: [string, Status[]][] = [
  ["Confirmed or completed", ["confirmed", "active", "completed"]],
  ["Waiting for payment", ["held", "payment_submitted"]],
  ["Cancelled", ["cancelled"]],
  ["Not paid in time", ["expired"]],
];

async function Money({ period, now }: { period: Period; now: string }) {
  const [{ months, received, refunded, earned, bookings }, shop] = await Promise.all([getReport(period), getShop()]);
  const year = yearOf(period);
  const first = yearOf(toManila(new Date(shop.created_at)));
  const all = Object.values(bookings).reduce((sum, count) => sum + count, 0);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className={`${card} space-y-4`}>
        <div className="-mt-1 -ml-2 flex items-center justify-between">
          <div className="flex items-center">
            <Move to={year > first ? link(year - 1) : undefined} label="Year before" back />
            <p className="min-w-14 text-center text-card">{year}</p>
            <Move to={year < yearOf(now) ? link(year + 1) : undefined} label="Next year" />
          </div>
          <Link
            href={link(year)}
            replace
            scroll={false}
            aria-current={isYear(period) ? "true" : undefined}
            className="inline-flex min-h-11 items-center rounded-full border border-field px-4 text-row font-semibold hover:bg-page aria-[current=true]:border-blue-700 aria-[current=true]:bg-blue-100 aria-[current=true]:text-blue-700"
          >
            Whole year
          </Link>
        </div>
        <div aria-live="polite">
          <h2 className="text-row text-grey">Earned in {periodName(period)}</h2>
          <p className="text-title">{formatPeso(earned)}</p>
          {refunded > 0 && (
            <p className="text-row text-grey">
              {formatPeso(received)} received, {formatPeso(refunded)} sent back
            </p>
          )}
        </div>
        <Months months={months} period={period} thisMonth={now} />
        <p className="text-row text-grey">Reservation fees and payments, on the day you got them. Deposits aren&apos;t counted.</p>
      </section>
      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="text-row text-grey">New bookings in {periodName(period)}</h2>
          <p className="text-title">{all}</p>
        </div>
        {all > 0 && (
          <dl className="space-y-2 border-t border-line pt-3 text-row">
            {outcomes.map(([label, statuses]) => {
              const count = statuses.reduce((sum, status) => sum + (bookings[status] ?? 0), 0);
              return (
                count > 0 && (
                  <Line key={label} label={label}>
                    {count}
                  </Line>
                )
              );
            })}
          </dl>
        )}
      </section>
    </div>
  );
}

/** How much of the time something was rented out. */
const Meter = ({ part }: { part: number }) => (
  <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-blue-100">
    <span className="block h-full rounded-full bg-blue-700" style={{ width: percent(part) }} />
  </span>
);

function Row({ name, note, earned, out, days, trips }: {
  name: string;
  note?: string;
  earned: number;
  out: number;
  days: number;
  trips?: number;
}) {
  const part = share(out, days);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <p className="font-semibold break-words">{name}</p>
        {note && <p className="truncate text-row text-grey">{note}</p>}
      </div>
      <p className="text-right text-card">{formatPeso(earned)}</p>
      <div className="col-span-2">
        <Meter part={part} />
        <p className="mt-1 flex flex-wrap justify-between gap-x-3 text-small text-grey">
          <span>
            {rentedText(out, days)}
            {!!trips && `, ${trips} ${trips === 1 ? "trip" : "trips"}`}
          </span>
          {days >= 1 && <span className="font-semibold text-ink">{percent(part)}</span>}
        </p>
      </div>
    </li>
  );
}

async function Cars({ period }: { period: Period }) {
  const { rows, all, branches } = await getCarReport(period);
  if (!rows.length) return null;
  return (
    <>
      {branches.length > 0 && (
        <section className="rounded-card border border-line bg-white">
          <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Each branch in {periodName(period)}</h2>
          <ul className="divide-y divide-line">
            {branches.map((one) => (
              <Row key={one.name} name={one.name} earned={one.earned} out={one.days_out} days={one.days} />
            ))}
          </ul>
        </section>
      )}
      <section className="rounded-card border border-line bg-white">
        <div className="px-4 pt-4 pb-1 sm:px-5">
          <h2 className="text-section">Each car in {periodName(period)}</h2>
          <p className="text-row text-grey">
            {all.days < 1
              ? "Your cars were in use for less than a day."
              : `Together your cars were rented out ${percent(share(all.days_out, all.days))} of the time.`}
          </p>
        </div>
        <ul className="divide-y divide-line">
          {rows.map(({ car, earned, trips, days_out, days }) => (
            <Row
              key={car.id}
              name={car.name_model}
              note={[car.plate_number, car.branch?.name, car.archived_at && "Archived"].filter(Boolean).join(" · ")}
              earned={earned}
              out={days_out}
              days={days}
              trips={trips}
            />
          ))}
        </ul>
      </section>
    </>
  );
}

async function Deposits({ period }: { period: Period }) {
  const { received, returned, kept, held, renters } = await getDepositReport(period);
  const { usual_deposit } = await getShop();
  if (usual_deposit === null && !(received || returned || kept || held)) return null;
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-section">Security deposits</h2>
      <div>
        <p className="text-row text-grey">You have now</p>
        <p className="text-title">{formatPeso(held)}</p>
        {renters > 0 && (
          <p className="text-row text-grey">
            From {renters} {renters === 1 ? "renter" : "renters"}. You give it back after the trip.
          </p>
        )}
      </div>
      <dl className="space-y-2 border-t border-line pt-4 text-row">
        <Line label={`Received in ${periodName(period)}`}>{formatPeso(received)}</Line>
        <Line label="Returned">{formatPeso(returned)}</Line>
        <Line label="Kept, such as for damage">{formatPeso(kept)}</Line>
      </dl>
    </section>
  );
}

async function Report({ searchParams }: Pick<Props, "searchParams">) {
  const now = await thisMonth();
  const period = readPeriod((await searchParams).time, now);
  const { has, isOwner } = await getShop();
  return (
    <>
      <Money period={period} now={now} />
      {has.advanced_reports ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-4">
            <Cars period={period} />
          </div>
          <Deposits period={period} />
        </div>
      ) : (
        <NotInPlan
          title="See what each car earns"
          text="Money and days rented for each car, and your deposits."
          plan="Business"
          isOwner={isOwner}
        />
      )}
    </>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame title="Reports" back={{ href: "/dashboard" }} remember>
      <Suspense fallback={<Loading rows={5} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
