import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { SmallIcon } from "@/components/small-icon";
import { getCars, getCarUse } from "@/lib/cars/cars";
import { carCount } from "@/lib/cars/words";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../page-frame";
import { CarList } from "./list";

export const metadata: Metadata = { title: "Cars" };

async function Cars() {
  const [cars, { used, limit, full }, { canChange, isOwner }] = await Promise.all([getCars(), getCarUse(), getShop()]);
  const locked = !canChange && (
    <div className="rounded-card border border-line bg-white p-4">
      <Notice look="info">
        {isOwner
          ? "Your shop is locked. You can archive cars, but not add or change them."
          : "Your shop is locked, so cars can't be added or changed."}
      </Notice>
    </div>
  );
  if (!cars.length)
    return locked || (
      <EmptyState icon="cars" title="No cars yet" text="Pick a model and set your price. It takes about a minute.">
        <ButtonLink href="/dashboard/cars/new">Add your first car</ButtonLink>
      </EmptyState>
    );

  return (
    <>
      <section className="flex items-center gap-4 rounded-card border border-line bg-white p-4 sm:p-5">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <h2 className="text-card">{carCount(used, limit)}</h2>
          {limit !== null && (
            <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-grey-100">
              <div
                className="h-full rounded-full bg-blue-700"
                style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
              />
            </div>
          )}
        </div>
        {canChange && (
          <ButtonLink href={full ? "/dashboard/cars/limit" : "/dashboard/cars/new"} className="ml-auto">
            <SmallIcon name="plus" className="size-4" />
            Add car
          </ButtonLink>
        )}
      </section>
      {locked}
      <CarList cars={cars} />
    </>
  );
}

export default function Page() {
  return (
    <PageFrame title="Cars" remember>
      <Suspense fallback={<Loading rows={4} />}>
        <Cars />
      </Suspense>
    </PageFrame>
  );
}
