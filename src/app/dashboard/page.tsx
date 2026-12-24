import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { RowLink } from "@/components/row-link";
import { getWaiting } from "@/lib/bookings/bookings";
import { getCars } from "@/lib/cars/cars";
import { formatDate } from "@/lib/date";
import { siteUrl } from "@/lib/env";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "./page-frame";

export const metadata: Metadata = { title: "Home" };

const ShopName = async () => (await getShop()).name;

async function Today() {
  await io(); // the date of this visit, not of the day the app was built
  return <>Today, {formatDate(new Date())}</>;
}

/** Receipts and refunds that wait for the shop. */
async function Waiting() {
  const { receipts, refunds } = await getWaiting();
  const rows = [
    ["receipt", "Receipts to check", receipts.length],
    ["payment", "Refunds to send", refunds.length],
  ] as const;
  const open = rows.filter(([, , count]) => count);
  if (!open.length) return null;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
      {open.map(([icon, title, count]) => (
        <RowLink key={title} href="/dashboard/bookings" icon={icon} title={title} text={`${count} waiting`} />
      ))}
    </ul>
  );
}

/** What's still missing before renters can book. Goes away when it's all done. */
async function ToDo() {
  const [shop, cars, { receipts, refunds }] = await Promise.all([getShop(), getCars(), getWaiting()]);
  const canPay = shop.gcash_number || shop.maya_number || shop.bank_account_number;
  if (!shop.isOwner || (cars.length && canPay && shop.messenger_url))
    return receipts.length || refunds.length ? null : (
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
        {!cars.length && (
          <RowLink
            href="/dashboard/cars/new"
            icon="cars"
            title="Add your first car"
            text="Pick a model and set your price"
          />
        )}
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

/** The link the shop sends to renters. */
async function BookingPage() {
  const { slug } = await getShop();
  const link = `${siteUrl()}/${slug}`;
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card border border-line bg-white p-4 sm:px-5">
      <div className="min-w-0">
        <h2 className="font-semibold">Your booking page</h2>
        <p className="text-row break-all text-grey">{link.replace(/^https?:\/\//, "")}</p>
      </div>
      <div className="-ml-3 flex items-center sm:ml-0">
        <CopyButton text={link}>Copy link</CopyButton>
        <ButtonLink href={`/${slug}`} target="_blank" look="text" className="min-h-11! px-3! text-row">
          Open
        </ButtonLink>
      </div>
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
      <Suspense>
        <Waiting />
      </Suspense>
      <Suspense fallback={<Loading rows={2} />}>
        <ToDo />
      </Suspense>
      <Suspense>
        <BookingPage />
      </Suspense>
    </PageFrame>
  );
}
