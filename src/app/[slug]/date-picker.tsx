"use client";

import { useId, useState } from "react";
import { SmallIcon } from "@/components/small-icon";
import { FieldNote } from "@/components/field";
import { usePopUp } from "@/components/pop-up";
import { busyUntil, datesProblem, isFullDay, lastDay, tripDays, type Trip } from "@/lib/booking/trip";
import type { RenterCar } from "@/lib/booking/shop";
import { addDays, formatDate, formatDateTime, formatTime, fromManila, toManila } from "@/lib/date";

type Dates = Pick<Trip, "pickup" | "back">;

const allTimes = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayText = (day: string) => formatDate(fromManila(`${day}T00:00`));
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

const monthStart = (month: string) => new Date(`${month}-01T00:00Z`);
const moveMonth = (month: string, by: number) => {
  const date = monthStart(month);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
};
const daysOf = (month: string) => {
  const days: string[] = [];
  for (let day = `${month}-01`; day.startsWith(month); day = addDays(day, 1)) days.push(day);
  return days;
};

/** Pickup and return in one calendar: tap the first day, then the last day. */
export function DatePicker({
  trip,
  now,
  busy = [],
  onDone,
  onClose,
}: {
  trip: Trip;
  now: Date;
  /** Booked times, when it's about one car. */
  busy?: RenterCar["busy"];
  onDone: (dates: Dates) => void;
  onClose: () => void;
}) {
  const box = usePopUp({ openNow: true });
  const title = useId();
  const clock = toManila(now);
  const today = clock.slice(0, 10);
  const last = lastDay(now);

  const [pickupDay, setPickupDay] = useState(trip.pickup.slice(0, 10));
  const [backDay, setBackDay] = useState<string | undefined>(trip.back.slice(0, 10));
  const [pickupTime, setPickupTime] = useState(trip.pickup.slice(11));
  const [backTime, setBackTime] = useState(trip.back.slice(11));
  const [month, setMonth] = useState(pickupDay.slice(0, 7));

  // Only times that are possible. If the chosen one isn't anymore, take one that is.
  const pickupTimes = allTimes.filter((time) => `${pickupDay}T${time}` >= clock);
  const from = pickupTimes.includes(pickupTime) ? pickupTime : pickupTimes[0];
  const backTimes = backDay === pickupDay ? allTimes.filter((time) => time > from) : allTimes;
  const until = backTimes.includes(backTime)
    ? backTime
    : (backTimes.find((time) => time >= "17:00") ?? backTimes.at(-1));

  const dates = backDay && until ? { pickup: `${pickupDay}T${from}`, back: `${backDay}T${until}` } : undefined;
  const taken = dates && busyUntil(busy, dates);
  const problem =
    dates &&
    (datesProblem(dates, now) ??
      (taken && `Already booked on these dates. Free again on ${formatDateTime(fromManila(taken))}.`));

  const days = dates && !problem ? tripDays(dates) : 0;
  // A return just past the full day costs a whole day more. Say so.
  const cheaper = dates && days > 1 ? toManila(new Date(+fromManila(dates.pickup) + (days - 1) * 86_400_000)) : undefined;
  const late = cheaper ? +fromManila(dates!.back) - +fromManila(cheaper) : Infinity;
  const hint = !dates
    ? "Now choose the day you return the car."
    : cheaper && late <= 3 * 3_600_000
      ? `Return by ${formatTime(fromManila(cheaper))} to pay for ${days - 1} ${days === 2 ? "day" : "days"} only.`
      : "Every 24 hours is 1 day.";

  const canPick = (day: string) =>
    day <= last && !isFullDay(busy, day) && (day > today || (day === today && `${day}T23:30` >= clock));
  const pick = (day: string) => {
    if (backDay || day < pickupDay) {
      setPickupDay(day);
      setBackDay(undefined);
    } else setBackDay(day);
  };

  const arrow = "grid size-11 place-items-center rounded-field text-brand-strong hover:bg-page disabled:text-line";
  const time = (label: string, value: string | undefined, options: string[], onChange: (time: string) => void) => (
    <span className="relative mt-1.5 block">
      <select
        aria-label={`${label} time`}
        value={value}
        disabled={!value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-field border border-field bg-white pr-8 pl-3 text-body disabled:bg-page"
      >
        {options.map((one) => (
          <option key={one} value={one}>
            {formatTime(fromManila(`${today}T${one}`))}
          </option>
        ))}
      </select>
      <SmallIcon name="next" className="pointer-events-none absolute top-3.5 right-3 size-4 rotate-90 text-grey" />
    </span>
  );

  return (
    <dialog
      ref={box}
      aria-labelledby={title}
      onClose={(e) => !e.currentTarget.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 max-h-[94dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-sheet bg-white text-ink backdrop:bg-ink/50 sm:my-auto sm:rounded-sheet"
    >
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-center justify-between">
          <h2 id={title} className="text-section">
            Pickup and return
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => box.current?.close()}
            className="-mr-2 grid size-11 place-items-center rounded-field text-grey hover:bg-page"
          >
            <SmallIcon name="plus" className="size-5 rotate-45" />
          </button>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-3">
          <div>
            <p className="text-small text-grey">Pickup</p>
            <p className="font-semibold">{dayText(pickupDay)}</p>
            {time("Pickup", from, pickupTimes, setPickupTime)}
          </div>
          <div>
            <p className="text-small text-grey">Return</p>
            <p className={backDay ? "font-semibold" : "text-grey"}>{backDay ? dayText(backDay) : "Choose a day"}</p>
            {time("Return", backDay && until, backTimes, setBackTime)}
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            aria-label="Month before"
            disabled={month <= today.slice(0, 7)}
            onClick={() => setMonth(moveMonth(month, -1))}
            className={arrow}
          >
            <SmallIcon name="next" className="size-4 rotate-180" />
          </button>
          <h3 aria-live="polite" className="font-bold">
            {monthName.format(monthStart(month))}
          </h3>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= last.slice(0, 7)}
            onClick={() => setMonth(moveMonth(month, 1))}
            className={arrow}
          >
            <SmallIcon name="next" className="size-4" />
          </button>
        </div>
        <div className="grid min-h-72 grid-cols-7 content-start gap-y-1 text-center">
          {weekdays.map((name) => (
            <span key={name} aria-hidden className="py-1 text-small text-grey">
              {name}
            </span>
          ))}
          {daysOf(month).map((day, i) => {
            const isEnd = day === pickupDay || day === backDay;
            const inside = backDay && day >= pickupDay && day <= backDay;
            const booked = day >= today && isFullDay(busy, day);
            return (
              <span
                key={day}
                style={i ? undefined : { gridColumnStart: monthStart(month).getUTCDay() + 1 }}
                className={`${inside ? "bg-brand-soft" : ""} ${day === pickupDay ? "rounded-l-field" : ""} ${day === backDay ? "rounded-r-field" : ""}`}
              >
                <button
                  type="button"
                  disabled={!canPick(day)}
                  aria-pressed={isEnd}
                  aria-label={`${dayText(day)}${booked ? ", booked" : ""}`}
                  onClick={() => pick(day)}
                  className={`h-11 w-full rounded-field text-row font-semibold ${
                    isEnd
                      ? "bg-brand text-brand-text"
                      : `not-disabled:hover:bg-brand-soft disabled:font-normal disabled:text-field ${booked ? "line-through" : ""}`
                  }`}
                >
                  {Number(day.slice(8))}
                </button>
              </span>
            );
          })}
        </div>
      </div>
      <div className="sticky bottom-0 border-t border-line bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
        <div role="status" className="min-h-10">
          <FieldNote error={problem} hint={hint} />
        </div>
        <button
          type="button"
          disabled={!days}
          onClick={() => dates && onDone(dates)}
          className="mt-2 min-h-12 w-full rounded-field bg-button px-5 font-bold text-button-text hover:bg-button-pressed disabled:bg-line disabled:text-grey"
        >
          {days ? `Done, ${days} ${days === 1 ? "day" : "days"}` : "Done"}
        </button>
      </div>
    </dialog>
  );
}
