import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { siteUrl } from "@/lib/env";
import { getShop, pictureUrl } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { DetailsForm } from "./form";

export const metadata: Metadata = { title: "Shop details" };

async function Details() {
  const shop = await getShop();
  return <DetailsForm shop={shop} logo={pictureUrl(shop.logo_url)} host={new URL(siteUrl()).host} />;
}

export default function Page() {
  return (
    <PageFrame title="Shop details" back={{ href: "/dashboard/more", label: "More" }}>
      <Suspense fallback={<Loading rows={5} />}>
        <Details />
      </Suspense>
    </PageFrame>
  );
}
