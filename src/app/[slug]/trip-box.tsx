"use client";

import { DatesBox } from "@/components/dates-box";
import type { RenterCar } from "@/lib/booking/shop";
import { drives, scopes, type Trip } from "@/lib/booking/trip";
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
  return (
    <div className={`grid gap-3 ${wide ? "lg:grid-cols-[1.3fr_1fr_1fr] lg:items-center" : ""}`}>
      <DatesBox dates={trip} setDates={(dates) => setTrip({ ...trip, ...dates })} now={now} busy={busy} />
      {offered.length > 1 && (
        <Pick label="Driver" options={drives} value={trip.drive} onChange={(drive) => setTrip({ ...trip, drive })} />
      )}
      <Pick label="Where to" options={scopes} value={trip.scope} onChange={(scope) => setTrip({ ...trip, scope })} />
    </div>
  );
}
