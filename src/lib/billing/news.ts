import type { Database } from "../supabase/types";
import { formatDate, formatDateTime } from "../date";
import { per } from "./plans";

type Row = Database["public"]["Tables"]["subscriptions"]["Row"];
export type Status = Pick<
  Row,
  | "status"
  | "trial_ends_at"
  | "current_period_end"
  | "grace_ends_at"
  | "next_period_paid"
  | "billing_cycle"
  | "pending_billing_cycle"
  | "lock_reason"
>;

const days = (count: number) => count * 86_400_000;
const date = (text: string | null) => formatDate(new Date(text!));

/** From when the next month or year can be paid. The database has the same 7 days. */
export const canRenew = (s: Status, now: Date) =>
  s.status === "active" && !s.next_period_paid && +new Date(s.current_period_end!) <= +now + days(7);

/** What the shop has to know about its plan, only when there is something to do. */
export function planNews(s: Status, now: Date) {
  switch (s.status) {
    case "trial":
      if (+new Date(s.trial_ends_at!) > +now + days(5)) return;
      return {
        look: "soon",
        title: `Your free trial ends on ${date(s.trial_ends_at)}`,
        text: "Choose a plan to keep your shop open.",
        button: "Choose a plan",
      } as const;
    case "active":
      if (!canRenew(s, now)) return;
      return {
        look: "soon",
        title: `Your plan is paid until ${date(s.current_period_end)}`,
        text: `You can pay for the next ${per[s.pending_billing_cycle ?? s.billing_cycle]} now.`,
        button: "Pay now",
      } as const;
    case "past_due":
      return {
        look: "due",
        title: s.current_period_end ? `Your plan ended on ${date(s.current_period_end)}` : "Your free trial has ended",
        text: `Pay before ${formatDateTime(new Date(s.grace_ends_at!))}. After that your shop is locked.`,
        button: s.current_period_end ? "Pay now" : "Choose a plan",
      } as const;
    case "locked":
      if (s.lock_reason)
        return {
          look: "locked",
          title: "RentaKo locked your shop",
          text: `Reason: ${s.lock_reason.replace(/[.\s]+$/, "")}. Message RentaKo to open it again.`,
          button: null,
        } as const;
      return {
        look: "locked",
        title: "Your shop is locked",
        text: "Renters can't book, and you can only look. Pay for a plan to open it again.",
        button: s.current_period_end ? "Pay now" : "Choose a plan",
      } as const;
  }
}
