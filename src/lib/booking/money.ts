import type { Database } from "../supabase/types";

type Enums = Database["public"]["Enums"];
export type Payment = { type: Enums["payment_type"]; method: Enums["payment_method"]; amount: number; created_at: string };

export const methods = { cash: "Cash", gcash: "GCash", maya: "Maya", bank: "Bank" } as const;
export const methodName = (method: Enums["payment_method"]) => (method === "gateway" ? "Online" : methods[method]);

/** What a payment was for, as the shop sees it. */
export const paymentNames = {
  reservation_fee: "Reservation fee",
  balance: "Payment",
  refund: "Refund sent",
  deposit: "Deposit received",
  deposit_refund: "Deposit returned",
};

type Amounts = { grand_total: number; security_deposit: number; refund_due: number };

/** What was paid and what is still open. The database has the last word when something is recorded. */
export function moneyOf(booking: Amounts, payments: Payment[]) {
  const centavos = (amount: number) => Math.round(amount * 100) / 100;
  const sum = (...types: Payment["type"][]) =>
    centavos(payments.reduce((total, one) => (types.includes(one.type) ? total + one.amount : total), 0));
  const paid = sum("reservation_fee", "balance");
  const deposit = sum("deposit");
  const refunded = sum("refund");
  return {
    paid,
    toPay: centavos(booking.grand_total - paid),
    deposit,
    depositToPay: centavos(booking.security_deposit - deposit),
    depositReturned: sum("deposit_refund"),
    refunded,
    toRefund: centavos(booking.refund_due - refunded),
  };
}
