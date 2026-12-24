import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { getShopCar, getShopPage } from "@/lib/booking/shop";
import { BookForm } from "./form";

type Props = PageProps<"/[slug]/cars/[id]/book">;

export const metadata: Metadata = { title: { absolute: "Reserve a car" }, robots: { index: false } };

async function Book({ params }: Pick<Props, "params">) {
  const { slug, id } = await params;
  const [shop, car] = await Promise.all([getShopPage(slug), getShopCar(slug, id)]);
  return <BookForm shop={shop} car={car} now={new Date()} />;
}

export default function Page({ params }: Props) {
  return (
    <main className="min-h-dvh">
      <Suspense
        fallback={
          <>
            <div className="h-40 bg-brand" />
            <div className="mx-auto -mt-10 max-w-160 px-4 sm:px-6">
              <Loading rows={4} />
            </div>
          </>
        }
      >
        <Book params={params} />
      </Suspense>
    </main>
  );
}
