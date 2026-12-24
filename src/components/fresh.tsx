"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Pages stay in memory for a while after you leave them. This makes a new visit
 * start clean, while the browser's Back button still brings back what was typed.
 */
export function Fresh({ children }: { children: ReactNode }) {
  return <Fragment key={useRouter().bfcacheId}>{children}</Fragment>;
}
