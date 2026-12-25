import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { ButtonLink } from "@/components/button";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { PlanBadge } from "@/components/plan-badge";
import { getAnyShop, getBills, getHistory, planOf } from "@/lib/admin/admin";
import { trialDays } from "@/lib/admin/schemas";
import { getPlans } from "@/lib/billing/billing";
import { per } from "@/lib/billing/plans";
import { payWith } from "@/lib/billing/words";
import { carCount } from "@/lib/cars/words";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { PageFrame } from "../../../dashboard/page-frame";
import { nextDate } from "../../words";
import { EndFoundingPrice, ExtendTrial, FoundingPrice, Lock, MarkPaid, Unlock } from "./forms";

export const metadata: Metadata = { title: "Shop" };

type Props = PageProps<"/admin/shops/[id]">;

const card = "rounded-card border border-line bg-white p-4 sm:p-5";
const date = (text: string) => formatDate(new Date(text));
const link = "-my-3 inline-flex min-h-11 items-center font-bold text-blue-700 underline underline-offset-4";

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-grey">{label}</dt>
    <dd className="min-w-0 text-right font-semibold break-words">{children}</dd>
  </div>
);

async function Plan({ id }: { id: string }) {
  const [shop, { open }, plans] = await Promise.all([getAnyShop(id), getBills(id), getPlans()]);
  await io();
  const now = +new Date();
  const { plan, price } = planOf(shop, plans);
  const { status, lock_reason, current_period_end: end, extra_vehicles: extra } = shop;
  const special = plans.find((one) => one.id === shop.locked_plan_id);
  const next = plans.find((one) => one.id === shop.pending_plan_id) ?? plan;
  const changes = shop.pending_plan_id ?? shop.pending_billing_cycle ?? shop.pending_extra_vehicles;
  const trialFrom = Math.max(now, Date.parse(shop.trial_ends_at ?? "") || 0);

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-section">{end ? `${plan.name} plan` : "Free trial"}</h2>
          <PlanBadge status={status} />
        </div>
        <p className="mt-1 text-grey">
          {end &&
            `${formatPeso(price)} a ${per[shop.billing_cycle]}${extra ? ` with ${extra} extra ${extra === 1 ? "car" : "cars"}` : ""}. `}
          {nextDate(shop)}. {carCount(shop.cars, shop.car_limit)}.
        </p>
        {status === "active" && (shop.next_period_paid || changes !== null) && (
          <p className="mt-1 text-grey">
            {shop.next_period_paid ? "The next payment is in already" : "It changes at the next payment"}: {next.name} plan from{" "}
            {date(end!)}.
          </p>
        )}
      </div>
      {lock_reason && <Notice look="error">You locked this shop: {lock_reason}</Notice>}
      {special && (
        <div className="flex items-center gap-1 rounded-field bg-page py-1.5 pr-1 pl-3.5">
          <p className="min-w-0 flex-1">
            Founding price: {formatPeso(shop.locked_price_monthly!)} a month for {special.name}
          </p>
          <EndFoundingPrice shop={id} />
        </div>
      )}
      {status !== "cancelled" && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {status === "locked" && (
            <Unlock
              shop={id}
              then={
                end && Date.parse(end) > now
                  ? `Its plan is paid until ${date(end)}, so it goes on as before.`
                  : !end && trialFrom > now
                    ? `Its free trial goes on until ${date(shop.trial_ends_at!)}.`
                    : "It gets 7 days to pay for a plan. After that it locks again."
              }
            />
          )}
          {!open && !lock_reason && (
            <ButtonLink href={`/admin/shops/${id}/payment`} look="second" className="px-1! sm:px-5!">
              Record payment
            </ButtonLink>
          )}
          {!end && !lock_reason && (
            <ExtendTrial
              shop={id}
              until={Object.fromEntries(trialDays.map((days) => [days, formatDate(new Date(trialFrom + days * 86_400_000))]))}
            />
          )}
          <FoundingPrice
            shop={id}
            plans={Object.fromEntries(plans.map((one) => [one.id, `${one.name}, normally ${formatPeso(one.price_monthly)}`]))}
            plan={shop.locked_plan_id ?? undefined}
            price={shop.locked_price_monthly ?? undefined}
          />
          {status !== "locked" && <Lock shop={id} />}
        </div>
      )}
    </section>
  );
}

/** The shop started to pay. The money may have come in another way. */
async function OpenBill({ id }: { id: string }) {
  const { open } = await getBills(id);
  if (!open) return null;
  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="text-section">Not paid yet: {formatPeso(open.amount)}</h2>
        <p className="mt-1 text-grey">
          {open.description}. Started on {date(open.issued_at)}.
        </p>
      </div>
      <MarkPaid shop={id} bill={open.id} amount={open.amount} />
    </section>
  );
}

async function Payments({ id }: { id: string }) {
  const { paid } = await getBills(id);
  if (!paid.length) return null;
  return (
    <section className="rounded-card border border-line bg-white">
      <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Payments</h2>
      <ul className="divide-y divide-line">
        {paid.map((bill) => {
          const reference = /^(gcash|maya|bank|cash):/.test(bill.external_ref ?? "") && bill.external_ref!.replace(/^\w+:/, "");
          return (
            <li key={bill.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">{bill.description}</p>
                <p className="text-row break-words text-grey">
                  {date(bill.paid_at!)}
                  {payWith(bill.payment_method)}
                  {reference && `. Ref. ${reference}`}
                </p>
              </div>
              <p className="font-bold">{formatPeso(bill.amount)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function About({ id }: { id: string }) {
  const shop = await getAnyShop(id);
  return (
    <section className={card}>
      <h2 className="mb-3 text-section">About this shop</h2>
      <dl className="space-y-2 text-row">
        <Line label="Owner">{shop.owner_name || "No name"}</Line>
        <Line label="Email">{shop.owner_email}</Line>
        {shop.city && <Line label="City">{shop.city}</Line>}
        <Line label="Booking page">
          <a href={`/${shop.slug}`} target="_blank" rel="noopener" className={link}>
            /{shop.slug}
          </a>
        </Line>
        {shop.messenger_url && (
          <Line label="Messenger">
            <a href={shop.messenger_url} target="_blank" rel="noopener noreferrer" className={link}>
              Message them
            </a>
          </Line>
        )}
        <Line label="People in the team">{shop.people}</Line>
        <Line label="New bookings in 30 days">{shop.new_bookings}</Line>
        <Line label="Signed up">{date(shop.created_at)}</Line>
        <Line label="Last used">{shop.last_used ? date(shop.last_used) : "Never"}</Line>
      </dl>
    </section>
  );
}

async function History({ id }: { id: string }) {
  const history = await getHistory(id);
  if (!history.length) return null;
  return (
    <section className={card}>
      <h2 className="mb-3 text-section">What you changed</h2>
      <ul className="space-y-3 text-row">
        {history.map((one) => (
          <li key={one.id}>
            <p className="break-words">{one.what}</p>
            <p className="text-grey">{date(one.at)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Shop({ params }: Props) {
  const { id } = await params;
  await getAnyShop(id); // refuses everyone who may not see it, before anything else loads
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-4">
        <OpenBill id={id} />
        <Plan id={id} />
        <Payments id={id} />
      </div>
      <div className="space-y-4">
        <About id={id} />
        <History id={id} />
      </div>
    </div>
  );
}

const Name = async ({ params }: Props) => (await getAnyShop((await params).id)).name;

export default function Page({ params, searchParams }: Props) {
  return (
    <PageFrame
      title={
        <Suspense>
          <Name params={params} searchParams={searchParams} />
        </Suspense>
      }
      back={{ href: "/admin" }}
    >
      <Suspense fallback={<Loading rows={4} />}>
        <Shop params={params} searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
