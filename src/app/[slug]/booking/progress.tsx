import { SmallIcon } from "@/components/small-icon";

const steps = ["Reserved", "Payment checked", "Pickup", "Return"];
const finished = { held: 1, payment_submitted: 1, confirmed: 2, active: 3, completed: 4 };

/** How far the booking is. */
export function Progress({ status }: { status: keyof typeof finished }) {
  const done = finished[status];
  return (
    <ol className="grid grid-cols-4 text-center text-small">
      {steps.map((step, i) => (
        <li key={step} aria-current={i === done ? "step" : undefined} className="relative px-0.5">
          {i > 0 && (
            <span aria-hidden className={`absolute top-3 right-1/2 h-0.5 w-full ${i <= done ? "bg-brand-strong" : "bg-line"}`} />
          )}
          <span
            aria-hidden
            className={`relative z-1 mx-auto grid size-6.5 place-items-center rounded-full border-2 bg-white ${
              i < done ? "border-brand-strong text-brand-strong" : i === done ? "border-brand-strong" : "border-line"
            }`}
          >
            {i < done && <SmallIcon name="check" className="size-6.5" />}
            {i === done && <span className="size-2.5 rounded-full bg-brand-strong" />}
          </span>
          <span className={`mt-1.5 block ${i <= done ? "font-semibold" : "text-grey"}`}>
            {step}
            {i < done && <span className="sr-only">, done</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
