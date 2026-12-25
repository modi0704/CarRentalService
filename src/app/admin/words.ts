import type { AdminShop } from "@/lib/admin/admin";
import { formatDate } from "@/lib/date";
import { deletedOn } from "@/lib/keep";

const date = (text: string | null) => formatDate(new Date(text!));

/** The one date that matters now. */
export function nextDate(shop: AdminShop) {
  switch (shop.status) {
    case "trial":
      return `Trial ends ${date(shop.trial_ends_at)}`;
    case "active":
      return `Paid until ${date(shop.current_period_end)}`;
    case "past_due":
      return `Locks on ${date(shop.grace_ends_at)}`;
    case "locked":
      return shop.lock_reason ? "Locked by RentaKo" : shop.current_period_end ? "Stopped paying" : "Never paid";
    case "cancelled":
      return `Will be deleted on ${formatDate(deletedOn(shop.closed_at!))}`;
  }
}

export const lastUsed = (shop: AdminShop) => (shop.last_used ? `Last used ${date(shop.last_used)}` : "Never used");
