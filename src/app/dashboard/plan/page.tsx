import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { Badge } from "@/components/badge";
import { ButtonLink } from "@/components/button";
import { Loading } from "@/components/loading";
import { MessageRentaKo } from "@/components/message-rentako";
import { Notice } from "@/components/notice";
import { PlanBadge } from "@/components/plan-badge";
import { cancelPayment, changePlanLater, continuePayment } from "@/lib/billing/actions";
import { getOpenPayment, getPayments, getPlanNow } from "@/lib/billing/billing";
import { canRenew, planNews } from "@/lib/billing/news";
import { changeLink, extraNeeded, extraPrice, per, planPrice, type Cycle, type Plan } from "@/lib/billing/plans";
import { payWith } from "@/lib/billing/words";
import { getCarUse } from "@/lib/cars/cars";
import { carCount } from "@/lib/cars/words";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { getTeam } from "@/lib/shop/team";
import { PageFrame } from "../page-frame";
import { Act } from "./act";
import { ExtraCars } from "./extra-cars";
import { PlanCards } from "./plan-cards";

export const metadata: Metadata = { title: "Plan" };

const card = "rounded-card border border-line bg-white p-4 sm:p-5";
const cost = (of: { plan: Plan; cycle: Cycle; extra: number; own: number | null }) =>
  `${formatPeso(planPrice(of.plan, of.cycle, of.extra, of.own))} a ${per[of.cycle]}`;
const withExtra = (extra: number) => (extra ? ` with ${extra} extra ${extra === 1 ? "car" : "cars"}` : "");

async function Current() {
  const [{ isOwner }, { subscription, now, next, changes }, { used, limit }] = await Promise.all([
    getShop(),
    getPlanNow(),
    getCarUse(),
  ]);
  await io();
  const { status, trial_ends_at, current_period_end, next_period_paid } = subscription;
  const today = new Date();
  const news = planNews(subscription, today);
  const paid = !!current_period_end;
  const until = current_period_end && formatDate(new Date(current_period_end));
  const canPay = isOwner && !subscription.lock_reason && (canRenew(subscription, today) || (paid && status !== "active"));

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-section">{paid ? `${now.plan.name} plan` : "Free trial"}</h2>
          <PlanBadge status={status} />
        </div>
        {paid ? (
          <p className="mt-1 text-grey">
            {cost(now)}
            {withExtra(now.extra)}.{status === "active" && ` Paid until ${until}.`}
          </p>
        ) : (
          status === "trial" && (
            <p className="mt-1 text-grey">
              Free until {formatDate(new Date(trial_ends_at!))}. If you pay for a plan now, your free days are added to it.
            </p>
          )
        )}
      </div>

      {news && status !== "trial" && (
        <Notice look={status === "active" ? "info" : "error"}>
          {status !== "active" && `${news.title}. `}
          {news.text}
        </Notice>
      )}
      {subscription.lock_reason && <MessageRentaKo className="w-full sm:w-auto" />}
      {status === "active" && next_period_paid && (
        <Notice look="good">
          {changes ? `${next.plan.name} plan${withExtra(next.extra)}, ${cost(next)}` : `Your next ${per[next.cycle]}`} is
          paid too. It starts on {until}.
        </Notice>
      )}
      {status === "active" && changes && !next_period_paid && (
        <div className="space-y-3 rounded-field bg-page p-3.5">
          <p>
            From {until}: {next.plan.name} plan{withExtra(next.extra)}, {cost(next)}.
          </p>
          {isOwner && (
            <Act
              action={changePlanLater}
              look="second"
              fields={{ plan: now.plan.id, cycle: now.cycle, extra: now.extra }}
            >
              Don&apos;t change it
            </Act>
          )}
        </div>
      )}
      {canPay && (
        <ButtonLink href={changeLink(next.plan.id, next.cycle)} className="w-full sm:w-auto">
          Pay {formatPeso(planPrice(next.plan, next.cycle, Math.max(next.extra, extraNeeded(next.plan, used)), next.own))}
        </ButtonLink>
      )}

      <div className="border-t border-line pt-4">
        <p className="font-semibold">{carCount(used, limit)}</p>
        {limit !== null && (
          <div aria-hidden className="mt-2 h-2 max-w-sm overflow-hidden rounded-full bg-grey-100">
            <div className="h-full rounded-full bg-blue-700" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
          </div>
        )}
      </div>
    </section>
  );
}

/** Someone went to the payment page and came back without paying. */
async function Unfinished() {
  const open = await getOpenPayment();
  if (!open) return null;
  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="text-section">You didn&apos;t finish paying</h2>
        <p className="mt-1 text-grey">
          {open.description}, {formatPeso(open.amount)}
        </p>
      </div>
      <div className="grid gap-3 sm:flex sm:flex-wrap">
        <Act action={continuePayment} className="w-full">
          Continue to pay
        </Act>
        <Act action={cancelPayment} look="second" className="w-full">
          Cancel this payment
        </Act>
      </div>
    </section>
  );
}

async function Choices() {
  const [{ isOwner }, { subscription, plans, now }, { used }, team] = await Promise.all([
    getShop(),
    getPlanNow(),
    getCarUse(),
    getTeam(),
  ]);
  if (subscription.lock_reason) return null;
  const paid = !!subscription.current_period_end;
  const each = extraPrice(now.plan, now.cycle);
  return (
    <>
      {!isOwner && (
        <div className={card}>
          <Notice look="info">Only the shop owner can change the plan.</Notice>
        </div>
      )}
      {isOwner && subscription.status === "active" && each !== null && (
        <ExtraCars
          key={`${now.plan.id} ${now.extra}`}
          plan={now.plan.id}
          cycle={now.cycle}
          extra={now.extra}
          min={extraNeeded(now.plan, used)}
          each={each}
          price={planPrice(now.plan, now.cycle, 0, now.own)}
        />
      )}
      <PlanCards
        plans={plans}
        mine={paid ? now.plan.id : undefined}
        special={
          subscription.locked_plan_id
            ? { plan: subscription.locked_plan_id, price: subscription.locked_price_monthly! }
            : null
        }
        startWith={now.cycle}
        cars={used}
        team={team.length}
        canPick={isOwner}
      />
    </>
  );
}

async function Payments() {
  const payments = await getPayments();
  if (!payments.length) return null;
  return (
    <section className="rounded-card border border-line bg-white">
      <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Your payments to RentaKo</h2>
      <ul className="divide-y divide-line">
        {payments.map((one) => (
          <li key={one.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{one.description}</p>
              <p className="text-row text-grey">
                {formatDate(new Date(one.paid_at!))}
                {payWith(one.payment_method)}
              </p>
            </div>
            <div className="text-right">
              <p className="mb-1 font-bold">{formatPeso(one.amount)}</p>
              <Badge look="green" icon="check">
                Paid
              </Badge>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Page() {
  return (
    <PageFrame title="Plan" below="What your shop pays for RentaKo" back={{ href: "/dashboard/more" }}>
      <Suspense fallback={<Loading rows={4} />}>
        <Unfinished />
        <Current />
        <Choices />
        <Payments />
      </Suspense>
    </PageFrame>
  );
}
