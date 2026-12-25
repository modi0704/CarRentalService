import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CarPicture } from "@/components/car-picture";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { Steps } from "@/components/steps";
import { getCar, getCarUse } from "@/lib/cars/cars";
import { findModel } from "@/lib/cars/models";
import { getBranches } from "@/lib/shop/branches";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../../page-frame";
import { CarForm, type CarValues } from "../../car-form";

export const metadata: Metadata = { title: "Add a car" };

type Search = PageProps<"/dashboard/cars/new/details">["searchParams"];

async function Details({ searchParams }: { searchParams: Search }) {
  const search = await searchParams;
  const get = (key: string) => (typeof search[key] === "string" ? search[key] : "");
  const shop = await getShop();
  if (!shop.canChange) redirect("/dashboard/cars");
  if ((await getCarUse()).full) redirect("/dashboard/cars/limit");

  const like = get("like") ? await getCar(get("like")) : undefined;
  const model = findModel(like?.sample_picture ?? get("model"));
  const values: CarValues = like
    ? { ...like, plate_number: null, status: "available" }
    : model
      ? { name_model: model.name, category: model.category, seats: model.seats, fuel_type: model.fuel }
      : { name_model: get("name").slice(0, 80) };

  return (
    <div className="max-w-2xl space-y-4">
      {like ? (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="info">Copied from your {like.name_model}. Enter the plate of the new one.</Notice>
        </div>
      ) : (
        model && (
          <section className="flex items-center gap-4 rounded-card border border-line bg-white p-4 sm:p-5">
            <CarPicture
              car={{ sample_picture: model.id, category: model.category, photos: [] }}
              className="aspect-8/5 w-36 rounded-field sm:w-44"
            />
            <div>
              <p className="font-semibold">Sample picture</p>
              <p className="text-row text-grey">You can use your own photos after this step.</p>
            </div>
          </section>
        )
      )}
      <CarForm car={values} sample={model?.id} usualDeposit={shop.usual_deposit} branches={await getBranches()} />
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard/cars/new/details">) {
  return (
    <PageFrame
      title="Details and prices"
      below={<Steps now={2} of={2} />}
      back={{ href: "/dashboard/cars/new", label: "Choose another car" }}
    >
      <Suspense fallback={<Loading rows={6} />}>
        <Details searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
