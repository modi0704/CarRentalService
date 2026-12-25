import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CarBadge } from "@/components/car-badge";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getCar } from "@/lib/cars/cars";
import { getBranches } from "@/lib/shop/branches";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { Section } from "../../settings-form";
import { ArchiveForm } from "../archive-form";
import { CarForm } from "../car-form";
import { Photos } from "./photos";

export const metadata: Metadata = { title: "Car" };

type Props = PageProps<"/dashboard/cars/[id]">;

const CarName = async ({ params }: Pick<Props, "params">) => (await getCar((await params).id)).name_model;

async function CarStatus({ params }: Pick<Props, "params">) {
  const car = await getCar((await params).id);
  return (
    <span className="flex flex-wrap items-center gap-3">
      {[car.plate_number, car.branch?.name].filter(Boolean).join(" · ")}
      <CarBadge car={car} />
    </span>
  );
}

async function OneCar({ params, searchParams }: Props) {
  const [car, shop, branches] = await Promise.all([getCar((await params).id), getShop(), getBranches()]);
  const justAdded = (await searchParams).added !== undefined && !car.archived_at;
  return (
    <div className="max-w-2xl space-y-4">
      {justAdded && (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="good">
            Car added.{" "}
            <Link href={`/dashboard/cars/new/details?like=${car.id}`} className="underline underline-offset-4">
              Add another like this
            </Link>
          </Notice>
        </div>
      )}
      <Photos car={car} />
      <CarForm key={car.id} id={car.id} car={car} usualDeposit={shop.usual_deposit} branches={branches} />
      <Section title={car.archived_at ? "This car is archived" : "Not renting this car out anymore?"}>
        <ArchiveForm car={car} />
      </Section>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <PageFrame
      title={
        <Suspense>
          <CarName {...props} />
        </Suspense>
      }
      below={
        <Suspense>
          <CarStatus {...props} />
        </Suspense>
      }
      back={{ href: "/dashboard/cars", label: "Cars" }}
    >
      <Suspense fallback={<Loading rows={6} />}>
        <OneCar {...props} />
      </Suspense>
    </PageFrame>
  );
}
