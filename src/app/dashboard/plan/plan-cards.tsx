"use client";

import { useState } from "react";
import { Badge } from "@/components/badge";
import { ButtonLink } from "@/components/button";
import { SmallIcon } from "@/components/small-icon";
import { changeLink, cycles, extraNeeded, features, featuresOf, people, per, planPrice, room, type Cycle, type Plan } from "@/lib/billing/plans";
import { formatPeso } from "@/lib/money";

export function PlanCards({
  plans,
  mine,
  special,
  startWith,
  cars,
  team,
  canPick,
}: {
  plans: Plan[];
  /** The plan the shop pays for. A free trial has none. */
  mine?: string;
  /** A founding shop has its own monthly price for one plan. */
  special: { plan: string; price: number } | null;
  startWith: Cycle;
  cars: number;
  team: number;
  canPick: boolean;
}) {
  const [cycle, setCycle] = useState(startWith);
  const costs = plans.map((plan) => {
    const extra = extraNeeded(plan, cars);
    const own = special?.plan === plan.id ? special.price : null;
    return {
      plan,
      extra,
      own,
      price: planPrice(plan, cycle, 0, own),
      total: planPrice(plan, cycle, extra, own),
    };
  });
  const fits = costs.filter(({ plan }) => plan.max_admin_users === null || plan.max_admin_users >= team);
  const best = !mine && cars > 0 ? fits.reduce((a, b) => (b.total <= a.total ? b : a)).plan.id : null;

  return (
    <section id="plans" className="scroll-mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-white p-4 sm:px-5">
        <h2 className="text-section">Plans</h2>
        <fieldset className="grid w-full grid-cols-2 gap-1 rounded-field bg-page p-1 sm:w-auto">
          <legend className="sr-only">Show prices</legend>
          {(Object.keys(cycles) as Cycle[]).map((one) => (
            <label
              key={one}
              className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-field px-4 py-1 text-row font-bold has-checked:bg-blue-900 has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-700"
            >
              <input
                type="radio"
                name="show"
                checked={one === cycle}
                onChange={() => setCycle(one)}
                className="sr-only"
              />
              {cycles[one]}
              {one === "annual" && <span className="text-small font-semibold">2 months free</span>}
            </label>
          ))}
        </fieldset>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {costs.map(({ plan, extra, own, price, total }) => {
          const isMine = plan.id === mine;
          return (
            <li
              key={plan.id}
              className={`flex flex-col rounded-card border bg-white p-4 ${isMine || plan.id === best ? "border-blue-700" : "border-line"}`}
            >
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                <h3 className="text-card">{plan.name}</h3>
                {isMine && (
                  <Badge look="blue" icon="check">
                    Your plan
                  </Badge>
                )}
                {plan.id === best && (
                  <Badge look="green" icon="check">
                    {`Cheapest for ${cars} ${cars === 1 ? "car" : "cars"}`}
                  </Badge>
                )}
              </div>
              <p className="mt-1">
                <span className="text-title">{formatPeso(price)}</span>{" "}
                <span className="text-row text-grey">a {per[cycle]}</span>
              </p>
              {own !== null && (
                <p className="text-row font-semibold text-green">
                  Your special price. Normally {formatPeso(planPrice(plan, cycle))}.
                </p>
              )}
              <ul className="mt-2 mb-4 space-y-1.5 text-row">
                {[
                  room(plan.vehicle_limit),
                  people(plan.max_admin_users),
                  "Reports of earnings and bookings",
                  ...featuresOf(plan).map((key) => features[key]),
                ].map((line) => (
                  <li key={line} className="flex gap-2">
                    <SmallIcon name="check" className="mt-0.5 size-4 text-green" />
                    {line}
                  </li>
                ))}
                {extra > 0 && !isMine && (
                  <li className="text-grey">
                    {formatPeso(total)} with {extra} extra {extra === 1 ? "car" : "cars"}, for your {cars} cars
                  </li>
                )}
              </ul>
              {canPick && (!isMine || cycle !== startWith) && (
                <ButtonLink
                  href={changeLink(plan.id, cycle)}
                  look={plan.id === best ? "main" : "second"}
                  className="mt-auto w-full"
                >
                  {isMine ? `Pay ${cycle === "annual" ? "yearly" : "monthly"}` : `Choose ${plan.name}`}
                </ButtonLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
