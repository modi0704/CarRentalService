import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageFrame } from "../../page-frame";

export default function NotFound() {
  return (
    <PageFrame title="Bookings">
      <EmptyState icon="bookings" title="This booking isn't here" text="The link may be old or incomplete.">
        <ButtonLink href="/dashboard/bookings">See your bookings</ButtonLink>
      </EmptyState>
    </PageFrame>
  );
}
