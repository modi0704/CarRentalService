import type { ComponentProps } from "react";
import type { Database } from "@/lib/supabase/types";
import { Badge } from "./badge";

export type PlanStatus = Database["public"]["Enums"]["subscription_status"];

export const planLooks: Record<
  PlanStatus,
  Pick<ComponentProps<typeof Badge>, "look" | "icon"> & { text: string }
> = {
  trial: { look: "blue", icon: "clock", text: "Free trial" },
  active: { look: "green", icon: "check", text: "Active" },
  past_due: { look: "yellow", icon: "warning", text: "Payment due" },
  locked: { look: "red", icon: "cancel", text: "Locked" },
  cancelled: { look: "grey", icon: "cancel", text: "Cancelled" },
};

export function PlanBadge({ status, children }: { status: PlanStatus; children?: string }) {
  const { look, icon, text } = planLooks[status];
  return (
    <Badge look={look} icon={icon}>
      {children ?? text}
    </Badge>
  );
}
