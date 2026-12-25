import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/badge";
import { ButtonLink } from "@/components/button";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getOpenPayment, getPlans } from "@/lib/billing/billing";
import { changeLink, people, per, room } from "@/lib/billing/plans";
import { getCarUse } from "@/lib/cars/cars";
import { waysToGrow } from "@/lib/cars/limit";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";

export const metadata: Metadata = { title: "Add more cars" };

function Way({
  title,
  total,
  per,
  about,
  fits,
  mark,
  href,
}: {
  title: string;
  total: number;
  per: string;
  about: string;
  fits: string;
  mark?: string;
  /** Only the owner can pick one. */
  href?: string;
}) {
  return (
    <li className={`flex flex-col rounded-card border bg-white p-3.5 sm:p-5 ${mark ? "border-blue-700" : "border-line"}`}>
      <div className="mb-2 min-h-7">
        {mark && (
          <Badge look="green" icon="check">
            {mark}
          </Badge>
        )}
      </div>
      <h2 className="text-card">{title}</h2>
      <p className="mt-1">
        <span className="text-title">{formatPeso(total)}</span>{" "}
        <span className="text-row whitespace-nowrap text-grey">a {per}</span>
      </p>
      <p className="mt-2 text-row font-semibold">{fits}</p>
      <p className="mb-4 text-row text-grey">{about}</p>
      {href && (
        <ButtonLink href={href} look={mark ? "main" : "second"} className="mt-auto w-full px-3!">
          Choose
        </ButtonLink>
      )}
    </li>
  );
}

async function Limit() {
  const [{ subscription, isOwner }, use, plans, open] = await Promise.all([
    getShop(),
    getCarUse(),
    getPlans(),
    getOpenPayment(),
  ]);
  if (!use.full) redirect("/dashboard/cars/new");
  if (open)
    return (
      <section className="max-w-2xl space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
        <h2 className="text-section">Finish your payment first</h2>
        <p className="text-grey">
          You started to pay for this: {open.description}. It has room for {use.limit} cars. Finish or cancel that payment,
          then you can add more cars.
        </p>
        <ButtonLink href="/dashboard/plan" className="w-full sm:w-auto">
          Go to my plan
        </ButtonLink>
      </section>
    );

  const { extra, upgrade, best, cycle } = waysToGrow(plans, subscription.plan.id, subscription, use.used);
  const link = (plan: string, extra: number) => (isOwner ? changeLink(plan, cycle, extra) : undefined);
  const cheaper = extra?.total === upgrade?.total ? "Same price" : "Cheaper";
  const onTrial = subscription.status === "trial";

  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-card border border-line bg-white p-4 sm:p-5">
        <h2 className="text-section">
          {use.used > use.limit! ? `You have ${use.used} cars` : `You're using all ${use.limit} cars`}
        </h2>
        <p className="mt-1 text-grey">
          {onTrial
            ? `Your free trial has room for ${use.limit} cars. For more, choose a plan.`
            : `Your ${subscription.plan.name} plan has room for ${use.limit} cars. There are two ways to add more.`}
        </p>
      </section>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4">
        {extra && (
          <Way
            title={extra.more === 1 ? "Add 1 car" : `Add ${extra.more} cars`}
            total={extra.total}
            per={per[cycle]}
            fits={room(extra.limit)}
            about={`${subscription.plan.name} plan, plus ${formatPeso(extra.each)} a ${per[cycle]} for each extra car`}
            href={link(subscription.plan.id, subscription.extra_vehicles + extra.more)}
            mark={best === "extra" ? cheaper : undefined}
          />
        )}
        {upgrade && (
          <Way
            title={`Get ${upgrade.name}`}
            total={upgrade.total}
            per={per[cycle]}
            fits={room(upgrade.limit)}
            about={people(upgrade.people)}
            href={link(upgrade.id, 0)}
            mark={best === "upgrade" ? cheaper : undefined}
          />
        )}
      </ul>
      <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
        <Notice look="info">
          {!isOwner && "Only the shop owner can choose one of these. "}
          To make room without paying more, archive a car you don&apos;t rent out.
        </Notice>
        <ButtonLink href="/dashboard/cars" look="second" className="w-full sm:w-auto">
          See my cars
        </ButtonLink>
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <PageFrame title="Add more cars" back={{ href: "/dashboard/cars", label: "Cars" }}>
      <Suspense fallback={<Loading rows={3} />}>
        <Limit />
      </Suspense>
    </PageFrame>
  );
}
