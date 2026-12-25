"use client";

import Link from "next/link";
import { useEffect, useRef, type ComponentProps } from "react";
import { looks } from "@/components/badge";
import { bookingLooks } from "@/components/booking-badge";
import { PopUpForm } from "@/components/pop-up-form";
import { SmallIcon } from "@/components/small-icon";
import { unblockDates } from "@/lib/calendar/actions";
import type { Bar } from "@/lib/calendar/calendar";
import { place } from "@/lib/calendar/lanes";
import { reasons } from "@/lib/calendar/words";
import { daysOf, formatDate, formatDateTime, fromManila, weekday, weekdays } from "@/lib/date";

type Row = { id: string; name: string; note?: string; lanes: Bar[][] };

const bar =
  "flex h-11 w-full min-w-0 items-center overflow-clip rounded-field text-left text-small font-semibold hover:brightness-95";
export const blockedLook =
  "border border-field bg-[repeating-linear-gradient(135deg,var(--color-white)_0_6px,var(--color-grey-100)_6px_12px)] text-grey-700";

/**
 * In the middle of the bar, or as close to it as the screen shows. The first word is
 * enough on a short bar, so a trip of one day still says who it is.
 */
function Words({ icon, children }: { icon: ComponentProps<typeof SmallIcon>["name"]; children: string }) {
  const [first, ...rest] = children.split(" ");
  return (
    <span className="sticky right-1 left-31 mx-auto flex max-w-full min-w-0 flex-col items-center px-1 sm:left-51">
      <SmallIcon name={icon} className="size-3.5" />
      <span className="max-w-[min(100%,10rem)] truncate">
        {first}
        <span className="hidden @min-[14rem]:inline"> {rest.join(" ")}</span>
      </span>
    </span>
  );
}

const dates = (one: Bar) => `${formatDateTime(new Date(one.from))} to ${formatDateTime(new Date(one.until))}`;

function OneBar({ of, car, canChange }: { of: Bar; car: string; canChange: boolean }) {
  if (of.kind === "booking") {
    const { look, icon, children } = bookingLooks[of.status];
    return (
      <Link
        href={`/dashboard/bookings/${of.id}`}
        aria-label={`${of.name}, ${of.late ? "not back yet" : children}, ${dates(of)}`}
        title={of.name}
        className={`${bar} ${looks[look]}`}
      >
        <Words icon={of.late ? "warning" : icon}>{of.name}</Words>
      </Link>
    );
  }
  return (
    <PopUpForm
      button={<Words icon="wrench">{reasons[of.why]}</Words>}
      buttonStyle={`${bar} ${blockedLook}`}
      title={reasons[of.why]}
      yes={canChange ? "Remove block" : undefined}
      yesLook="final"
      done="Block removed"
      action={unblockDates}
    >
      <input type="hidden" name="block" value={of.id} />
      <dl className="space-y-2 text-row">
        {Object.entries({
          Car: car,
          From: formatDateTime(new Date(of.from)),
          Until: formatDateTime(new Date(of.until)),
          ...(of.note && { Note: of.note }),
        }).map(([label, text]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-grey">{label}</dt>
            <dd className="min-w-0 text-right font-semibold break-words">{text}</dd>
          </div>
        ))}
      </dl>
      {canChange && <p className="text-row text-grey">Remove it, and renters can book the car on these dates again.</p>}
    </PopUpForm>
  );
}

/** One row per car, one column per day. The car names and the days stay in view while you scroll. */
export function Month({
  month,
  day,
  period,
  today,
  rows,
  canChange,
}: {
  month: string;
  /** Opens at this day, else at today. */
  day?: string;
  period: { from: number; until: number };
  today: string;
  rows: Row[];
  canChange: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef("");
  const days = daysOf(month);

  // The day before stays in view too. Not again when you come back from a booking.
  const first = day ?? (today.startsWith(month) ? today : `${month}-01`);
  useEffect(() => {
    if (!box.current || shown.current === first) return;
    shown.current = first;
    box.current.scrollLeft = (Number(first.slice(8)) - 2) * 44;
  }, [first]);

  const column = "sticky left-0 z-2 w-30 shrink-0 border-r border-line bg-white px-3 sm:w-50 sm:px-4";
  return (
    <div
      ref={box}
      tabIndex={0}
      role="region"
      aria-label="Cars and days"
      className="max-h-[75dvh] overflow-auto overscroll-x-contain"
    >
      <div className="w-max min-w-full">
        <div className="sticky top-0 z-3 flex border-b border-line bg-white">
          <div className={`${column} flex items-end pb-2 text-small font-semibold text-grey`}>Car</div>
          <div className="flex flex-1">
            {days.map((day) => (
              <div
                key={day}
                aria-current={day === today ? "date" : undefined}
                aria-label={formatDate(fromManila(`${day}T00:00`))}
                className="grid w-11 flex-1 justify-items-center gap-0.5 pt-2 pb-1.5 text-small"
              >
                <span className="text-grey">{weekdays[weekday(day)]}</span>
                <span
                  className={`grid h-7 min-w-7 place-items-center rounded-full font-bold ${day === today ? "bg-blue-700 text-white" : ""}`}
                >
                  {Number(day.slice(8))}
                </span>
              </div>
            ))}
          </div>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((car) => (
            <li key={car.id} className="flex">
              <div className={`${column} flex flex-col justify-center py-2`}>
                <span className="line-clamp-2 text-small font-semibold break-words sm:text-row">{car.name}</span>
                {car.note && <span className="truncate text-small text-grey">{car.note}</span>}
              </div>
              <div className="relative flex-1">
                <div aria-hidden className="absolute inset-0 flex">
                  {days.map((day) => (
                    <span
                      key={day}
                      className={`w-11 flex-1 border-r border-line ${day === today ? "bg-blue-100/60" : ""}`}
                    />
                  ))}
                </div>
                <div className="relative space-y-1 py-2">
                  {(car.lanes.length ? car.lanes : [[]]).map((lane, i) => (
                    <div key={i} className="relative h-11">
                      {lane.map((one) => (
                        <div key={one.id} className="@container absolute inset-y-0 px-px" style={place(one, period)}>
                          <OneBar of={one} car={car.name} canChange={canChange} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
