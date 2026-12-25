import { ButtonLink } from "@/components/button";

/** In the place of something that a bigger plan has. */
export function NotInPlan({ title, text, plan, isOwner }: { title: string; text: string; plan: string; isOwner: boolean }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-white p-4 sm:p-5">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-card">{title}</h2>
        <p className="mt-0.5 text-grey">
          {text} Comes with the {plan} plan.
        </p>
      </div>
      {isOwner && (
        <ButtonLink href="/dashboard/plan#plans" look="second" className="w-full sm:w-auto">
          See plans
        </ButtonLink>
      )}
    </section>
  );
}
