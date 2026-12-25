import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { changePlanLater, payForPlan } from "@/lib/billing/actions";
import { getPlanNow, getQuote, type Quote } from "@/lib/billing/billing";
import { extraNeeded, extraPrice, features, featuresOf, ownPrice, people, per, planPrice, room } from "@/lib/billing/plans";
import { getCarUse } from "@/lib/cars/cars";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { getTeam } from "@/lib/shop/team";
import { PageFrame } from "../../page-frame";
import { Act } from "../act";
import { Choose } from "./choose";

export const metadata: Metadata = { title: "Check your plan" };

type Props = PageProps<"/dashboard/plan/change">;

const asked = z.object({
  plan: z.string().optional().catch(undefined),
  cycle: z.enum(["monthly", "annual"]).optional().catch(undefined),
  extra: z.coerce.number().int().min(0).max(200).optional().catch(undefined),
});
const date = (text: string) => formatDate(new Date(text));

async function Change({ searchParams }: Pick<Props, "searchParams">) {
  const [query, { isOwner }, { subscription, plans, now, next, changes }, { used }, team] = await Promise.all([
    searchParams.then((all) => asked.parse(all)),
    getShop(),
    getPlanNow(),
    getCarUse(),
    getTeam(),
  ]);
  if (!isOwner || subscription.lock_reason) redirect("/dashboard/plan");

  const plan = plans.find((one) => one.id === query.plan) ?? next.plan;
  const cycle = query.cycle ?? next.cycle;
  const each = extraPrice(plan, cycle);
  const needed = extraNeeded(plan, used);
  const extra = each === null ? 0 : Math.max(needed, query.extra ?? (plan === next.plan ? next.extra : 0));
  const quote = await getQuote(plan.id, cycle, extra);
  if (!quote) redirect("/dashboard/plan");
  await io();

  const own = ownPrice(subscription, plan.id);
  const special = plans.find((one) => one.id === subscription.locked_plan_id);
  const same = (as: typeof now) => plan === as.plan && cycle === as.cycle && extra === as.extra;
  const until = subscription.current_period_end;
  const fields = { plan: plan.id, cycle, extra };
  const lost = featuresOf(now.plan).filter((key) => !featuresOf(plan).includes(key));

  const when = (quote: Quote) => {
    const then = `${formatPeso(quote.from_then)} a ${per[cycle]}`;
    if (quote.kind === "change" && subscription.next_period_paid)
      return `You already paid for the next ${per[next.cycle]}, so ${quote.pay_now ? "this is only the difference" : "there is nothing to add"}. After that it's ${then}.`;
    if (quote.kind === "change")
      return `${quote.pay_now ? "For the days" : "Nothing to pay"} until ${date(quote.until!)}. From then on it's ${then}.`;
    if (quote.kind === "later") {
      if (same(now)) return changes ? `You keep this plan after ${date(quote.starts)}.` : `This is your plan, paid until ${date(quote.starts)}.`;
      if (same(next)) return `This is planned already. It starts on ${date(quote.starts)}.`;
      return `Nothing to pay now. You keep what you have until ${date(quote.starts)}. From then on it's ${then}.`;
    }
    if (subscription.status === "trial")
      return `Your plan starts today and is paid until ${date(quote.until!)}. Your free days are added to it.`;
    if (subscription.status === "active") return `This pays from ${date(quote.starts)} until ${date(quote.until!)}.`;
    if (!until) return `Your plan starts today and is paid until ${date(quote.until!)}.`;
    return `This pays from ${date(quote.starts)} until ${date(quote.until!)}. It includes the days your shop stayed open after your plan ended.`;
  };

  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-card border border-line bg-white p-4 sm:p-5">
        <h2 className="text-section">{plan.name}</h2>
        <p className="mt-1 text-grey">
          {room(plan.vehicle_limit === null ? null : plan.vehicle_limit + extra)}. {people(plan.max_admin_users)}.
        </p>
        {lost.length > 0 && (
          <div className="mt-3 rounded-field bg-page p-3.5">
            <p className="font-semibold">You have this now, but not with {plan.name}:</p>
            <ul className="mt-1 list-disc pl-5">
              {lost.map((key) => (
                <li key={key}>{features[key]}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-row text-grey">Nothing is deleted. It comes back if you change your plan again.</p>
          </div>
        )}
      </section>
      <Choose
        plan={plan.id}
        cycle={cycle}
        extra={extra}
        min={needed}
        each={each}
        page="/dashboard/plan/change"
        prices={{ monthly: planPrice(plan, "monthly", 0, own), annual: planPrice(plan, "annual", 0, own) }}
        hint={
          needed > 0
            ? `You have ${used} cars and this plan is for ${plan.vehicle_limit}, so you need at least ${needed}.`
            : undefined
        }
      >
        <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
          <dl className="space-y-1">
            <div className="flex justify-between gap-4">
              <dt>{plan.name} plan</dt>
              <dd>{formatPeso(planPrice(plan, cycle, 0, own))}</dd>
            </div>
            {extra > 0 && each !== null && (
              <div className="flex justify-between gap-4">
                <dt>
                  {extra} extra {extra === 1 ? "car" : "cars"}
                </dt>
                <dd>{formatPeso(extra * each)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 font-bold">
              <dt>Every {per[cycle]}</dt>
              <dd>{formatPeso(planPrice(plan, cycle, extra, own))}</dd>
            </div>
          </dl>

          {quote === "next_paid" ? (
            <Notice look="info">
              {same(next)
                ? `This is paid already. It starts on ${date(until!)}.`
                : `You already paid for what starts on ${date(until!)}. You can choose this from that day.`}
            </Notice>
          ) : (
            <>
              <div className="border-t border-line pt-4">
                {quote.pay_now > 0 && (
                  <p className="flex items-baseline justify-between gap-4">
                    <span className="text-card">To pay now</span>
                    <span className="text-title">{formatPeso(quote.pay_now)}</span>
                  </p>
                )}
                <p className="text-grey">{when(quote)}</p>
              </div>
              {special && special !== plan && (
                <Notice look="info">
                  Your special price of {formatPeso(subscription.locked_price_monthly!)} a month is only for {special.name}.
                </Notice>
              )}
              {quote.problem === "too_many_people" ? (
                <Notice look="error">
                  Your team has {team.length} people and {plan.name} is for {plan.max_admin_users}. Remove{" "}
                  {team.length - plan.max_admin_users!} first.{" "}
                  <Link href="/dashboard/more/team" className="underline underline-offset-4">
                    Go to Team
                  </Link>
                </Notice>
              ) : quote.kind === "later" ? (
                !(changes ? same(next) : same(now)) && (
                  <Act action={changePlanLater} then="/dashboard/plan" fields={fields} className="w-full">
                    {same(now) ? "Don't change my plan" : `Change it on ${date(quote.starts)}`}
                  </Act>
                )
              ) : (
                <Act
                  key={`${plan.id} ${cycle} ${extra}`}
                  action={payForPlan}
                  then="/dashboard/plan"
                  fields={{ ...fields, seen: quote.pay_now }}
                  className="w-full"
                >
                  {quote.pay_now ? `Pay ${formatPeso(quote.pay_now)}` : "Change it now"}
                </Act>
              )}
              {quote.pay_now > 0 && (
                <p className="text-row text-grey">
                  You pay on a page of PayMongo with GCash, Maya or a card. RentaKo never takes money by itself: we remind
                  you here when it&apos;s time to pay again.
                </p>
              )}
            </>
          )}
        </section>
      </Choose>
    </div>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    // "remember": the address holds what is chosen, so the buttons keep their place while it changes
    <PageFrame title="Check your plan" back={{ href: "/dashboard/plan", label: "Plan" }} remember>
      <Suspense fallback={<Loading rows={4} />}>
        <Change searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
