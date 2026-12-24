"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Gets the newest data when someone comes back to the page after a while, and every so many seconds if asked. */
export function useNewest(every?: number) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const look = () => {
      if (document.hidden) last = Date.now();
      else if (Date.now() - last > 30_000) router.refresh();
    };
    const timer = every && setInterval(() => !document.hidden && router.refresh(), every * 1000);
    document.addEventListener("visibilitychange", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      if (timer) clearInterval(timer);
    };
  }, [router, every]);
}

export function Newest({ every }: { every?: number }) {
  useNewest(every);
  return null;
}
