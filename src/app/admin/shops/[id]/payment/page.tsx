import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getAnyShop, getBills, getShopQuote } from "@/lib/admin/admin";
import { getPlans } from "@/lib/billing/billing";
import { extraNeeded, extraPrice, ownPrice, per, planPrice } from "@/lib/billing/plans";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { Choose } from "../../../../dashboard/plan/change/choose";
import { PageFrame } from "../../../../dashboard/page-frame";
import { RecordPayment } from "../forms";

export const metadata: Metadata = { title: "Record a payment" };

type Props = PageProps<"/admin/shops/[id]/payment">;

const asked = z.object({
  plan: z.string().optional().catch(undefined),
  cycle: z.enum(["monthly", "annual"]).optional().catch(undefined),
  extra: z.coerce.number().int().min(0).max(200).optional().catch(undefined),
});
const date = (text: string) => formatDate(new Date(text));

async function Payment({ params, searchParams }: Props) {
  const { id } = await params;
  const [shop, query, plans] = await Promise.all([getAnyShop(id), searchParams.then((all) => asked.parse(all)), getPlans()]);
  if (shop.lock_reason || shop.status === "cancelled" || (await getBills(id)).open) redirect(`/admin/shops/${id}`);

  // What it has now or already chose. On a trial nothing is chosen, so its founding plan or the smallest plan that fits.
  const usual = shop.current_period_end
    ? (shop.pending_plan_id ?? shop.plan_id)
    : (shop.locked_plan_id ??
      plans.find((one) => extraNeeded(one, shop.cars) === 0 && (one.max_admin_users ?? Infinity) >= shop.people)?.id ?? shop.plan_id);
  const plan = plans.find((one) => one.id === (query.plan ?? usual)) ?? plans[0];
  const cycle = query.cycle ?? shop.pending_billing_cycle ?? shop.billing_cycle;
  const each = extraPrice(plan, cycle);
  const needed = extraNeeded(plan, shop.cars);
  const kept = shop.current_period_end && plan.id === usual ? (shop.pending_extra_vehicles ?? shop.extra_vehicles) : 0;
  const extra = each === null ? 0 : Math.max(needed, query.extra ?? kept);
  const own = ownPrice(shop, plan.id);
  const quote = await getShopQuote(id, plan.id, cycle, extra);

  return (
    <div className="max-w-2xl space-y-4">
      <Choose
        page={`/admin/shops/${id}/payment`}
        plan={plan.id}
        plans={Object.fromEntries(plans.map((one) => [one.id, one.name]))}
        cycle={cycle}
        extra={extra}
        min={needed}
        each={each}
        prices={{ monthly: planPrice(plan, "monthly", 0, own), annual: planPrice(plan, "annual", 0, own) }}
        hint={needed > 0 ? `The shop has ${shop.cars} cars and this plan is for ${plan.vehicle_limit}.` : undefined}
      >
        <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
          {!quote ? (
            <Notice look="info">The shop already paid for what starts on {date(shop.current_period_end!)}.</Notice>
          ) : quote.kind === "later" || !quote.pay_now ? (
            <Notice look="info">
              There is nothing to pay for this now. The shop has paid until {date(shop.current_period_end!)}, and can pay
              again from 7 days before.
            </Notice>
          ) : quote.problem === "too_many_people" ? (
            <Notice look="error">
              The shop has {shop.people} people and {plan.name} is for {plan.max_admin_users}. It has to remove some first.
            </Notice>
          ) : (
            <>
              <div>
                <p className="flex items-baseline justify-between gap-4">
                  <span className="text-card">To receive</span>
                  <span className="text-title">{formatPeso(quote.pay_now)}</span>
                </p>
                <p className="text-grey">
                  {quote.kind === "period"
                    ? `Pays from ${date(quote.starts)} until ${date(quote.until!)}.`
                    : shop.next_period_paid
                      ? "Only the difference, because the next payment is in already."
                      : `Only the difference until ${date(quote.until!)}.`}{" "}
                  {quote.kind === "change" && `After that it's ${formatPeso(quote.from_then)} a ${per[cycle]}.`}
                </p>
              </div>
              <RecordPayment
                key={`${plan.id} ${cycle} ${extra}`}
                shop={id}
                plan={plan.id}
                cycle={cycle}
                extra={extra}
                amount={quote.pay_now}
              />
            </>
          )}
        </section>
      </Choose>
    </div>
  );
}

const Name = async ({ params }: Props) => (await getAnyShop((await params).id)).name;

export default function Page(props: Props) {
  return (
    <PageFrame
      title="Record a payment"
      below={
        <Suspense>
          <Name {...props} />
        </Suspense>
      }
      back={{ href: "/admin" }}
      remember
    >
      <Suspense fallback={<Loading rows={4} />}>
        <Payment {...props} />
      </Suspense>
    </PageFrame>
  );
}
