import Link from "next/link";
import { formatMonth } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { isYear, roundTop, type Period } from "@/lib/reports/period";

type Month = { month: string; earned: number };

/** One bar for each month. Tap one to see that month. */
export function Months({ months, period, thisMonth }: { months: Month[]; period: Period; thisMonth: string }) {
  const top = roundTop(Math.max(...months.map((one) => one.earned)));
  return (
    <div>
      <p aria-hidden className="border-b border-line pb-1 text-small text-grey">
        {top > 0 ? formatPeso(top) : "Nothing earned yet"}
      </p>
      <ol aria-label="Earned in each month" className="grid grid-cols-12">
        {months.map(({ month, earned }) => {
          const name = formatMonth(month);
          const short = name.slice(0, 3);
          const label = (
            <span className="block pt-1.5 text-center text-small">
              <span className="sm:hidden">{short[0]}</span>
              <span className="hidden sm:inline">{short}</span>
            </span>
          );
          if (month > thisMonth)
            return (
              <li key={month} aria-hidden className="text-field">
                <span className="block h-36 border-b border-field sm:h-44" />
                {label}
              </li>
            );
          const chosen = month === period;
          return (
            <li key={month}>
              <Link
                href={`/dashboard/reports?time=${month}`}
                replace
                scroll={false}
                aria-current={chosen ? "true" : undefined}
                aria-label={`${name}, ${formatPeso(earned)}`}
                className={`group relative block rounded-field pb-1 ${chosen ? "font-bold text-blue-700" : "text-grey"}`}
              >
                <span className="flex h-36 items-end justify-center border-b border-field sm:h-44">
                  <span
                    className={`w-[70%] max-w-6 rounded-t-[0.25rem] ${
                      chosen || isYear(period) ? "bg-blue-700" : "bg-blue-300 group-hover:bg-blue-700"
                    }`}
                    // Never invisible when something was earned.
                    style={{ height: earned > 0 ? `max(3px, ${(earned / top) * 100}%)` : 0 }}
                  />
                </span>
                {label}
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-full left-1/2 z-1 hidden -translate-x-1/2 rounded-field bg-ink px-2.5 py-1 text-small font-semibold whitespace-nowrap text-white group-hover:block group-focus-visible:block"
                >
                  {formatPeso(earned)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
