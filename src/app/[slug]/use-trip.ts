"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { RenterCar } from "@/lib/booking/shop";
import { dailyRate, drives, readTrip, tripQuery, type Trip } from "@/lib/booking/trip";

/** The trip lives in the page's address, so links, sharing and the Back button keep it. */
export function useTrip(cars: RenterCar[], now: Date) {
  const read = readTrip(useSearchParams(), now);
  const offered = (Object.keys(drives) as Trip["drive"][]).filter((drive) =>
    cars.some((car) => dailyRate(car, drive) !== null),
  );
  const trip = offered.length && !offered.includes(read.drive) ? { ...read, drive: offered[0] } : read;
  const setTrip = (next: Trip) => {
    const step = new URLSearchParams(window.location.search).get("step");
    window.history.replaceState(null, "", `?${tripQuery(next)}${step ? `&step=${step}` : ""}`);
  };
  return { trip, setTrip, offered };
}

/** Gets the newest dates when someone comes back to the page after a while. */
export function useNewestDates() {
  const router = useRouter();
  useEffect(() => {
    let left = Date.now();
    const look = () => {
      if (document.hidden) left = Date.now();
      else if (Date.now() - left > 30_000) router.refresh();
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [router]);
}
