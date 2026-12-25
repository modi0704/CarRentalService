"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { Select } from "@/components/select";
import { changeLink, cycles, per, type Cycle } from "@/lib/billing/plans";
import { formatPeso } from "@/lib/money";
import { Stepper } from "../stepper";

/** Monthly or yearly, and extra cars. The page's address remembers it, and the server works out the price. */
export function Choose({
  page,
  plan,
  plans,
  cycle,
  extra,
  min,
  each,
  prices,
  hint,
  children,
}: {
  /** Where this is. Its address remembers what is chosen. */
  page: string;
  plan: string;
  /** When the plan can be chosen here too. */
  plans?: Record<string, string>;
  cycle: Cycle;
  extra: number;
  min: number;
  /** Null: this plan has no car limit. */
  each: number | null;
  prices: Record<Cycle, number>;
  hint?: string;
  /** The price. Grey while a new one is on its way. */
  children: ReactNode;
}) {
  const router = useRouter();
  const [waiting, start] = useTransition();
  const [chosen, choose] = useOptimistic({ plan, cycle, extra: extra as number | undefined });
  const go = (change: Partial<typeof chosen>) =>
    start(() => {
      const next = { ...chosen, ...change };
      choose(next);
      router.replace(changeLink(next.plan, next.cycle, next.extra, page), { scroll: false });
    });

  return (
    <>
      <section className="space-y-5 rounded-card border border-line bg-white p-4 sm:p-5">
        {plans && (
          <Select
            label="Plan"
            name="plan"
            options={plans}
            defaultValue={plan}
            onChange={(e) => go({ plan: e.target.value, extra: undefined })}
          />
        )}
        <fieldset>
          <legend className="mb-1.5 text-row font-semibold">Pay every</legend>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(cycles) as Cycle[]).map((one) => (
              <label
                key={one}
                className="flex min-h-12 cursor-pointer items-start gap-3 rounded-field border border-field px-3.5 py-2.5 has-checked:border-blue-700 has-checked:bg-blue-100"
              >
                <input
                  type="radio"
                  name="every"
                  checked={one === chosen.cycle}
                  onChange={() => go({ cycle: one })}
                  className="mt-0.5 size-5 shrink-0 accent-blue-700"
                />
                <span>
                  <span className="block font-semibold">{one === "annual" ? "Year" : "Month"}</span>
                  <span className="block text-row text-grey">{formatPeso(prices[one])}</span>
                  {one === "annual" && <span className="block text-row text-grey">2 months free</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {each !== null && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-5">
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-semibold">Extra cars</p>
              <p className="text-row text-grey">
                {formatPeso(each)} a {per[chosen.cycle]} for each car
              </p>
              {hint && <p className="mt-1 text-row text-grey">{hint}</p>}
            </div>
            <Stepper label="Extra cars" value={chosen.extra ?? min} min={min} onChange={(value) => go({ extra: value })} />
          </div>
        )}
      </section>
      <div aria-busy={waiting} className={waiting ? "pointer-events-none opacity-50" : undefined}>
        {children}
      </div>
    </>
  );
}
