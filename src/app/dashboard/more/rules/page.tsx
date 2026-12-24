import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { RulesForm } from "./form";

export const metadata: Metadata = { title: "Booking rules" };

async function Rules() {
  return <RulesForm shop={await getShop()} />;
}

export default function Page() {
  return (
    <PageFrame title="Booking rules" back={{ href: "/dashboard/more", label: "More" }}>
      <Suspense fallback={<Loading rows={4} />}>
        <Rules />
      </Suspense>
    </PageFrame>
  );
}
