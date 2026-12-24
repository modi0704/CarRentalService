import type { Database } from "../supabase/types";

type Tables = Database["public"]["Tables"];
export type Plan = Tables["plans"]["Row"];
type Subscription = Pick<Tables["subscriptions"]["Row"], "billing_cycle" | "extra_vehicles" | "locked_price_monthly">;

/** How many cars the shop may have. Null means no limit. The database enforces it. */
export const carLimit = (subscription: { extra_vehicles: number; plan: Pick<Plan, "vehicle_limit"> }) =>
  subscription.plan.vehicle_limit === null ? null : subscription.plan.vehicle_limit + subscription.extra_vehicles;

/**
 * The two ways to get room for one more car, with the full price of each.
 * When both cost the same, upgrading is the better deal: it has more room.
 */
export function waysToGrow(plans: Plan[], planId: string, subscription: Subscription, carsNow: number) {
  const cars = carsNow + 1;
  const yearly = subscription.billing_cycle === "annual";
  const mine = plans.find((plan) => plan.id === planId)!;

  const price = (plan: Plan) => {
    // Founding shops keep their own monthly price. A year always costs 10 months.
    const locked = plan === mine ? subscription.locked_price_monthly : null;
    return yearly ? (locked === null ? plan.price_annual : locked * 10) : (locked ?? plan.price_monthly);
  };
  const extraPrice = (plan: Plan) => (yearly ? plan.extra_vehicle_price_annual : plan.extra_vehicle_price_monthly);
  const each = extraPrice(mine);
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
    .map((plan) => ({ name: plan.name, total: price(plan), limit: plan.vehicle_limit, people: plan.max_admin_users }))
    .sort((a, b) => a.total - b.total)[0];

  const best = !upgrade || (extra && extra.total < upgrade.total) ? "extra" : "upgrade";
  return { cars, per: yearly ? "year" : "month", extra, upgrade, best } as const;
}
