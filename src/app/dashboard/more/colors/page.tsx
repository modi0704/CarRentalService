import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { getShop, pictureUrl } from "@/lib/shop/shop";
import { NotInPlan } from "../../not-in-plan";
import { PageFrame } from "../../page-frame";
import { ColorsForm } from "./form";

export const metadata: Metadata = { title: "Your colors" };

async function Colors() {
  const shop = await getShop();
  if (!shop.has.custom_branding)
    return (
      <NotInPlan
        title="Your own colors on your booking page"
        text="Your logo and colors, without RentaKo's name."
        plan="Premium"
        isOwner={shop.isOwner}
      />
    );
  return <ColorsForm shop={shop} logo={pictureUrl(shop.logo_url)} />;
}

export default function Page() {
  return (
    <PageFrame title="Your colors" back={{ href: "/dashboard/more", label: "More" }}>
      <Suspense fallback={<Loading rows={4} />}>
        <Colors />
      </Suspense>
    </PageFrame>
  );
}
