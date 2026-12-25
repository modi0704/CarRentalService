"use client";

import { useState } from "react";
import type { Busy, Dates } from "@/lib/booking/trip";
import { formatDate, formatTime, fromManila } from "@/lib/date";
import { DatePicker, wording } from "./date-picker";

/** Shows both dates. Tap it to change them. */
export function DatesBox({
  dates,
  setDates,
  kind = "trip",
  now,
  busy,
}: {
  dates: Dates;
  setDates: (dates: Dates) => void;
  kind?: keyof typeof wording;
  now: Date;
  busy?: Busy[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="grid w-full grid-cols-2 divide-x divide-line rounded-field border border-field py-2.5 text-left hover:bg-page"
      >
        {[
          [wording[kind].from, dates.pickup],
          [wording[kind].until, dates.back],
        ].map(([label, clock]) => (
          <span key={label} className="px-3.5 text-row">
            <span className="block text-small text-grey">{label}</span>
            <span className="block font-bold">{formatDate(fromManila(clock))}</span>
            <span className="block">{formatTime(fromManila(clock))}</span>
          </span>
        ))}
      </button>
      {open && (
        <DatePicker
          dates={dates}
          kind={kind}
          now={now}
          busy={busy}
          onClose={() => setOpen(false)}
          onDone={(next) => {
            setDates(next);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
