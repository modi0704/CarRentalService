import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "../page-frame";

export const metadata: Metadata = { title: "Cars" };

export default function Page() {
  return (
    <PageFrame title="Cars">
      <EmptyState icon="cars" title="No cars yet" text="Your cars will show here after your shop is set up." />
    </PageFrame>
  );
}
