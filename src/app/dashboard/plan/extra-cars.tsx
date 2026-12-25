"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/button";
import { changeLink, per, type Cycle } from "@/lib/billing/plans";
import { formatPeso } from "@/lib/money";
import { Stepper } from "./stepper";

/** Minus and plus with the new price. The next page shows what to pay now. */
export function ExtraCars({
  plan,
  cycle,
  extra,
  min,
  each,
  price,
}: {
  plan: string;
  cycle: Cycle;
  extra: number;
  min: number;
  each: number;
  /** Of the plan alone. */
  price: number;
}) {
  const [count, setCount] = useState(extra);
  return (
    <section className="rounded-card border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-section">Extra cars</h2>
          <p className="text-row text-grey">
            {formatPeso(each)} a {per[cycle]} for each car
          </p>
        </div>
        <Stepper label="Extra cars" value={count} min={min} onChange={setCount} />
      </div>
      {count !== extra && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p>
            New price: <strong>{formatPeso(price + count * each)}</strong> a {per[cycle]}
          </p>
          <ButtonLink href={changeLink(plan, cycle, count)} className="w-full sm:w-auto">
            Continue
          </ButtonLink>
        </div>
      )}
    </section>
  );
}
