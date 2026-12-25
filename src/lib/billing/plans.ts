import type { Database } from "../supabase/types";

type Tables = Database["public"]["Tables"];
export type Plan = Tables["plans"]["Row"];
export type Cycle = Database["public"]["Enums"]["billing_cycle"];

export const cycles = { monthly: "Monthly", annual: "Yearly" } satisfies Record<Cycle, string>;
export const per = { monthly: "month", annual: "year" } as const satisfies Record<Cycle, string>;

/** What only some plans have. The names are the ones in the database. */
export const features = {
  advanced_reports: "Reports for each car and your deposits",
  custom_branding: "Your own colors, without RentaKo's name",
  multi_branch: "Branches, each with its own cars",
  priority_support: "Your questions answered first",
};
export type Feature = keyof typeof features;
export type Features = Partial<Record<Feature, boolean>>;
export const featuresOf = (plan: Pick<Plan, "features">) =>
  (Object.keys(features) as Feature[]).filter((key) => (plan.features as Features)[key]);

/** What one extra car costs. Null: this plan doesn't need them. */
export const extraPrice = (plan: Plan, cycle: Cycle) =>
  cycle === "annual" ? plan.extra_vehicle_price_annual : plan.extra_vehicle_price_monthly;

/**
 * Only to show. The database works out what is really paid, with the same rule.
 * Founding shops have their own monthly price for one plan. A year always costs 10 months.
 */
export function planPrice(plan: Plan, cycle: Cycle, extra = 0, own: number | null = null) {
  const base = cycle === "annual" ? (own === null ? plan.price_annual : own * 10) : (own ?? plan.price_monthly);
  return base + extra * (extraPrice(plan, cycle) ?? 0);
}

type Own = Pick<Tables["subscriptions"]["Row"], "locked_plan_id" | "locked_price_monthly">;
/** The price a founding shop has for this plan. Null: it pays the normal price. */
export const ownPrice = (of: Own, plan: string) => (of.locked_plan_id === plan ? of.locked_price_monthly : null);

/** How many extra cars this plan needs for these cars. */
export const extraNeeded = (plan: Pick<Plan, "vehicle_limit">, cars: number) =>
  plan.vehicle_limit === null ? 0 : Math.max(0, cars - plan.vehicle_limit);

export const room = (cars: number | null) => (cars === null ? "No car limit" : `Room for ${cars} cars`);
export const people = (max: number | null) =>
  max === null ? "No limit on people in your team" : max === 1 ? "For 1 person, the owner" : `Up to ${max} people in your team`;

export const changeLink = (plan: string, cycle: Cycle, extra?: number, page = "/dashboard/plan/change") =>
  `${page}?${new URLSearchParams({ plan, cycle, ...(extra === undefined ? {} : { extra: String(extra) }) })}`;
