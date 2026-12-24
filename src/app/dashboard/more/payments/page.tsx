import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { getShop, pictureUrl } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { PaymentsForm } from "./form";

export const metadata: Metadata = { title: "How renters pay" };

async function Payments() {
  const shop = await getShop();
  return <PaymentsForm shop={shop} gcashQr={pictureUrl(shop.gcash_qr_url)} mayaQr={pictureUrl(shop.maya_qr_url)} />;
}

export default function Page() {
  return (
    <PageFrame
      title="How renters pay"
      below="Fill in only the ones you use."
      back={{ href: "/dashboard/more", label: "More" }}
    >
      <Suspense fallback={<Loading rows={4} />}>
        <Payments />
      </Suspense>
    </PageFrame>
  );
}
