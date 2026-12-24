import { EmptyState } from "@/components/empty-state";
import { ButtonLink } from "@/components/button";
import { PageFrame } from "../../page-frame";

export default function NotFound() {
  return (
    <PageFrame title="Cars">
      <EmptyState icon="cars" title="This car isn't here" text="The link may be old or incomplete.">
        <ButtonLink href="/dashboard/cars">See your cars</ButtonLink>
      </EmptyState>
    </PageFrame>
  );
}
