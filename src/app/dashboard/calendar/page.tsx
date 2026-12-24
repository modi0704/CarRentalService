import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "../page-frame";

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return (
    <PageFrame title="Calendar">
      <EmptyState icon="calendar" title="Nothing on the calendar yet" text="You will see each car and the days it is booked." />
    </PageFrame>
  );
}
