import type { ReactNode } from "react";
import { SmallIcon } from "./small-icon";

const looks = {
  error: { box: "bg-red-100 text-red", icon: "warning" },
  info: { box: "bg-brand-soft text-brand-strong", icon: "message" },
  good: { box: "bg-green-100 text-green", icon: "check" },
} as const;

export function Notice({ look, children }: { look: keyof typeof looks; children: ReactNode }) {
  return (
    <div
      role={look === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-field px-3.5 py-3 text-row font-semibold ${looks[look].box}`}
    >
      <SmallIcon name={looks[look].icon} className="size-5" />
      <div>{children}</div>
    </div>
  );
}
