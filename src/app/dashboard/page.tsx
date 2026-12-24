import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { RowLink } from "@/components/row-link";
import { formatDate } from "@/lib/date";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "./page-frame";

export const metadata: Metadata = { title: "Home" };

const ShopName = async () => (await getShop()).name;

async function Today() {
  await io(); // the date of this visit, not of the day the app was built
  return <>Today, {formatDate(new Date())}</>;
}

/** What's still missing before renters can book. Goes away when it's all done. */
async function ToDo() {
  const shop = await getShop();
  const canPay = shop.gcash_number || shop.maya_number || shop.bank_account_number;
  if (!shop.isOwner || (canPay && shop.messenger_url))
    return (
      <EmptyState
        icon="home"
        title="Nothing for today"
        text="Pickups, returns and receipts to check will show here."
      />
    );
  return (
    <section className="overflow-hidden rounded-card border border-line bg-white">
      <h2 className="px-4 pt-4 pb-1 text-section sm:px-5">Finish setting up your shop</h2>
      <ul className="divide-y divide-line">
        {!canPay && (
          <RowLink
            href="/dashboard/more/payments"
            icon="payment"
            title="Add how renters pay you"
            text="GCash, Maya or bank"
          />
        )}
        {!shop.messenger_url && (
          <RowLink
            href="/dashboard/more/details"
            icon="message"
            title="Add your Messenger"
            text="So renters can message you"
          />
        )}
      </ul>
    </section>
  );
}

export default function Page() {
  return (
    <PageFrame
      title={
        <Suspense>
          <ShopName />
        </Suspense>
      }
      below={
        <Suspense>
          <Today />
        </Suspense>
      }
    >
      <Suspense fallback={<Loading rows={2} />}>
        <ToDo />
      </Suspense>
    </PageFrame>
  );
}
