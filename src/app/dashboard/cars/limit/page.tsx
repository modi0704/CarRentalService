import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/badge";
import { ButtonLink } from "@/components/button";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getCarUse } from "@/lib/cars/cars";
import { waysToGrow } from "@/lib/cars/limit";
import { formatPeso } from "@/lib/money";
import { getShop } from "@/lib/shop/shop";
import { createClient } from "@/lib/supabase/server";
import { PageFrame } from "../../page-frame";

export const metadata: Metadata = { title: "Add more cars" };

function Way({
  title,
  total,
  per,
  about,
  fits,
  mark,
}: {
  title: string;
  total: number;
  per: string;
  about: string;
  fits: string;
  mark?: string;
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
      <p className="text-row text-grey">{about}</p>
    </li>
  );
}

async function Limit() {
  const [shop, use, supabase] = await Promise.all([getShop(), getCarUse(), createClient()]);
  if (!use.full) redirect("/dashboard/cars/new");
  const { data: plans, error } = await supabase.from("plans").select("*").order("price_monthly");
  if (error) throw new Error(`Could not load the plans: ${error.message}`);

  const { subscription } = shop;
  const { extra, upgrade, best, per } = waysToGrow(plans, subscription.plan.id, subscription, use.used);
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
            ? `Your free trial has room for ${use.limit} cars. These are the prices after your trial.`
            : `Your ${subscription.plan.name} plan has room for ${use.limit} cars. There are two ways to add more.`}
        </p>
      </section>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4">
        {extra && (
          <Way
            title={extra.more === 1 ? "Add 1 car" : `Add ${extra.more} cars`}
            total={extra.total}
            per={per}
            fits={`Room for ${extra.limit} cars`}
            about={`${subscription.plan.name} plan, plus ${formatPeso(extra.each)} a ${per} for each extra car`}
            mark={best === "extra" ? cheaper : undefined}
          />
        )}
        {upgrade && (
          <Way
            title={`Get ${upgrade.name}`}
            total={upgrade.total}
            per={per}
            fits={upgrade.limit === null ? "No car limit" : `Room for ${upgrade.limit} cars`}
            about={upgrade.people === null ? "No limit on people in your team" : `Up to ${upgrade.people} people in your team`}
            mark={best === "upgrade" ? cheaper : undefined}
          />
        )}
      </ul>
      <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
        <Notice look="info">
          You can&apos;t pay for these in the app yet. To make room now, archive a car you don&apos;t rent out.
        </Notice>
        <ButtonLink href="/dashboard/cars" className="w-full sm:w-auto">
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
