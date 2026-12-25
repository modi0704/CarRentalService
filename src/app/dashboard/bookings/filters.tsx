"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { bookingLooks } from "@/components/booking-badge";
import { SearchBox } from "@/components/search-box";
import type { Status } from "@/lib/bookings/bookings";

const order: Status[] = ["payment_submitted", "held", "confirmed", "active", "completed", "cancelled", "expired"];

/** Search and status buttons above the list. Both live in the page's address, so the Back button keeps them. */
export function Filters({
  show,
  typed,
  counts,
  children,
}: {
  show?: Status;
  typed: string;
  counts: Partial<Record<Status, number>>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [chosen, choose] = useOptimistic(show);
  const [text, setText] = useState(typed);
  // The page stays in memory. When it opens again with another search in its address, the box must follow.
  const [sent, setSent] = useState(typed);
  const [shown, setShown] = useState(typed);
  if (typed !== shown) {
    setShown(typed);
    if (typed !== sent) {
      setSent(typed);
      setText(typed);
    }
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const total = order.reduce((sum, key) => sum + (counts[key] ?? 0), 0);
  const chips = [undefined, ...order.filter((key) => counts[key] || key === show)];

  const go = (status: Status | undefined, search: string) =>
    start(() => {
      choose(status);
      const next = new URLSearchParams();
      if (status) next.set("show", status);
      if (search.trim()) next.set("find", search.trim());
      setSent(search.trim());
      router.replace(next.size ? `/dashboard/bookings?${next}` : "/dashboard/bookings", { scroll: false });
    });

  return (
    <section className="rounded-card border border-line bg-white">
      <h2 className="sr-only">Your bookings</h2>
      <div className="space-y-3 p-4 sm:p-5">
        {(total > 5 || typed) && (
          <SearchBox
            label="Search name, mobile or car"
            value={text}
            onChange={(value) => {
              setText(value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => go(chosen, value), 300);
            }}
          />
        )}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-5 sm:px-5">
          {chips.map((key) => (
            <button
              key={key ?? "all"}
              type="button"
              aria-pressed={key === chosen}
              onClick={() => {
                clearTimeout(timer.current);
                go(key, text);
              }}
              className="min-h-11 shrink-0 rounded-full border border-field px-4 text-row font-semibold hover:bg-page aria-pressed:border-blue-700 aria-pressed:bg-blue-100 aria-pressed:text-blue-700"
            >
              {key ? bookingLooks[key].children : "All"} {key ? (counts[key] ?? 0) : total}
            </button>
          ))}
        </div>
      </div>
      <div aria-busy={busy} className={`border-t border-line ${busy ? "opacity-60" : ""}`}>
        {children}
      </div>
    </section>
  );
}
