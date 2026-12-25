import type { Database } from "@/lib/supabase/types";
import { Badge } from "./badge";

export const bookingLooks = {
  held: { look: "yellow", icon: "clock", children: "Waiting for payment" },
  payment_submitted: { look: "blue", icon: "receipt", children: "Checking payment" },
  confirmed: { look: "green", icon: "check", children: "Confirmed" },
  active: { look: "dark", icon: "car", children: "On trip" },
  completed: { look: "grey", icon: "flag", children: "Completed" },
  cancelled: { look: "red", icon: "cancel", children: "Cancelled" },
  expired: { look: "white", icon: "expired", children: "Expired" },
} as const;

export const BookingBadge = ({ status }: { status: Database["public"]["Enums"]["booking_status"] }) => (
  <Badge {...bookingLooks[status]} />
);
