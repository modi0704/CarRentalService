import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { looks } from "@/components/badge";
import { bookingLooks } from "@/components/booking-badge";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { SmallIcon } from "@/components/small-icon";
import { getMonth, thisMonth } from "@/lib/calendar/calendar";
import { daysOf, formatMonth, moveMonth } from "@/lib/date";
import { getBranches } from "@/lib/shop/branches";
import { getShop } from "@/lib/shop/shop";
import { Move } from "../move";
import { PageFrame } from "../page-frame";
import { Month } from "./month";

export const metadata: Metadata = { title: "Calendar" };

type Props = PageProps<"/dashboard/calendar">;

/** "2026-12-27" */
const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^20\d\d-(0[1-9]|1[0-2])-\d\d$/.test(value) && daysOf(value.slice(0, 7)).includes(value);

const marks = [
  ...(["held", "payment_submitted", "confirmed", "active", "completed"] as const).map((status) => bookingLooks[status]),
  { look: "blocked", icon: "wrench", children: "Blocked" },
] as const;

async function Calendar({ searchParams }: Pick<Props, "searchParams">) {
  const search = await searchParams;
  const now = await thisMonth();
  const day = isDay(search.day) ? search.day : undefined;
  const month = day?.slice(0, 7) ?? (isDay(`${search.month}-01`) ? String(search.month) : now);
  const [{ cars, period, today }, { canChange }, branches] = await Promise.all([getMonth(month), getShop(), getBranches()]);
  const branch = branches.find((one) => one.id === search.branch)?.id;
  const shown = branch ? cars.filter((car) => car.branch?.id === branch) : cars;
  const link = (to: { month?: string; branch?: string }) => {
    const query = new URLSearchParams(Object.entries({ month, branch, ...to }).filter((one): one is [string, string] => !!one[1]));
    return `/dashboard/calendar?${query}`;
  };
  const monthLink = (to: string) => (isDay(`${to}-01`) ? link({ month: to }) : undefined);

  if (!cars.length)
    return (
      <EmptyState icon="calendar" title="Nothing on the calendar yet" text="Add a car to see the days it is booked.">
        {canChange && <ButtonLink href="/dashboard/cars/new">Add a car</ButtonLink>}
      </EmptyState>
    );

  return (
    <section className="overflow-hidden rounded-card border border-line bg-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line p-2 sm:px-3">
        <div className="flex flex-1 items-center">
          <Move to={monthLink(moveMonth(month, -1))} label="Month before" back />
          <h2 aria-live="polite" className="min-w-36 text-center text-card">
            {formatMonth(month)}
          </h2>
          <Move to={monthLink(moveMonth(month, 1))} label="Next month" />
          {month !== now && (
            <Link
              href={link({ month: undefined })}
              replace
              scroll={false}
              className="ml-1 inline-flex min-h-11 items-center px-2 text-row font-bold text-blue-700 underline-offset-4 hover:underline"
            >
              Today
            </Link>
          )}
        </div>
        {canChange && (
          <ButtonLink href="/dashboard/calendar/block" look="second" className="w-full min-h-11! sm:w-auto">
            Block dates
          </ButtonLink>
        )}
      </div>
      {branches.length > 1 && (
        <nav aria-label="Branches" className="flex gap-2 overflow-x-auto border-b border-line px-4 py-2.5 [scrollbar-width:none]">
          {[{ id: undefined, name: "All branches" }, ...branches].map(({ id, name }) => (
            <Link
              key={id ?? "all"}
              href={link({ branch: id })}
              replace
              scroll={false}
              aria-current={id === branch ? "true" : undefined}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-field px-4 text-row font-semibold hover:bg-page aria-[current=true]:border-blue-700 aria-[current=true]:bg-blue-100 aria-[current=true]:text-blue-700"
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      <Month
        month={month}
        day={day}
        period={period}
        today={today}
        canChange={canChange}
        rows={shown.map(({ id, name_model, plate_number, lanes }) => ({
          id,
          name: name_model,
          note: plate_number ?? undefined,
          lanes,
        }))}
      />
      {!shown.length && <p className="px-5 py-8 text-center text-grey">No cars at this branch.</p>}
      <ul aria-label="What the colors mean" className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line p-4 text-small text-grey">
        {marks.map(({ look, icon, children }) => (
          <li key={children} className="flex items-center gap-1.5">
            <span className={`grid size-6 place-items-center rounded-full ${look === "blocked" ? looks.white : looks[look]}`}>
              <SmallIcon name={icon} className="size-3.5" />
            </span>
            {children}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame title="Calendar" remember>
      <Newest every={60} />
      <Suspense fallback={<Loading rows={5} />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
