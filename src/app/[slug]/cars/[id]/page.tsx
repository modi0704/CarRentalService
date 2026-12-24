import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { getShopCar, getShopPage } from "@/lib/booking/shop";
import { formatPeso } from "@/lib/money";
import { CarView } from "./car-view";

type Props = PageProps<"/[slug]/cars/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const [shop, car] = await Promise.all([getShopPage(slug), getShopCar(slug, id)]);
  const title = `${car.name_model} | ${shop.name}`;
  const description = `From ${formatPeso(car.self_drive_rate ?? car.with_driver_rate ?? 0)} a day in ${shop.base_city}. Check the dates and reserve online.`;
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, images: car.photos[0]?.url },
  };
}

async function Car({ params }: Pick<Props, "params">) {
  const { slug, id } = await params;
  const [shop, car] = await Promise.all([getShopPage(slug), getShopCar(slug, id)]);
  return (
    <>
      <div className="on-brand hidden bg-brand text-brand-text lg:block">
        <p className="mx-auto max-w-270 px-8 py-5 text-section font-extrabold">
          <Link href={`/${slug}`}>{shop.name}</Link>
        </p>
      </div>
      <CarView shop={shop} car={car} now={new Date()} />
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="min-h-dvh">
      <Suspense
        fallback={
          <>
            <div className="aspect-8/5 bg-brand-soft lg:hidden" />
            <div className="mx-auto max-w-270 p-4 sm:px-6 lg:px-8 lg:pt-24">
              <Loading rows={5} />
            </div>
          </>
        }
      >
        <Car params={params} />
      </Suspense>
    </main>
  );
}
