"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { timeLeft } from "@/lib/date";

/** Counts with the server's clock, because a phone's clock can be wrong. */
export function Countdown({ until, now }: { until: number; now: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(until - now);

  useEffect(() => {
    const over = Date.now() + until - now;
    const timer = setInterval(() => {
      const rest = over - Date.now();
      setLeft(rest);
      if (rest > -1000) return;
      clearInterval(timer);
      router.refresh(); // the page now says that the time ran out
    }, 1000);
    return () => clearInterval(timer);
  }, [until, now, router]);

  return <span role="timer">{timeLeft(left)} left</span>;
}
