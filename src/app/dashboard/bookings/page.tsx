import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "../page-frame";

export const metadata: Metadata = { title: "Bookings" };

export default function Page() {
  return (
    <PageFrame title="Bookings">
      <EmptyState icon="bookings" title="No bookings yet" text="New bookings from your booking page will show here." />
    </PageFrame>
  );
}
