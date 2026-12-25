import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Fresh } from "@/components/fresh";
import { Loading } from "@/components/loading";
import { SmallIcon } from "@/components/small-icon";
import { getShopPage } from "@/lib/booking/shop";
import { Footer } from "../../footer";
import { MessageLink } from "../../message-link";
import { FindForm } from "./form";

type Props = PageProps<"/[slug]/booking/find">;

export const metadata: Metadata = { title: { absolute: "My booking" }, robots: { index: false } };

async function Find({ params }: Pick<Props, "params">) {
  const shop = await getShopPage((await params).slug);
  return (
    <>
      <div className="on-brand bg-brand text-brand-text">
        <div className="mx-auto max-w-160 px-4 pt-4 pb-16 sm:px-6">
          <Link href={`/${shop.slug}`} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 pr-3 font-semibold">
            <SmallIcon name="next" className="size-4 rotate-180" />
            {shop.name}
          </Link>
          <h1 className="text-title">My booking</h1>
        </div>
      </div>
      <div className="mx-auto -mt-10 max-w-160 space-y-4 px-4 sm:px-6">
        <Fresh>
          <FindForm slug={shop.slug} />
        </Fresh>
        {shop.messenger_url && (
          <div className="space-y-3 rounded-card border border-line bg-white p-4 sm:p-5">
            <p className="text-row text-grey">Lost your booking number? The shop can look it up for you.</p>
            <MessageLink href={shop.messenger_url} className="w-full">
              Message the shop
            </MessageLink>
          </div>
        )}
      </div>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="min-h-dvh">
      <Suspense
        fallback={
          <>
            <div className="h-40 bg-brand" />
            <div className="mx-auto -mt-10 max-w-160 px-4 sm:px-6">
              <Loading rows={2} />
            </div>
          </>
        }
      >
        <Find params={params} />
      </Suspense>
      <Footer params={params} />
    </main>
  );
}
