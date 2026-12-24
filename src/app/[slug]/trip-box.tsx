"use client";

import { useState } from "react";
import type { RenterCar } from "@/lib/booking/shop";
import { drives, scopes, type Trip } from "@/lib/booking/trip";
import { formatDate, formatTime, fromManila } from "@/lib/date";
import { DatePicker } from "./date-picker";
import { Pick } from "./pick";

export type TripState = { trip: Trip; setTrip: (trip: Trip) => void; offered: Trip["drive"][] };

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
