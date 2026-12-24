"use client";

import { useState } from "react";
import type { RenterCar } from "@/lib/booking/shop";
import { drives, scopes, type Trip } from "@/lib/booking/trip";
import { formatDate, formatTime, fromManila } from "@/lib/date";
import { DatePicker } from "./date-picker";

export type TripState = { trip: Trip; setTrip: (trip: Trip) => void; offered: Trip["drive"][] };

function Pick<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-field border border-line p-1">
      {(Object.entries(options) as [T, string][]).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-11 rounded-[0.5rem] text-row font-semibold text-grey hover:bg-page aria-pressed:bg-brand-soft aria-pressed:text-brand-strong"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** When, with or without driver, and where to. Everything on the page follows it. */
export function TripBox({
  trip,
  setTrip,
  offered,
  now,
  busy,
  wide,
}: TripState & {
  now: Date;
  busy?: RenterCar["busy"];
  /** One row on a PC. */
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`grid gap-3 ${wide ? "lg:grid-cols-[1.3fr_1fr_1fr] lg:items-center" : ""}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="grid grid-cols-2 divide-x divide-line rounded-field border border-field py-2.5 text-left hover:bg-page"
      >
        {[
          ["Pickup", trip.pickup],
          ["Return", trip.back],
        ].map(([label, clock]) => (
          <span key={label} className="px-3.5 text-row">
            <span className="block text-small text-grey">{label}</span>
            <span className="block font-bold">{formatDate(fromManila(clock))}</span>
            <span className="block">{formatTime(fromManila(clock))}</span>
          </span>
        ))}
      </button>
      {offered.length > 1 && (
        <Pick label="Driver" options={drives} value={trip.drive} onChange={(drive) => setTrip({ ...trip, drive })} />
      )}
      <Pick label="Where to" options={scopes} value={trip.scope} onChange={(scope) => setTrip({ ...trip, scope })} />
      {open && (
        <DatePicker
          trip={trip}
          now={now}
          busy={busy}
          onClose={() => setOpen(false)}
          onDone={(dates) => {
            setTrip({ ...trip, ...dates });
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
