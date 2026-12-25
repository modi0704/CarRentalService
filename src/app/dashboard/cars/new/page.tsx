import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Steps } from "@/components/steps";
import { getCarUse } from "@/lib/cars/cars";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { ModelPicker } from "./picker";

export const metadata: Metadata = { title: "Add a car" };

async function StopWhenFull() {
  if (!(await getShop()).canChange) redirect("/dashboard/cars");
  if ((await getCarUse()).full) redirect("/dashboard/cars/limit");
  return null;
}

export default function Page() {
  return (
    <PageFrame title="Which car is it?" below={<Steps now={1} of={2} />} back={{ href: "/dashboard/cars", label: "Cars" }}>
      <Suspense>
        <StopWhenFull />
      </Suspense>
      <ModelPicker />
    </PageFrame>
  );
}
