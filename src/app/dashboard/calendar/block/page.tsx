import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getBusyTimes } from "@/lib/calendar/calendar";
import { getCars } from "@/lib/cars/cars";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { BlockForm } from "./form";

export const metadata: Metadata = { title: "Block dates" };

type Props = PageProps<"/dashboard/calendar/block">;

async function Block({ searchParams }: Pick<Props, "searchParams">) {
  const [{ car }, { canChange }, all, busy] = await Promise.all([searchParams, getShop(), getCars(), getBusyTimes()]);
  if (!canChange)
    return (
      <div className="rounded-card border border-line bg-white p-4">
        <Notice look="info">Your shop is locked, so dates can&apos;t be blocked right now.</Notice>
      </div>
    );
  const cars = all.filter((one) => !one.archived_at);
  if (!cars.length)
    return (
      <EmptyState icon="block-dates" title="No cars yet" text="Add a car first. Then you can block its dates.">
        <ButtonLink href="/dashboard/cars/new">Add a car</ButtonLink>
      </EmptyState>
    );
  const chosen = cars.length === 1 ? cars[0] : cars.find((one) => one.id === car);
  await io();
  return (
    <BlockForm
      cars={Object.fromEntries(
        cars.map((one) => [one.id, one.plate_number ? `${one.name_model}, ${one.plate_number}` : one.name_model]),
      )}
      car={chosen?.id}
      busy={busy}
      now={new Date()}
    />
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame
      title="Block dates"
      below="Renters can't book the car on these dates."
      back={{ href: "/dashboard/calendar" }}
    >
      <Suspense fallback={<Loading rows={4} />}>
        <Block searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
