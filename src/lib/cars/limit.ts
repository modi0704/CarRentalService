import { extraPrice, ownPrice, planPrice, type Plan } from "../billing/plans";
import type { Database } from "../supabase/types";

type Subscription = Pick<
  Database["public"]["Tables"]["subscriptions"]["Row"],
  "billing_cycle" | "extra_vehicles" | "locked_plan_id" | "locked_price_monthly"
>;

/**
 * The two ways to get room for one more car, with the full price of each.
 * When both cost the same, upgrading is the better deal: it has more room.
 */
export function waysToGrow(plans: Plan[], planId: string, subscription: Subscription, carsNow: number) {
  const cars = carsNow + 1;
  const cycle = subscription.billing_cycle;
  const mine = plans.find((plan) => plan.id === planId)!;
  const price = (plan: Plan) => planPrice(plan, cycle, 0, ownPrice(subscription, plan.id));
  const each = extraPrice(mine, cycle);
  const extra =
    each === null || mine.vehicle_limit === null
      ? null
      : {
          each,
          total: price(mine) + (cars - mine.vehicle_limit) * each,
          limit: cars,
          more: cars - mine.vehicle_limit - subscription.extra_vehicles,
        };

  const upgrade = plans
    .filter((plan) => plan.price_monthly > mine.price_monthly && (plan.vehicle_limit ?? cars) >= cars)
    .map((plan) => ({ id: plan.id, name: plan.name, total: price(plan), limit: plan.vehicle_limit, people: plan.max_admin_users }))
    .sort((a, b) => a.total - b.total)[0];

  const best = !upgrade || (extra && extra.total < upgrade.total) ? "extra" : "upgrade";
  return { cars, cycle, extra, upgrade, best } as const;
}
