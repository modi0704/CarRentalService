import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { cantSave } from "@/lib/shop/can-save";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../../page-frame";
import { getBranchCars } from "../cars";
import { BranchForm } from "../form";

export const metadata: Metadata = { title: "Add a branch" };

async function NewBranch() {
  const shop = await getShop();
  if (!shop.has.multi_branch || cantSave(shop)) redirect("/dashboard/more/branches");
  return <BranchForm cars={await getBranchCars()} />;
}

export default function Page() {
  return (
    <PageFrame title="Add a branch" back={{ href: "/dashboard/more/branches", label: "Branches" }}>
      <Suspense fallback={<Loading rows={4} />}>
        <NewBranch />
      </Suspense>
    </PageFrame>
  );
}
