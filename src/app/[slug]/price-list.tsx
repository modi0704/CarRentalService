import type { Quote } from "@/lib/booking/trip";
import { formatPeso } from "@/lib/money";

/** What the rental costs, and when each part is paid. With "paid": what is still left. */
export function PriceList({ price, paid }: { price: Quote; paid?: number }) {
  const { days, rent, outOfTown, total, payNow, payLater, deposit } = price;
  const line = (label: string, amount: number) => (
    <div className="flex justify-between gap-4">
      <dt className="text-grey">{label}</dt>
      <dd className="shrink-0 font-semibold">{formatPeso(amount)}</dd>
    </div>
  );
  return (
    <dl className="space-y-2 text-row">
      {line(`Rent, ${days} ${days === 1 ? "day" : "days"}`, rent)}
      {outOfTown > 0 && line("Out-of-town charge", outOfTown)}
      <div className="flex justify-between gap-4 border-t border-line pt-2.5 text-card">
        <dt>Total</dt>
        <dd>{formatPeso(total)}</dd>
      </div>
      {paid === undefined ? (
        <>
          {line("Pay to reserve", payNow)}
          {line("Pay at pickup", payLater)}
        </>
      ) : (
        <>
          {line("Paid", paid)}
          {total > paid && line("Left to pay at pickup", total - paid)}
        </>
      )}
      {deposit > 0 && line("Security deposit, returned after", deposit)}
    </dl>
  );
}
