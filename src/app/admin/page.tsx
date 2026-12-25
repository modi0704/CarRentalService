import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { Filters } from "@/components/filters";
import { Loading } from "@/components/loading";
import { Newest } from "@/components/newest";
import { RowLink } from "@/components/row-link";
import { PlanBadge, planLooks, type PlanStatus } from "@/components/plan-badge";
import { findShops, getTotals, planOf, requireAdmin, type AdminShop } from "@/lib/admin/admin";
import { getPlans } from "@/lib/billing/billing";
import type { Plan } from "@/lib/billing/plans";
import { carCount } from "@/lib/cars/words";
import { getContact } from "@/lib/contact";
import { formatPeso } from "@/lib/money";
import { PageFrame } from "../dashboard/page-frame";
import { lastUsed, nextDate } from "./words";

export const metadata: Metadata = { title: "Shops" };

type Props = PageProps<"/admin">;

const step = 50;
const most = 1000;
const words = Object.entries(planLooks).map(([status, { text }]) => [status, text] as [PlanStatus, string]);
const isStatus = (value: unknown): value is PlanStatus => typeof value === "string" && Object.hasOwn(planLooks, value);

function Row({ shop, plans }: { shop: AdminShop; plans: Plan[] }) {
  const badge = <PlanBadge status={shop.status} />;
  const { plan } = planOf(shop, plans);
  const cars = carCount(shop.cars, shop.car_limit);
  return (
    <li>
      <Link
        href={`/admin/shops/${shop.id}`}
        className="flex items-start gap-3 px-4 py-3 hover:bg-page sm:items-center sm:px-5"
      >
        <span className="block min-w-0 flex-1 sm:grid sm:grid-cols-[1.4fr_1.2fr_1fr] sm:items-center sm:gap-4">
          <span className="block min-w-0">
            <span className="block font-semibold break-words">{shop.name}</span>
            <span className="hidden truncate text-row text-grey sm:block">{shop.city}</span>
          </span>
          <span className="block text-row text-grey">
            {shop.current_period_end ? `${plan.name}, ${cars}` : cars}
            <span className="block">{nextDate(shop)}</span>
          </span>
          <span className="block text-row text-grey">{lastUsed(shop)}</span>
        </span>
        <span className="flex justify-end sm:w-34">{badge}</span>
      </Link>
    </li>
  );
}

async function Shops({ searchParams }: Pick<Props, "searchParams">) {
  const { show: status, find, rows } = await searchParams;
  const show = isStatus(status) ? status : undefined;
  const typed = typeof find === "string" ? find.slice(0, 80) : "";
  const amount = Math.min(Math.max(Number(rows) || step, step), most);
  const [{ shops, more }, { counts, monthly }, plans] = await Promise.all([
    findShops(show, typed, amount),
    getTotals(),
    getPlans(),
  ]);
  if (!Object.keys(counts).length)
    return <EmptyState icon="cars" title="No shops yet" text="Shops show here as soon as they sign up." />;

  const paying = counts.active ?? 0;
  return (
    <>
      <section className="rounded-card border border-line bg-white p-4 sm:p-5">
        <h2 className="text-row text-grey">Monthly income</h2>
        <p className="text-title">{formatPeso(Math.round(monthly))}</p>
        <p className="text-row text-grey">
          {paying
            ? `From ${paying} paying ${paying === 1 ? "shop" : "shops"}. A yearly plan is divided by 12.`
            : "No shop pays yet."}
        </p>
      </section>
      <Filters
        page="/admin"
        title="All shops"
        search="Search shop, owner or city"
        show={show}
        typed={typed}
        words={words}
        counts={counts}
      >
        {shops.length ? (
          <ul className="divide-y divide-line">
            {shops.map((shop) => (
              <Row key={shop.id} shop={shop} plans={plans} />
            ))}
          </ul>
        ) : (
          <p role="status" className="px-5 py-10 text-center text-grey">
            {typed ? "No shop matches your search." : "No shops here."}
          </p>
        )}
        {more && (
          <p className="border-t border-line text-center">
            <Link
              href={{ pathname: "/admin", query: { ...(show && { show }), ...(typed && { find: typed }), rows: amount + step } }}
              replace
              scroll={false}
              className="flex min-h-12 items-center justify-center font-bold text-blue-700 hover:bg-page"
            >
              Show more
            </Link>
          </p>
        )}
      </Filters>
    </>
  );
}

async function Contact() {
  await requireAdmin();
  const { messenger_url, email, company, address } = (await getContact()) ?? {};
  const ready = messenger_url && email && company && address;
  return (
    <ul className="overflow-hidden rounded-card border border-line bg-white">
      <RowLink
        href="/admin/contact"
        icon="message"
        title="How people reach you"
        text={ready ? messenger_url.replace("https://", "") : "Not finished yet"}
      />
    </ul>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame title="Shops" remember>
      <Newest />
      <Suspense fallback={<Loading rows={4} />}>
        <Shops searchParams={searchParams} />
      </Suspense>
      <Suspense>
        <Contact />
      </Suspense>
    </PageFrame>
  );
}
